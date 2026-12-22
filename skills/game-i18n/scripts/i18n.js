// i18n.js: translations for games and small web apps. The English text is the key; a missing translation shows English, never a code.
//   await loadLang(detectLang(), new URL('./i18n/', import.meta.url));
//   L('Resume')   L('{n} {n|coin|coins} left', { n })   L('Play##verb')      everything after ## is a note for translators and never shown
export const LANGS = { en: 'English', vi: 'Tiếng Việt', zh: '简体中文', ja: '日本語', ko: '한국어', es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', ru: 'Русский', id: 'Bahasa Indonesia', th: 'ไทย' };
export const i18n = { lang: 'en', dict: Object.create(null) };
const KEY = 'lang', norm = (l) => { const b = String(l || '').toLowerCase().split('-')[0]; return b === 'in' ? 'id' : LANGS[b] || b === 'xx' ? b : null; }; // old Android sends "in" for Indonesian; xx = pseudo language, see below

/** ?lang=ja → what the player chose → what the browser asks for, in order → English. */
export function detectLang() {
  let saved = null; try { saved = localStorage.getItem(KEY); } catch { /* storage may be forbidden */ }
  for (const l of [new URLSearchParams(location.search).get('lang'), saved, ...(navigator.languages || [navigator.language])]) { const n = norm(l); if (n) return n; } return 'en';
}
export function saveLang(l) { try { localStorage.setItem(KEY, l); } catch { /* works until the page closes */ } }
export async function loadLang(lang, base) { i18n.lang = lang; i18n.dict = Object.create(null); document.documentElement.lang = lang === 'xx' ? 'en' : lang; if (lang !== 'en' && lang !== 'xx') try { const r = await fetch(new URL(lang + '.json', base)); if (r.ok) Object.assign(i18n.dict, await r.json()); } catch { /* English */ } }

const rules = {}, ORDER = ['zero', 'one', 'two', 'few', 'many', 'other'];
/** {n|coin|coins}: the forms stand in the order of the language's own plural classes (en one|other, ru one|few|many, ja only one). */
function form(lang, n, forms) { const r = (rules[lang] = rules[lang] || new Intl.PluralRules(lang)), c = r.resolvedOptions().pluralCategories, l = ORDER.filter((k) => c.includes(k)); return forms[Math.min(l.indexOf(r.select(Number(String(n).replace(/[^\d.]/g, '')))), forms.length - 1)]; }
export function L(en, p) {
  const lang = i18n.lang, hit = i18n.dict[en], used = hit ? lang : 'en'; let t = (hit || en).replace(/##.*$/, '');
  if (lang === 'xx') t = pseudo(t);
  return t.replace(/\{(\w+)(?:\|([^{}]*))?\}/g, (m, k, f) => (p?.[k] === undefined ? m : f === undefined ? p[k] : form(used, p[k], f.split('|'))));
}
/** Pseudo language: a third longer, with accents and brackets. Whatever still looks normal on screen was not translated; whatever has lost its bracket is cut off. */
const pseudo = (t) => '⟦' + t.replace(/\{[^{}]*\}|\[[\w-]+\]|[a-z]/gi, (c) => (c.length > 1 ? c : ({ a: 'á', e: 'ë', i: 'ï', o: 'ö', u: 'ü', n: 'ñ', c: 'ç', s: 'š', A: 'Å', E: 'É', O: 'Ø', S: 'Š' })[c] || c)) + ' ' + 'ẃxyžẃ '.repeat(Math.ceil((t.length * 0.35) / 6)).trim() + '⟧';
export const num = (n, digits = 0) => Number(n).toLocaleString(i18n.lang === 'xx' ? 'en' : i18n.lang, { maximumFractionDigits: digits });
