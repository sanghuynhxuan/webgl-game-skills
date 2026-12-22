// Layered game effects for plain WebGL2. No dependencies.
// Every layer is a pure function of its age, so a frame at any moment can be drawn directly: pausing, slow motion,
// rewinding, frame strips and automatic measurements need no extra code. See demo.html for a complete host.
//
//   const fx = new Effects(gl);  fx.warm(target);
//   fx.play('explosion', { p: [0, 0, 0], color: [3, 1.1, .25] });
//   fx.advance(gameDt, realDt);                      // once per frame
//   fx.lights()                                      // → { pos: Float32Array(24), col: Float32Array(18) } for your scene shader
//   fx.draw({ view, proj, eye, depth, near, far });  // into the HDR target, after opaque geometry

/** What a layer looks like. Ribbons (arc, bolt) are bent in the vertex shader, everything else is one quad. */
export const KIND = { spark: 0, puff: 1, chunk: 2, glow: 3, ring: 4, mark: 5, circle: 6, orb: 7, vortex: 8, arc: 9, bolt: 10 };
/** Pools in drawing order. Premultiplied alpha needs no sorting inside a pool as long as light is drawn after matter. */
const POOLS = [['mark', 64, ['mark', 'ring', 'circle']], ['body', 640, ['puff', 'chunk', 'vortex']], ['ribbon', 48, ['arc', 'bolt']], ['glow', 1024, ['glow', 'spark', 'orb']]];
const POOL_OF = Object.fromEntries(POOLS.flatMap(([name, , kinds]) => kinds.map((k) => [k, name])));
const F = 24, LIGHTS = 6; // floats per instance, light slots
export const GAME = 0, REAL = 1; // the two clocks

const NOISE = `
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return noise(p) * .53 + noise(p * 2.03 + 7.1) * .29 + noise(p * 4.1 + 3.7) * .18; }`;

const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 corner;
layout(location=1) in vec4 a0; // position, birth
layout(location=2) in vec4 a1; // velocity (arc: forward direction), life
layout(location=3) in vec4 a2; // colour (linear HDR), kind + 32 * clock
layout(location=4) in vec4 a3; // size at birth, size at death, rotation, spin
layout(location=5) in vec4 a4; // drag, gravity, seed, softness in metres
layout(location=6) in vec4 a5; // axis, extra (heat, arc angle, bolt length ...)
uniform mat4 uView, uProj; uniform vec2 uTime; uniform vec3 uEye, uSun, uAmbient; uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];
out vec2 vQ; out float vDepth; flat out vec4 vK; flat out vec3 vC, vLit; flat out vec3 vX;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float jag(float x) { float i = floor(x); return mix(h1(i), h1(i + 1.), fract(x)) - .5; }
// Exact height of a stone after t seconds with up to three bounces: no simulation, no buffer updates.
float stone(float h, float v, float g, float t) {
  for (int i = 0; i < 3; i++) { float land = (v + sqrt(v * v + 2. * g * h)) / g; if (t < land) return h + v * t - .5 * g * t * t; t -= land; v = (g * land - v) * .38; h = 0.; }
  return 0.; }
void main() {
  float kind = mod(a2.w, 32.), age = (a2.w >= 32. ? uTime.y : uTime.x) - a0.w, t = age / a1.w;
  gl_Position = vec4(2., 2., 2., 1.); if (t < 0. || t >= 1.) return;       // not born yet, or gone: outside the clip volume
  vec3 R = vec3(uView[0].x, uView[1].x, uView[2].x), U = vec3(uView[0].y, uView[1].y, uView[2].y), axis = a5.xyz;
  float k = max(a4.x, .05), e = exp(-k * age), s = (1. - e) / k, size = mix(a3.x, a3.y, 1. - pow(1. - t, 2.6));
  vec3 g = vec3(0., -a4.y, 0.), p = a0.xyz + a1.xyz * s + g * (age - s) / k, v = a1.xyz * e + g * s; // linear drag solved exactly
  float rot = a3.z + a3.w * age, c = cos(rot), n = sin(rot); vec2 q = mat2(c, n, -n, c) * corner;
  if (kind == 2.) { p.y = stone(max(a0.y, 0.), a1.y, a4.y, age) + size * .5; size *= min(1., (1. - t) * 5.); }
  if (kind == 0.) { vec2 d = normalize((mat3(uView) * v).xy + 1e-4); float len = size + length(v) * .02; p += R * (d.x * corner.y * len - d.y * corner.x * size) + U * (d.y * corner.y * len + d.x * corner.x * size); }
  else if (kind >= 4. && kind <= 6. || kind == 8.) { vec3 T = normalize(abs(axis.y) > .9 ? vec3(1., 0., 0.) : cross(vec3(0., 1., 0.), axis)), B = cross(axis, T); p = a0.xyz + axis * .02 + (T * q.x + B * q.y) * size; if (kind == 8.) p = a0.xyz + (T * corner.x + B * corner.y) * size; }
  else if (kind == 9.) { float x = corner.x, a = x * a5.w * .5; vec3 f = a1.xyz, r = cross(f, axis); p = a0.xyz + (f * cos(a) + r * sin(a)) * size * mix(.5 + .47 * x * x, 1., corner.y * .5 + .5); }
  else if (kind == 10.) { float x = corner.x * .5 + .5, sd = a4.z * 91. + floor(age * 24.) * 7.; vec3 b = a0.xyz + axis * a5.w * x, side = normalize(cross(axis, b - uEye)), up = cross(axis, side);
    float amp = a5.w * .16 * smoothstep(0., .2, x) * smoothstep(1.3, .8, x); // pinned where it strikes
    p = b + side * (jag(x * 7. + sd) + .5 * jag(x * 17. + sd)) * amp + up * jag(x * 6. + sd + 40.) * amp + side * corner.y * size * (1. - .5 * x); }
  else p += (R * q.x + U * q.y) * size;
  vLit = uAmbient + uSun * .55; for (int i = 0; i < ${LIGHTS}; i++) { vec3 d = uLP[i].xyz - p; float w = max(0., 1. - dot(d, d) / (uLP[i].w * uLP[i].w)); vLit += uLC[i] * w * w * .5; }
  vec4 w = uView * vec4(p, 1.); vDepth = -w.z; gl_Position = uProj * w;
  vQ = corner; vK = vec4(kind, t, age, a4.z); vC = a2.rgb; vX = vec3(a5.w, a4.w, rot);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vQ; in float vDepth; flat in vec4 vK; flat in vec3 vC, vLit; flat in vec3 vX; out vec4 o;
uniform sampler2D uDepth; uniform vec2 uNF; uniform float uBright; ${NOISE}
#define sat(x) clamp(x, 0., 1.)
float mx(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 hot(vec3 c) { float m = mx(c); return mix(sqrt(c / m), vec3(1.), .42) * min(m, 1.6); }        // near white, never pure white
vec3 deep(vec3 c) { float m = mx(c); return pow(c / m, vec3(1.7)) * .16 * m; }                      // the same hue, darker and richer
vec3 ramp(vec3 c, float h) { return h < .5 ? mix(deep(c), c, smoothstep(0., .5, h)) : mix(c, hot(c) * 2., smoothstep(.5, 1., h)); }
// open 0 = whole, 1 = gone. A noise threshold instead of fading: the shape tears apart and keeps its contrast to the end.
float erode(float n, float open, out float rim) { float e = open * 1.35 - .35, b = smoothstep(e, e + .15, n); rim = b * (1. - smoothstep(e + .12, e + .3, n)); return b; }
float cells(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; // distance to the border between random cells: cracks
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec3 c = vec3(i + g, 3.); vec2 d = g + vec2(hash(c), hash(c + 9.)) - f; float l = dot(d, d); if (l < a) { b = a; a = l; } else b = min(b, l); }
  return sqrt(b) - sqrt(a); }
void main() {
  vec2 q = vQ; float t = vK.y, age = vK.z, seed = vK.w, X = vX.x, r = length(q), rim; vec3 c = vC, col = vec3(0.); float a = 0.;
  // One depth comparison does both jobs: hidden behind geometry, and a soft edge where a sprite cuts through it.
  float z = texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r * 2. - 1.; z = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x));
  float fade = vX.y > 0. ? sat((z - vDepth) / vX.y) : step(vDepth, z + .02 + vDepth * .004); fade *= smoothstep(.25, 1.1, vDepth); if (fade <= 0.) discard;
  int kind = int(vK.x);
  if (kind == 0) { float w = 1. - abs(q.x), l = smoothstep(-1., .7, q.y) * smoothstep(1., .8, q.y); a = w * w * l * (1. - t * t); col = ramp(c, 1.05 - t * .8) * 1.8 * a; a *= .5; }
  else if (kind == 1) { if (r >= 1.) discard; float h = sqrt(1. - r * r); vec3 s = vec3(q, h) * 1.35 + vec3(seed * 31., seed * 17. - age * .8, seed * 7.);
    float n = fbm(s + 1.1 * fbm(s * 1.7 + 4.)); n = sat((n - .28) * 1.7) * .72 + h * .42 - .12;     // thick in the middle: the rim goes first
    float b = erode(n, max(t * 1.02, .34), rim), heat = X * (1.02 - t * 2.2) + (n - .62) * 1.5 * X, f = smoothstep(.0, .3, heat), top = sat(.5 + q.y * .42 + (n - .5) * 1.5); // lit from above and by its own lumps: no smooth balls
    vec3 m = (X > 0. ? vec3(.13, .12, .125) : c * .5) * vLit * mix(.22, 1.25, top);
    a = b * mix(X > 0. ? .8 : .55, .95, f) * smoothstep(1., .8, r); col = mix(m, ramp(c, sat(heat)) * (.75 + heat * .8), f) * a; }
  else if (kind == 2) { float sides = 5. + floor(seed * 3.), w = atan(q.y, q.x) + vX.z * 2., st = 6.2832 / sides, id = floor(.5 + w / st), d = cos(id * st - w) * r; if (d > .62 + .16 * hash(vec3(id, seed * 9., 1.))) discard;
    a = 1.; col = c * vLit * (.45 + .75 * hash(vec3(id, floor(vX.z * 1.5), seed * 7.))) + vec3(1.6, .45, .08) * X * sat(1. - t * 3.) * smoothstep(.3, .6, d); }
  else if (kind == 3) { float g = sat(1. - r); g *= g; if (X > 0.) { float w = atan(q.y, q.x) + seed * 6.28; g = g * g + pow(sat(1. - r), 1.2) * pow(abs(cos(w * X * .5)), 24.) * .7 * (.5 + .5 * sin(w * 3. + seed * 20.)); }
    a = g * (1. - t) * (1. - t); col = hot(c) * (X > 0. ? 2.6 : 1.7) * a * mix(vec3(1.), c / mx(c), sat(r * 2.2 + .15)); a *= .4; }
  else if (kind == 4) { float R = .95, n = fbm(vec3(q * 6., seed * 9.)), w = mix(.2, .035, t), front = smoothstep(R - w, R, r) * smoothstep(1., R, r), wake = pow(sat(r / R), 7.) * step(r, R) * (n - .2) * .5 * (1. - t); // a thin torn front and a faint wake
    a = front * erode(n * .9 + .15, sat(t * 1.05), rim) * (1. - t * .6) + wake; col = ramp(c, .74 - t * .4 + front * .12) * a; a *= .75; }
  else if (kind == 5) { float n = fbm(vec3(q * 2.6, seed * 9.)), body = smoothstep(1., .35, r + (n - .5) * .9), k = smoothstep(.09, .015, cells(q * 3.4 + seed * 20.)) * smoothstep(.98, .3, r + (n - .5) * .5) * X, end = smoothstep(1., .7, t);
    a = sat(body * .72 * (1. - .4 * n) + k * .9) * end; col = vec3(.018, .015, .014) * a + ramp(c, sat(1. - t * 3.5)) * (k * 1.6 + body * smoothstep(.55, .75, n) * .7) * sat(1. - t * 2.6) * end; }
  else if (kind == 6) { if (r > 1.) discard; float w = fwidth(r) * 1.5, line = smoothstep(.93 - w, .93, r) * smoothstep(1., 1. - w, r), fill = smoothstep(t + .012, t - .012, r) * (.32 + .5 * smoothstep(t - .16, t, r)); // the fill meets the outline exactly at the impact
    float tick = step(.8, r) * step(r, .9) * step(.86, abs(cos(atan(q.y, q.x) * 6.))); a = sat(line + fill * .75 + tick * .7 + .12) * smoothstep(0., .08, t) * (.75 + .25 * step(.5, fract(t * t * 9.))); col = c * a * .85; a *= .7; }
  else if (kind == 7) { if (r >= 1.) discard; float h = sqrt(1. - r * r), n = fbm(vec3(q, h) * 2.4 + vec3(0., age * 3., seed * 9.)), core = smoothstep(.45, 0., r), env = smoothstep(0., .1, t) * smoothstep(1., .93, t);
    a = sat(core + pow(1. - r, 1.5) * (.6 + n)) * env; col = (ramp(c, sat(core + n * .7 - r * .35)) * 1.5 + c * pow(1. - r, 2.)) * a; a *= .8; }
  else if (kind == 8) { float open = smoothstep(0., .16, t) * smoothstep(1., .84, t), R = .86 * open; vec2 e = q * vec2(1., .62) * 1.0; r = length(q * vec2(1.32, 1.)) + .001; float w = atan(q.y, q.x * 1.32), n = fbm(vec3(cos(w + r * 3. - age * 2.4) * 2., sin(w + r * 3. - age * 2.4) * 2., r * 4. + age * .5));
    float edge = R + (n - .5) * .16, in1 = smoothstep(edge + .01, edge - .03, r), band = exp(-abs(r - edge) * 20.) * step(.02, open), arms = smoothstep(.45, .8, n) * smoothstep(0., R, r);
    a = sat(in1 * .94 + band); col = deep(c) * .5 * in1 + c * arms * in1 * 1.1 + hot(c) * smoothstep(.35, 0., r) * in1 * .35 + ramp(c, .55 + band * .45) * band * 1.8; }
  else if (kind == 9) { float x = q.x * .5 + .5, y = q.y * .5 + .5, head = min(1.12, t * 5.), lag = head - x, n = noise(vec3(x * 5. - t * 3., y * 9., seed * 9.)) * .6 + noise(vec3(x * 14., y * 26., seed * 5.)) * .4;
    float b = smoothstep(0., .05, lag) * erode(n * .7 + y * .55 - .1, sat(t * .85 + lag * .35), rim), edge = smoothstep(.72, .97, y) * smoothstep(1., .985, y); a = b * smoothstep(0., .12, x) * smoothstep(1., .93, x);
    col = (ramp(c, .25 + y * .5 + rim * .35) + hot(c) * edge * 2.4) * a * (1. - t * .5); a *= .85; }
  else { float w = abs(q.y), env = (age < .05 ? .45 : 1.) * (1. - t) * (.55 + .45 * step(.35, fract(age * 24. * .5 + seed))); a = smoothstep(.22, .06, w); col = hot(c) * 3. * a * env + c * pow(1. - w, 3.) * 1.3 * env; a = sat(a + pow(1. - w, 3.) * .35) * env; }
  // On sunlit ground light alone cannot be seen: give the colours more body and less white.
  if (uBright > 0. && kind != 1 && kind != 2 && kind != 5) { float m = mx(c); a = mix(a, sat(a * 1.7), uBright); col = mix(col, col * c / m, uBright * .45); }
  o = vec4(col, a) * fade; if (mx(o.rgb) + o.a < .002) discard;
}`;

const compile = (gl, vs, fs) => { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
export { compile, NOISE };

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

export class Effects {
  constructor(gl) {
    this.gl = gl; this.shader = compile(gl, VERT, FRAG); this.time = [0, 0]; this.sun = [1, .95, .85]; this.ambient = [.3, .33, .4]; this.bright = 0; this.pools = {}; this.slots = Array.from({ length: LIGHTS }, () => null); this.seed = 1;
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), strip = []; for (let i = 0; i <= 32; i++) strip.push(i / 16 - 1, -1, i / 16 - 1, 1);
    for (const [name, max] of POOLS) {
      const corners = name === 'ribbon' ? new Float32Array(strip) : quad, vao = gl.createVertexArray(), data = new Float32Array(max * F); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      for (let i = 0; i < 6; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, F * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
      this.pools[name] = { vao, buffer, data, max, count: corners.length / 2, end: new Float64Array(max).fill(-1), clock: new Uint8Array(max), next: 0, high: 0, lo: Infinity, hi: 0 };
    }
    gl.bindVertexArray(null); this.clear();
  }

  /** Small seeded generator: the same seed gives the same effect, which makes pictures comparable between two versions. */
  rnd(a = 0, b = 1) { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * (this.seed / 4294967296); }
  clear() { for (const p of Object.values(this.pools)) { p.end.fill(-1); p.data.fill(0); for (let i = 0; i < p.max; i++) p.data[i * F + 7] = 1e-3, p.data[i * F + 3] = -1e3; p.next = p.high = 0; p.lo = 0; p.hi = p.max; } this.slots.fill(null); }

  /**
   * One layer. `at` seconds from now, `n` pieces starting within `spread` metres of `p`, flying within `cone` (0 straight … 1 all around) of `dir`.
   * Pairs like speed: [2, 6] or life: [.4, .8] are random ranges; size: [a, b] goes from a to b during the life of the piece.
   */
  emit(kind, { n = 1, p = [0, 0, 0], at = 0, spread = 0, dir = [0, 1, 0], cone = 0, speed = 0, life = .5, size = 1, drag = 0, gravity = 0, color = [1, 1, 1], soft = 0, axis = [0, 1, 0], extra = 0, spin = 0, rot = null, clock = REAL, vary = .3, up = false } = {}) {
    const pool = this.pools[POOL_OF[kind]], pick = (v) => Array.isArray(v) ? this.rnd(v[0], v[1]) : v, s = Array.isArray(size) ? size : [size, size];
    for (let i = 0; i < n; i++) {
      const d = unit([this.rnd(-1, 1), this.rnd(up ? .05 : -1, 1), this.rnd(-1, 1)]), v = cone ? unit(add(dir.map((x) => x * (1 - cone)), d, cone)) : dir, sp = pick(speed), L = pick(life), k = 1 + this.rnd(-vary, vary), birth = this.time[clock] + pick(at), o = add(p, d, spread * Math.sqrt(this.rnd()));
      const j = this._slot(pool, clock) * F;
      pool.data.set([o[0], o[1], o[2], birth, v[0] * (sp || (kind === 'arc' ? 1 : 0)), v[1] * (sp || (kind === 'arc' ? 1 : 0)), v[2] * (sp || (kind === 'arc' ? 1 : 0)), L, ...color, KIND[kind] + 32 * clock, s[0] * k, s[1] * k, rot ?? this.rnd(0, 6.283), spin * this.rnd(-1, 1), drag, gravity, this.rnd(), soft, ...axis, extra], j);
      pool.end[j / F] = birth + L; pool.clock[j / F] = clock;
    }
  }
  /** A free slot, or the one that would end first. Never blindly the next one: that cuts a long aura while sparks live on. */
  _slot(p, clock) {
    let best = 0, first = Infinity; for (let i = 0; i < p.max; i++) { const j = (p.next + i) % p.max, left = p.end[j] - this.time[p.clock[j]]; if (left <= 0) { best = j; break; } if (left < first) { first = left; best = j; } }
    p.next = (best + 1) % p.max; p.high = Math.max(p.high, best + 1); p.lo = Math.min(p.lo, best); p.hi = Math.max(p.hi, best + 1); return best;
  }
  /** Light from the pool: the dimmest one gives way, and a light weaker than all of them is not shown. The glow on the floor is half of the effect. */
  light({ p, color, power = 1, radius = 8, at = 0, attack = .015, life = .4, clock = REAL }) {
    const l = { p, color, power, radius, birth: this.time[clock] + at, attack, life, clock }; let k = this.slots.findIndex((s) => !s || this.time[s.clock] - s.birth >= s.life);
    if (k < 0) { const worth = this.slots.map((s) => s.power * (1 - Math.max(0, this.time[s.clock] - s.birth) / s.life) ** 2); k = worth.indexOf(Math.min(...worth)); if (worth[k] > power) return; } // not the current brightness: lights born in this frame are still at 0
    this.slots[k] = l;
  }
  _power(l) { const age = this.time[l.clock] - l.birth, t = age / l.life; return age < 0 || t >= 1 ? 0 : l.power * Math.min(1, age / l.attack) * (1 - t) ** 2; }
  lights() { const pos = new Float32Array(LIGHTS * 4), col = new Float32Array(LIGHTS * 3); this.slots.forEach((l, i) => { pos[i * 4 + 3] = 1; if (!l) return; const k = this._power(l), m = Math.max(...l.color); pos.set([...l.p, l.radius], i * 4); col.set(l.color.map((x) => (x / m) * k), i * 3); }); return { pos, col }; }

  play(name, options = {}) { this.seed = options.seed ?? this.seed; return RECIPES[name](this, { p: [0, 0, 0], s: 1, ...options }); }
  /** Two clocks: telegraphs and other things that belong to the rules follow the game, impacts go on during hit-stop. */
  advance(game, real) { this.time[GAME] += game; this.time[REAL] += real; if (this.time[REAL] > 2000) this._rebase(); }
  /** 32-bit floats lose milliseconds after about an hour: shift everything back to zero now and then. */
  _rebase() { const t = [...this.time]; for (const p of Object.values(this.pools)) { for (let i = 0; i < p.max; i++) { p.data[i * F + 3] -= t[p.clock[i]]; p.end[i] -= t[p.clock[i]]; } p.lo = 0; p.hi = p.max; } for (const l of this.slots) if (l) l.birth -= t[l.clock]; this.time = [0, 0]; }
  /** Draw one invisible instance of everything behind the loading screen, or the first explosion stops the game while the driver compiles. */
  warm(view) { for (const k of Object.keys(KIND)) this.emit(k, { size: 1e-4, life: .01, clock: GAME, extra: 1 }); this.draw(view); this.clear(); }

  /** Draws into the bound HDR target. `depth` is the depth texture of the scene; it must not be attached to that target. */
  draw({ view, proj, eye, depth, near, far }) {
    const { gl } = this, { p, u } = this.shader, L = this.lights(); this.draws = 0; gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(u.uView, false, view); gl.uniformMatrix4fv(u.uProj, false, proj); gl.uniform3fv(u.uEye, eye); gl.uniform2fv(u.uTime, this.time); gl.uniform3fv(u.uSun, this.sun); gl.uniform3fv(u.uAmbient, this.ambient); gl.uniform2f(u.uNF, near, far); gl.uniform1f(u.uBright, this.bright); gl.uniform4fv(u.uLP, L.pos); gl.uniform3fv(u.uLC, L.col); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, depth); gl.uniform1i(u.uDepth, 0);
    for (const q of Object.values(this.pools)) {
      if (q.hi > q.lo) { gl.bindBuffer(gl.ARRAY_BUFFER, q.buffer); gl.bufferSubData(gl.ARRAY_BUFFER, q.lo * F * 4, q.data, q.lo * F, (q.hi - q.lo) * F); q.lo = Infinity; q.hi = 0; } // once a frame, only what changed
      while (q.high && q.end[q.high - 1] <= this.time[q.clock[q.high - 1]]) q.high--; if (!q.high) continue; gl.bindVertexArray(q.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, q.count, q.high); this.draws++;
    }
    gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true);
  }
  /** Instances alive now, for budgets and tests. */
  get alive() { let n = 0; for (const p of Object.values(this.pools)) for (let i = 0; i < p.high; i++) if (p.end[i] > this.time[p.clock[i]]) n++; return n; }
}

/** Six recipes. Read them as a score: anticipation, core, edge, debris, aftermath; each line is one layer. */
export const RECIPES = {
  explosion(fx, { p, s, color = [2.6, .95, .2] }) {
    const c = add(p, [0, .7 * s, 0]);
    fx.light({ p: add(p, [0, 1.6 * s, 0]), color, power: 9, radius: 11 * s, life: .55 });
    fx.emit('glow', { p: c, size: [2.4 * s, 3.6 * s], life: .13, color, extra: 7, soft: .8 });                                                                              // core: flash
    fx.emit('ring', { p, size: [.6 * s, 4.6 * s], life: .42, color, vary: 0 });                                                                                              // edge: shock ring
    fx.emit('puff', { n: 13, p: c, spread: .45 * s, dir: [0, 1, 0], cone: .85, up: true, speed: [2 * s, 7 * s], drag: 4.6, gravity: -1.6, size: [.5 * s, 1.35 * s], life: [.55, 1.05], color, extra: 1, soft: .7, spin: .8 }); // body: fire that turns to smoke
    fx.emit('spark', { n: 34, p: c, cone: .92, up: true, speed: [6 * s, 17 * s], drag: 3.4, gravity: 9, size: .035 * s, life: [.25, .75], color });
    fx.emit('chunk', { n: 12, p: c, cone: .75, up: true, speed: [3 * s, 8 * s], drag: 1.2, gravity: 13, size: .13 * s, life: [1.3, 2], color: [.2, .17, .15], extra: 1, spin: 9, vary: .5 });                                  // debris
    fx.emit('puff', { n: 7, at: [.12, .35], p: c, spread: .8 * s, cone: .5, speed: [.6, 1.6], drag: 1.4, gravity: -.7, size: [.7 * s, 1.7 * s], life: [1.1, 1.9], color: [.5, .5, .55], soft: .9, spin: .4 });                 // aftermath: smoke
    fx.emit('mark', { p, size: 2.1 * s, life: 7, color, extra: .45, vary: .1 });                                                                                              // aftermath: scorch
  },
  slash(fx, { p, s, color = [.35, 1.35, 2.2], dir = [0, 0, 1] }) {
    const c = add(p, [0, 1.05 * s, 0]);
    fx.emit('arc', { p: c, dir, axis: unit([.42, 1, .1]), extra: 3.5, size: [1.9 * s, 2.15 * s], life: .36, color, vary: 0 });
    fx.emit('arc', { p: c, at: .03, dir, axis: unit([.36, 1, .1]), extra: 3.1, size: [1.5 * s, 1.75 * s], life: .28, color: color.map((x) => x * .5), vary: 0 });
    fx.light({ p: add(c, dir, 1.3 * s), color, power: 3, radius: 5 * s, at: .04, life: .22 });
    fx.emit('glow', { p: add(c, dir, 1.9 * s), at: .06, size: [.7 * s, 1.1 * s], life: .11, color, extra: 5 });
    fx.emit('spark', { n: 14, at: .06, p: add(c, dir, 1.9 * s), dir: unit(add([dir[2], .3, -dir[0]], dir, .4)), cone: .3, speed: [4, 10], drag: 4, gravity: 8, size: .025 * s, life: [.15, .4], color });
  },
  slam(fx, { p, s, color = [2.4, .75, .2], wind = .9 }) { // the circle runs on the game clock: it must be full exactly when the damage happens
    fx.emit('circle', { p, size: 3 * s, life: wind, color: [2.2, .28, .16], clock: GAME, vary: 0, rot: 0 });
    fx.emit('mark', { at: wind, p, size: 2.9 * s, life: 6, color, extra: 1, vary: 0, clock: GAME });
    fx.emit('ring', { at: wind, p, size: [1 * s, 4.4 * s], life: .42, color: [.62, .5, .38], vary: 0, clock: GAME });
    fx.emit('chunk', { n: 16, at: wind, p, spread: 1.6 * s, dir: [0, 1, 0], cone: .4, up: true, speed: [3, 7.5], drag: 1, gravity: 14, size: .2 * s, life: [1, 1.7], color: [.3, .26, .22], spin: 8, vary: .6, clock: GAME });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, d = [Math.cos(a), .12, Math.sin(a)]; fx.emit('puff', { at: wind + .01, p: add(p, d, 1.5 * s), dir: d, speed: [3, 5], drag: 3.4, gravity: -.3, size: [.4 * s, 1.05 * s], life: [.6, 1], color: [.62, .54, .45], soft: .6, spin: .8, clock: GAME }); }
    fx.light({ p: add(p, [0, 1, 0]), at: wind, color, power: 5, radius: 8 * s, life: .4, clock: GAME });
  },
  lightning(fx, { p, s, color = [.75, .95, 2.6] }) {
    fx.emit('spark', { n: 14, p: add(p, [0, .2, 0]), spread: 1.3 * s, dir: [0, 1, 0], cone: .1, speed: [1, 3], drag: 1, size: .018 * s, life: [.2, .34], color });                                              // anticipation: the ground crackles
    fx.emit('bolt', { at: .1, p, axis: unit([.08, 1, .05]), extra: 9 * s, size: .05 * s, life: .12, color: color.map((x) => x * .5) });
    fx.emit('bolt', { n: 2, at: .2, p, axis: unit([.06, 1, .04]), extra: 9 * s, size: .28 * s, life: .3, color, vary: .1 });
    for (let i = 0; i < 4; i++) fx.emit('bolt', { at: .2 + i * .03, p: add(p, [0, (1.5 + i * 1.4) * s, 0]), axis: unit([Math.cos(i * 2.2), .35, Math.sin(i * 2.2)]), extra: 2.2 * s, size: .09 * s, life: .2, color });
    fx.light({ p: add(p, [0, 1.8 * s, 0]), at: .2, color, power: 10, radius: 13 * s, attack: .008, life: .36 });
    fx.emit('glow', { at: .2, p: add(p, [0, .3, 0]), size: [1.8 * s, 2.4 * s], life: .16, color, extra: 9, soft: .6 });
    fx.emit('spark', { n: 26, at: .2, p: add(p, [0, .1, 0]), cone: .8, up: true, speed: [4, 11], drag: 2.6, gravity: 10, size: .026 * s, life: [.25, .7], color });
    fx.emit('puff', { n: 5, at: .26, p, spread: .5 * s, cone: .4, up: true, speed: [.6, 1.4], drag: 1.4, gravity: -.6, size: [.35 * s, .95 * s], life: [.8, 1.4], color: [.55, .58, .7], soft: .6 });
    fx.emit('mark', { at: .2, p, size: 1.4 * s, life: 5, color, extra: 1 });
  },
  missile(fx, { p, s, color = [1.7, .45, 2.3], from = [-4.5, 1.2, 1.2], speed = 12 }) {
    const a = add(p, from), b = add(p, [0, 1.1 * s, 0]), way = add(b, a, -1), far = Math.hypot(...way), d = unit(way), fly = far / speed, charge = .32;
    for (let i = 0; i < 16; i++) { const out = unit([fx.rnd(-1, 1), fx.rnd(-1, 1), fx.rnd(-1, 1)]), R = fx.rnd(.7, 1.2) * s; fx.emit('spark', { at: fx.rnd(0, .1), p: add(a, out, R), dir: out.map((x) => -x), speed: R / .2, size: .02 * s, life: .2, color }); } // anticipation: light runs together
    fx.emit('orb', { p: a, size: [.05 * s, .5 * s], life: charge, color, vary: 0 });
    fx.emit('orb', { at: charge, p: a, dir: d, speed, size: .52 * s, life: fly, color, vary: 0 });
    for (let x = 0; x < far; x += .07) fx.emit('glow', { at: charge + x / speed, p: add(a, d, x), spread: .05 * s, size: [.36 * s, .08 * s], life: [.2, .42], color: color.map((v) => v * .75) });                                                     // the trail is laid out in advance
    const T = charge + fly;
    fx.light({ p: b, at: T, color, power: 7, radius: 8 * s, life: .4 }); fx.light({ p: a, color, power: 2, radius: 4 * s, attack: charge, life: charge + .15 });
    fx.emit('glow', { at: T, p: b, size: [1.4 * s, 2.2 * s], life: .14, color, extra: 6, soft: .4 });
    fx.emit('ring', { at: T, p: b, axis: d, size: [.3 * s, 1.9 * s], life: .32, color, vary: 0 });
    fx.emit('puff', { n: 7, at: T, p: b, spread: .2 * s, cone: 1, speed: [1.5, 4], drag: 5, size: [.3 * s, .8 * s], life: [.35, .65], color, extra: 1, soft: .4 });
    fx.emit('spark', { n: 24, at: T, p: b, dir: d.map((x) => -x), cone: .75, speed: [4, 12], drag: 4, gravity: 3, size: .028 * s, life: [.2, .55], color });
  },
  portal(fx, { p, s, color = [.2, 1.6, 1.15], hold = 2.4 }) { // a loop with a beginning and an end: opens, turns, tears shut
    const c = add(p, [0, 1.45 * s, 0]);
    fx.emit('vortex', { p: c, axis: [0, 0, 1], size: 1.6 * s, life: hold, color, vary: 0, soft: .25 });
    fx.light({ p: add(c, [0, 0, 1]), color, power: 3.2, radius: 7 * s, attack: .35, life: hold });
    fx.emit('ring', { at: .1, p, size: [.5 * s, 2.4 * s], life: .5, color, vary: 0 });
    for (let i = 0; i < 46; i++) { const a = fx.rnd(0, 6.283), at = fx.rnd(.15, hold - .5), o = [Math.cos(a) * 1.03 * s, Math.sin(a) * 1.36 * s, 0]; fx.emit('spark', { at, p: add(c, o), dir: unit([-Math.sin(a) + Math.cos(a) * .3, Math.cos(a) + Math.sin(a) * .3, fx.rnd(-.3, .5)]), speed: [1.5, 3.5], drag: 2.2, gravity: 1, size: .022 * s, life: [.3, .6], color }); }
    fx.emit('glow', { at: hold - .12, p: c, size: [1.2 * s, .5 * s], life: .16, color, extra: 4 });
  },
};
/** When to look at each effect, in seconds: a strip needs the anticipation, the peak, the fall and the leftovers. */
export const MOMENTS = { explosion: [.03, .1, .24, .45, .85, 1.5], slash: [.03, .08, .14, .2, .27, .34], slam: [.3, .85, .95, 1.1, 1.4, 2], lightning: [.12, .21, .28, .4, .6, 1.1], missile: [.2, .5, .7, .77, .9, 1.1], portal: [.1, .3, .8, 1.5, 2.2, 2.36] };
