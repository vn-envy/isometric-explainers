/* Palettes. Scenes never write a hex value: they name a ROLE (structure, ground, water, air, power, signal) and a
 * STATE (normal, lit), and the current palette (palettes.json) resolves it to a token map that isogen's emit() and the
 * raw-SVG helpers use. The page tokens (bg, ink, muted, surface, track) come from the same palette. */
import DATA from '../../palettes.json';

export type Role = 'structure' | 'ground' | 'water' | 'air' | 'power' | 'signal';
export type State = 'normal' | 'lit';
export type Tokens = Record<string, string>;
const D: any = DATA;

let NAME = 'colour-light';
let PAL: any = D.palettes[NAME];
let PAGE: Tokens = D.pages[PAL.page];
const cache = new Map<string, Tokens>();

export const PALETTE_NAMES: string[] = Object.keys(D.palettes);
export function setPalette(name: string) {
  if (!D.palettes[name]) throw new Error(`unknown palette ${name}; one of ${PALETTE_NAMES.join(', ')}`);
  NAME = name; PAL = D.palettes[name]; PAGE = D.pages[PAL.page]; cache.clear();
}
export const paletteName = () => NAME;
export const paletteKind = (): 'colour' | 'mono' | 'accent' => PAL.kind;
export const isDark = () => PAL.mode === 'dark';
export const markTheme = (): string => PAL.mark;
/** page tokens: bg, ink, muted, surface, track */
export const page = (): Tokens => PAGE;

/** the token map for a role in a state, ready for emit(): face mid shade stroke detail mark plate card active accent ink hot go gold ... */
export function ramp(role: Role | string, state: State | string = 'normal'): Tokens {
  const key = role + '|' + state;
  let t = cache.get(key);
  if (t) return t;
  const fam = PAL.roles[role] || PAL.roles.structure;
  const base = D.ramps[PAL.mode][fam], common = D.common[PAL.common];
  const acc = PAL.accent ? D.ramps[PAL.mode][PAL.accent] : null;
  // accent-led palettes: the brand family takes every saturated job (detail, active, accent), bodies stay neutral
  const detail = acc ? acc.detail : base.detail, active = acc ? acc.active : base.active;
  const accent = acc ? acc.stroke : (fam === 'mono' ? base.stroke : base.stroke);
  const lit = state === 'lit' || state === 'light-active' || state === 'dark-active';
  t = {
    face: lit ? active : base.face, mid: base.mid, shade: base.shade, stroke: base.stroke,
    detail: lit ? common.activeMark : detail, mark: detail, plate: base.face, card: base.card, active, accent,
    none: 'none', white: common.white, ink: common.ink,
    hot: acc ? detail : common.hot, go: acc ? detail : common.go, gold: common.gold, goldEdge: common.goldEdge,
    // a solid body (a planet): a light tone on a light page (like the slab), the shade tone on a dark page; its
    // highlight is drawn as a soft gradient of `glint`
    live: detail, rest: base.shade, body: base.shade, glint: PAL.mode === 'dark' ? base.stroke : base.face, surface: PAGE.surface, bg: PAGE.bg, text: PAGE.ink, muted: PAGE.muted,
  };
  cache.set(key, t);
  return t;
}
/** one token of a role: col('power', 'detail') */
export const col = (role: Role | string, token: string, state: State | string = 'normal') => ramp(role, state)[token];
/** the accent (caption rims, leaders, plate rims, progress) of a role */
export const accent = (role: Role | string) => ramp(role).accent;
/** the live colour of a role's phenomenon (comets, current dashes, wavefronts) */
export const live = (role: Role | string) => ramp(role).detail;

/* ---------- contrast (WCAG 2.x relative luminance) ---------- */
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export function luminance(h: string) {
  const [r, g, b] = hex(h).map(c => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
/** the colour of a role's meaning-carrying mark drawn ON a given colour: its live colour when that keeps 3:1 against
 *  the colour beneath (WCAG 1.4.11), else the first of its stroke / card / the page ink that does */
export function markOn(role: Role | string, on: string, min = 3) {
  const r = ramp(role), cands = [r.detail, r.stroke, r.card, r.accent, PAGE.ink, PAGE.bg];
  return cands.find(c => c && c.startsWith('#') && contrast(c, on) >= min) || cands.reduce((a, b) => (contrast(b, on) > contrast(a, on) ? b : a));
}
/** like markOn, but the colour keeps `min` contrast even when drawn at opacity `op` over `on`: QA registers a mark
 *  from 0.9 opacity up (phen.ts mark), so a mark that fades in or out must pass at 0.9, not only at full strength */
export function markOnAt(role: Role | string, on: string, min = 3, op = .9) {
  const at = (c: string) => contrast(mixHex(on, c, op), on);
  const r = ramp(role), cands = [r.detail, r.stroke, r.card, r.accent, PAGE.ink, PAGE.bg].filter(c => c && c.startsWith('#'));
  return cands.find(c => at(c) >= min) || cands.reduce((a, b) => (at(b) > at(a) ? b : a));
}
/** text in an accent colour falls back to ink where the accent would read below WCAG AA (4.5:1) on its plate */
export function textOn(fg: string, bg: string, min = 4.5) { return contrast(fg, bg) >= min ? fg : PAGE.ink; }
/** a colour as text on bg: itself if it reads at AA, else mixed toward the page ink just until it does (keeps the hue:
 *  an Indic headline's payoff word, which has no italic, is set in this colour) */
export function inkTint(fg: string, bg: string, min = 4.5) { for (let k = 0; k <= 1.0001; k += .05) { const c = k ? mixHex(fg, PAGE.ink, k) : fg; if (contrast(c, bg) >= min) return c; } return PAGE.ink; }
export function mixHex(a: string, b: string, k: number) {
  if (k <= 0) return a; if (k >= 1) return b;
  const A = hex(a), B = hex(b);
  return '#' + A.map((v, i) => Math.round((v + (B[i] - v) * k) * 255).toString(16).padStart(2, '0')).join('');
}
/** greyscale by luminance (the brand mark in mono palettes) */
export function grey(h: string) { const l = luminance(h), s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - .055, v = Math.round(s * 255).toString(16).padStart(2, '0'); return '#' + v + v + v; }
