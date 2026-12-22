// mini.js: a complete small WebGL2 renderer for games. HDR, one stable shadow map, instancing, physically based light from an analytic sky, bloom, tone mapping, dynamic resolution, context loss.
// Plain ES module, no dependencies. Demo: python3 -m http.server   then open /demo.html
//
//   const r = new Renderer(canvas);
//   const boxes = r.batch(box(1, 1, 1, 0.08), 500);              // everything is instanced; a single object is a batch of 1
//   boxes.set(i, [x, y, z], yaw, [sx, sy, sz], [r, g, b], { rough: 0.5, metal: 0, glow: 0 });
//   r.sun.dir = [0.4, 0.6, 0.3]; r.camera.eye = [0, 5, 12]; r.camera.target = [0, 1, 0];
//   r.render(time);

// ── small maths (column-major, right-handed, y up)
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]; return o; };
export const look = (eye, at, up = [0, 1, 0]) => { const z = norm(sub(eye, at)), x = norm(cross(up, z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]); };
export const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); };
export const ortho = (s, n, f) => new Float32Array([1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
export const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); }; // work in linear light from the first line on

// ── geometry: { pos, nrm, idx }
/** Box with bevelled edges. The bevel catches the light: it is what makes simple shapes look made instead of generated. */
export function box(w, h, d, b = 0.05) {
  const pos = [], nrm = [], idx = [], H = [w / 2, h / 2, d / 2]; b = Math.min(b, ...H.map((v) => v * 0.98));
  const quad = (p, n) => { const i = pos.length / 3; for (const q of p) pos.push(...q); for (const q of n) nrm.push(...q); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  const V = (s, a) => s.map((v, k) => v * (H[k] - (k === a ? 0 : b))); // corner of face a
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) { const u = (a + 1) % 3, v = (a + 2) % 3, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i * s; q[v] = j; return q; }), n = [0, 0, 0]; n[a] = s; quad(c.map((q) => V(q, a)), [n, n, n, n]); }
  if (b <= 0) return { pos, nrm, idx, keep: 0 }; // 12 triangles instead of 44, for windows and far things
  for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const s of [1, -1]) for (const t of [1, -1]) { const q = (e, f) => { const c = [0, 0, 0]; c[a] = e; c[u] = s; c[v] = t; return V(c, f); }, n = (f) => { const c = [0, 0, 0]; c[f] = f === u ? s : t; return c; }, p = [q(-1, u), q(1, u), q(1, v), q(-1, v)], m = [n(u), n(u), n(v), n(v)]; if (s * t < 0) { p.reverse(); m.reverse(); } quad(p, m); } }
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) { const c = [x, y, z], i = pos.length / 3; for (let a = 0; a < 3; a++) { pos.push(...V(c, a)); const n = [0, 0, 0]; n[a] = c[a]; nrm.push(...n); } idx.push(...(x * y * z > 0 ? [i, i + 1, i + 2] : [i, i + 2, i + 1])); }
  return { pos, nrm, idx, keep: w === 1 && h === 1 && d === 1 ? 1 : 0 };
}
export function sphere(r = 1, seg = 32, rings = 20) { const pos = [], nrm = [], idx = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const v = (j / rings) * Math.PI, u = (i / seg) * Math.PI * 2, n = [Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u)]; nrm.push(...n); pos.push(...n.map((k) => k * r)); if (i < seg && j < rings) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } } return { pos, nrm, idx }; }

/** A profile [[radius, y]…] from bottom to top, turned around the y axis: towers, cones, vases, crowns of trees. 4 segments make pyramids and hipped roofs (half width = radius × 0.707). */
export function lathe(rows, seg = 24, flat = seg < 9) {
  const pos = [], nrm = [], idx = [], at = (i) => ((i + 0.5) / seg) * Math.PI * 2;
  for (let j = 0; j + 1 < rows.length; j++) { const [r0, y0] = rows[j], [r1, y1] = rows[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l; for (let i = 0; i < seg; i++) { const k = pos.length / 3; for (const [a, r, y] of [[at(i), r0, y0], [at(i), r1, y1], [at(i + 1), r1, y1], [at(i + 1), r0, y0]]) { const q = flat ? at(i + 0.5) : a; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nrm.push(Math.cos(q) * nr, ny, Math.sin(q) * nr); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); } }
  return { pos, nrm, idx };
}

// ── shaders. The sky is one function: background, ambient light, reflections and fog all ask it, so they always match.
const SKY = `
uniform vec3 uSun, uSunCol, uZenith, uHorizon, uGround;
vec3 sky(vec3 d, float rough) { // rough blurs the picture, so the same function serves mirrors and matt surfaces
  float y = d.y, w = mix(0.02, 0.9, rough); vec3 c = mix(uHorizon, uZenith, pow(clamp((y + w) / (1.0 + w), 0.0, 1.0), mix(0.55, 1.0, rough)));
  c = mix(uGround, c, smoothstep(-w, w, y)); float s = max(dot(d, uSun), 0.0);
  return c + uSunCol * (0.20 * pow(s, mix(24.0, 2.0, rough)) + 0.05 * pow(s, 4.0)); }
vec3 haze(vec3 d) { return sky(normalize(vec3(d.x, max(d.y, 0.03), d.z)), 0.0); } // what distance fades into: exactly the sky just above the horizon, so the world has no edge`;
const VERT = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 iPos; layout(location=3) in vec4 iScl; layout(location=4) in vec4 iCol; layout(location=5) in vec4 iMat;
uniform mat4 uVP; out vec3 vW, vN; out vec4 vC; out vec3 vM;
void main() { float c = cos(iPos.w), s = sin(iPos.w); mat3 R = mat3(c, 0, -s, 0, 1, 0, s, 0, c); vec3 p = iScl.w > 0.5 ? sign(aPos) * max(0.5 * iScl.xyz - 0.5 + abs(aPos), 0.0) : aPos * iScl.xyz; vW = R * p + iPos.xyz; vN = R * (iScl.w > 0.5 ? aNrm : aNrm / iScl.xyz); // w = 1: a unit box whose bevel keeps its width however the box is stretched
  vC = iCol; vM = iMat.xyz; gl_Position = uVP * vec4(vW, 1); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 vW, vN; in vec4 vC; in vec3 vM; out vec4 o; uniform vec3 uEye; uniform mat4 uLight; uniform sampler2DShadow uShadow; uniform float uTexel, uFog;
${SKY}
float shadow(vec3 n) {
  float nl = max(dot(n, uSun), 0.0); vec3 p = vW + n * uTexel * (1.5 + 2.5 * (1.0 - nl)); // offset along the normal instead of a depth bias: no acne, no floating shadows
  vec4 q = uLight * vec4(p, 1); vec3 c = q.xyz * 0.5 + 0.5; if (c.z > 1.0) return 1.0; float s = 0.0, t = 1.0 / float(textureSize(uShadow, 0).x);
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832; // interleaved gradient noise turns banding into fine grain
  for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + 0.5) / 8.0) * 2.2, f = float(i) * 2.39996 + a; s += texture(uShadow, vec3(c.xy + vec2(cos(f), sin(f)) * r * t, c.z)); }
  vec2 e = smoothstep(0.84, 1.0, abs(q.xy)); return mix(s / 8.0, 1.0, max(e.x, e.y)); }
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vW), h = normalize(v + uSun), alb = vC.rgb; float rough = clamp(vM.x, 0.06, 1.0), metal = vM.y, nl = max(dot(n, uSun), 0.0), nv = max(dot(n, v), 1e-3), nh = max(dot(n, h), 0.0), vh = max(dot(v, h), 0.0);
  float a2 = rough * rough * rough * rough, dd = nh * nh * (a2 - 1.0) + 1.0, D = a2 / (3.1416 * dd * dd), k = (rough + 1.0) * (rough + 1.0) / 8.0, G = 1.0 / (4.0 * mix(k, 1.0, nl) * mix(k, 1.0, nv));
  vec3 f0 = mix(vec3(0.04), alb, metal), F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0), dif = alb * (1.0 - metal) / 3.1416, sun = uSunCol * nl * (nl > 0.0 ? shadow(n) : 0.0);
  float fr = pow(1.0 - nv, 5.0); vec3 Fe = f0 + (max(vec3(1.0 - rough), f0) - f0) * fr; // ambient: matt part from the blurred sky, glossy part from the sky in the mirror direction
  vec3 col = (dif * (1.0 - F) + min(D * G, 60.0) * F) * sun * 3.1416 + alb * (1.0 - metal) * sky(n, 1.0) + Fe * sky(reflect(-v, n), rough) * mix(1.0, 0.65, rough); col += alb * vM.z;
  float d = length(uEye - vW); col = mix(haze(normalize(vW - uEye)), col, exp(-pow(d * uFog, 1.5))); o = vec4(col, 1); }`;
const DEPTH = `#version 300 es
void main() {}`;
const FULL = `#version 300 es
out vec2 u; void main() { u = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(u * 2.0 - 1.0, 1, 1); }`;
const BACK = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform mat4 uInv; ${SKY}
void main() { vec4 p = uInv * vec4(u * 2.0 - 1.0, 1, 1), q = uInv * vec4(u * 2.0 - 1.0, -1, 1); vec3 d = normalize(p.xyz / p.w - q.xyz / q.w); o = vec4((d.y > 0.03 ? sky(d, 0.0) : haze(d)) + uSunCol * 40.0 * smoothstep(0.99985, 0.99995, dot(d, uSun)), 1); }`;
const DOWN = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; uniform float uFirst;
vec3 s(vec2 d) { return min(texture(t, u + d / vec2(textureSize(t, 0))).rgb, 200.0); } // the clamp stops one insane pixel from flooding the screen
void main() { vec3 a = s(vec2(-1)), b = s(vec2(1, -1)), c = s(vec2(-1, 1)), d = s(vec2(1)), e = s(vec2(0)); vec3 r = (a + b + c + d) * 0.125 + e * 0.5;
  if (uFirst > 0.0) { float l = max(r.r, max(r.g, r.b)); r *= max(l - uFirst, 0.0) / max(l, 1e-4); r /= 1.0 + l * 0.05; } o = vec4(r, 1); }`;
const UP = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D t; uniform float k; void main() { vec2 p = 1.0 / vec2(textureSize(t, 0)); vec3 c = texture(t, u).rgb * 4.0; for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; vec2 d = vec2(cos(a), sin(a)); c += texture(t, u + d * p).rgb * 2.0 + texture(t, u + (d + vec2(-d.y, d.x)) * p).rgb; } o = vec4(c / 16.0 * k, 1); }`;
const FINAL = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D t, b; uniform float uExp, uBloom, uTime;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
void main() { vec3 c = texture(t, u).rgb + texture(b, u).rgb * uBloom; vec2 q = u - 0.5; c *= uExp * (1.0 - dot(q, q) * 0.55); c = pow(aces(c), vec3(1.0 / 2.2)); o = vec4(c + (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1); }`; // the last term is dithering: no bands in dark skies

export class Renderer {
  constructor(canvas, { samples = 4, shadow = 2048, levels = 6 } = {}) {
    Object.assign(this, { canvas, samples, shadowSize: shadow, levels, batches: [], camera: { eye: [0, 4, 10], target: [0, 1, 0], fov: 0.8, near: 0.1, far: 400 }, sun: { dir: [0.5, 0.45, 0.4], color: [3.2, 2.3, 1.5] }, sky: { zenith: [0.12, 0.27, 0.62], horizon: [0.95, 0.62, 0.42], ground: [0.16, 0.13, 0.13] }, shadowArea: { center: [0, 0, 0], size: 20 }, fog: 0.008, exposure: 0.8, bloom: 0.6, threshold: 1.1, scale: 1, stats: { draws: 0, triangles: 0 } });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.init(); }); this.init(); // phones take the context away when the app goes to the background; without preventDefault it never returns
  }
  init() {
    const gl = (this.gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false })); if (!gl) throw new Error('WebGL2 is not available');
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float'); this.fmt = this.hdr ? gl.RGBA16F : gl.RGBA8; this.prog = {}; this.size = ''; this.main = this.chain = null; // objects of a lost context may not even be deleted
    this.vao0 = gl.createVertexArray();
    for (const [k, v, f] of [['mesh', VERT, FRAG], ['depth', VERT, DEPTH], ['back', FULL, BACK], ['down', FULL, DOWN], ['up', FULL, UP], ['final', FULL, FINAL]]) this.prog[k] = this.program(v, f);
    const t = (this.shadowTex = gl.createTexture()); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadowFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); for (const b of this.batches) b.upload(gl);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i), l = gl.getUniformLocation(p, a.name); u[a.name] = { [gl.FLOAT]: (v) => gl.uniform1f(l, v), [gl.FLOAT_VEC3]: (v) => gl.uniform3fv(l, v), [gl.FLOAT_MAT4]: (v) => gl.uniformMatrix4fv(l, false, v) }[a.type] || ((v) => gl.uniform1i(l, v)); }
    return { p, set: (o) => { gl.useProgram(p); for (const k in o) u[k]?.(o[k]); } };
  }
  batch(geometry, count = 1) { const b = new Batch(geometry, count); b.upload(this.gl); this.batches.push(b); return b; }
  target(w, h, depth) { // colour texture with its framebuffer; the scene target also gets multisampled buffers
    const gl = this.gl, o = { w, h, tex: gl.createTexture(), fbo: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, o.tex); gl.texStorage2D(gl.TEXTURE_2D, 1, this.fmt, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0);
    if (depth) { const n = Math.min(this.samples, gl.getParameter(gl.MAX_SAMPLES)); o.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, o.ms); o.rb = [[gl.COLOR_ATTACHMENT0, this.fmt], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]].map(([a, f]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, f, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; }); } return o;
  }
  resize(w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2)) {
    const gl = this.gl, W = Math.max(8, Math.round(w * dpr * this.scale)), H = Math.max(8, Math.round(h * dpr * this.scale)), key = W + 'x' + H; if (key === this.size) return; this.size = key; this.canvas.width = W; this.canvas.height = H;
    for (const t of [this.main, ...(this.chain || [])].filter(Boolean)) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (t.ms) { gl.deleteFramebuffer(t.ms); t.rb.forEach((r) => gl.deleteRenderbuffer(r)); } }
    this.main = this.target(W, H, true); this.chain = []; for (let i = 1; i <= this.levels && Math.min(W, H) >> i > 3; i++) this.chain.push(this.target(W >> i, H >> i));
  }
  full(to, prog, uniforms, ...tex) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.fbo : null); gl.viewport(0, 0, to ? to.w : this.canvas.width, to ? to.h : this.canvas.height); tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); prog.set(uniforms); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  scene(prog, vp, uniforms = {}, shadow = false) { const gl = this.gl; prog.set({ uVP: vp, ...uniforms }); for (const b of this.batches) if (b.count && b.visible && (b.shadow || !shadow)) { b.sync(gl); gl.bindVertexArray(b.vao); gl.drawElementsInstanced(gl.TRIANGLES, b.n, gl.UNSIGNED_INT, 0, b.count); this.stats.draws++; this.stats.triangles += (b.n / 3) * b.count; } }

  render(time = 0) {
    if (this.lost) return; this.resize(); const gl = this.gl, C = this.camera, m = this.main, dir = norm(this.sun.dir); this.stats.draws = this.stats.triangles = 0; gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
    // 1 shadow map. The area moves in whole texels, otherwise shadow edges crawl when the camera moves
    const A = this.shadowArea, texel = (2 * A.size) / this.shadowSize, side = look(dir, [0, 0, 0]), c = [0, 1, 2].map((r) => Math.round((side[r] * A.center[0] + side[r + 4] * A.center[1] + side[r + 8] * A.center[2]) / texel) * texel), view = side.slice(); view[12] = -c[0]; view[13] = -c[1]; view[14] = -c[2]; const light = mul(ortho(A.size, -A.size * 4, A.size * 4), view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); this.scene(this.prog.depth, light, {}, true); gl.disable(gl.POLYGON_OFFSET_FILL);
    // 2 the scene, in linear light, multisampled
    const V = look(C.eye, C.target), P = persp(C.fov, m.w / m.h, C.near, C.far), vp = mul(P, V), S = { uSun: dir, uSunCol: this.sun.color, uZenith: this.sky.zenith, uHorizon: this.sky.horizon, uGround: this.sky.ground }; gl.bindFramebuffer(gl.FRAMEBUFFER, m.ms); gl.viewport(0, 0, m.w, m.h); gl.clear(gl.DEPTH_BUFFER_BIT); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    this.scene(this.prog.mesh, vp, { ...S, uEye: C.eye, uLight: light, uShadow: 0, uTexel: texel, uFog: this.fog });
    // sky last, at the far plane: only the pixels nobody covered are paid for
    gl.depthMask(false); this.prog.back.set({ ...S, uInv: inverse(vp) }); gl.bindVertexArray(this.vao0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, m.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.fbo); gl.blitFramebuffer(0, 0, m.w, m.h, 0, 0, m.w, m.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, m.ms); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); // phones: do not write what nobody reads
    // 3 bloom: down the chain with a small blur, up again adding every size
    gl.disable(gl.DEPTH_TEST); const L = this.chain; L.forEach((t, i) => this.full(t, this.prog.down, { t: 0, uFirst: i ? 0 : this.hdr ? this.threshold : 0.75 }, i ? L[i - 1].tex : m.tex)); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = L.length - 1; i > 0; i--) this.full(L[i - 1], this.prog.up, { t: 0, k: 0.9 }, L[i].tex); gl.disable(gl.BLEND);
    // 4 tone mapping, vignette, dithering
    this.full(null, this.prog.final, { t: 0, b: 1, uExp: this.exposure, uBloom: this.bloom, uTime: time % 10 }, m.tex, L[0].tex);
  }

  /** Call once per frame with the measured frame time. Changes the resolution slowly and rarely: every change costs a reallocation. */
  adapt(ms, target = 16.7) { this.avg = this.avg ? this.avg * 0.95 + ms * 0.05 : ms; if ((this.wait = (this.wait ?? 90) - 1) > 0) return; const s = this.scale; if (this.avg > target * 1.25 && s > 0.5) this.scale = Math.max(0.5, s * 0.85); else if (this.avg < target * 1.04 && s < 1 && !this.dropped) this.scale = Math.min(1, s * 1.1); else return; if (this.scale < s) this.dropped = true; this.wait = 120; }
}

export function inverse(m) { const o = new Float32Array(16), a = (i, j) => m[(j % 4) * 4 + (i % 4)]; let det = 0; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const r = [0, 1, 2, 3].filter((k) => k !== i), c = [0, 1, 2, 3].filter((k) => k !== j), d = a(r[0], c[0]) * (a(r[1], c[1]) * a(r[2], c[2]) - a(r[1], c[2]) * a(r[2], c[1])) - a(r[0], c[1]) * (a(r[1], c[0]) * a(r[2], c[2]) - a(r[1], c[2]) * a(r[2], c[0])) + a(r[0], c[2]) * (a(r[1], c[0]) * a(r[2], c[1]) - a(r[1], c[1]) * a(r[2], c[0])); o[i * 4 + j] = (i + j) % 2 ? -d : d; if (i === 0) det += a(0, j) * o[i * 4 + j]; } return o.map((v) => v / det); }

/** One geometry, many copies, one draw call. */
export class Batch {
  constructor(g, max) { this.g = g; this.max = max; this.count = max; this.visible = true; this.shadow = true; this.n = g.idx.length; this.data = new Float32Array(max * 16); this.dirty = true; for (let i = 0; i < max; i++) this.data[i * 16 + 4] = this.data[i * 16 + 5] = this.data[i * 16 + 6] = 0; }
  upload(gl) { const buf = (t, d, u) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; }, at = (l, n, st, off, div) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st, off); gl.vertexAttribDivisor(l, div); }; this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao); buf(gl.ARRAY_BUFFER, new Float32Array(this.g.pos), gl.STATIC_DRAW); at(0, 3, 0, 0, 0); buf(gl.ARRAY_BUFFER, new Float32Array(this.g.nrm), gl.STATIC_DRAW); at(1, 3, 0, 0, 0); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.g.idx), gl.STATIC_DRAW); this.inst = buf(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) at(2 + i, 4, 64, i * 16, 1); gl.bindVertexArray(null); this.dirty = false; }
  sync(gl) { if (!this.dirty) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * 16); this.dirty = false; }
  set(i, p, yaw = 0, s = 1, c = [1, 1, 1], { rough = 0.6, metal = 0, glow = 0 } = {}) { const d = this.data, o = i * 16, q = typeof s === 'number'; d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = yaw; d[o + 4] = q ? s : s[0]; d[o + 5] = q ? s : s[1]; d[o + 6] = q ? s : s[2]; d[o + 7] = this.g.keep || 0; d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; d[o + 12] = rough; d[o + 13] = metal; d[o + 14] = glow; this.dirty = true; }
}
