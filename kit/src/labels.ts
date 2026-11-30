/* Words in the scene besides the caption: the payload plate (a quantity riding its physical path: it types in left to
 * right over the first 40 % of the trip and checks at 92 %; physical quantities never show scramble glyphs, only data
 * packets may, with scramble: true), chips (scale chips, SLOWED / TIME-LAPSE / NOT TO SCALE tags),
 * part labels (at most 4 on screen), quantity plates, notes, dimension lines, scale breaks, transcript step tags and the
 * packet glyph. Every size is written against the 16:9 master and multiplied by FR.U / FR.TS, every box is clamped to
 * the safe area and registered for QA with a stable id.
 *
 * In a beat, draw items through the Clock-aware helpers at the bottom (label, tagItem, qtyItem, noteItem, dimItem):
 * they take the item's text and opacity from the schedule, so the words on screen are the words that were timed. */
import { FR } from './frame';
import { clamp } from './ease';
import { page, textOn, accent } from './palette';
import { FONT, monoText, monoWidth, esc, measure } from './text';
import { f1, pt, path, regText, regLeader, unit2, opAttr } from './svg';
import { Cam, scr } from './cam';
import { V3, add } from './iso';
import type { Clock } from './timeline';
import { payTypeK, graphemes } from './pacing';

const SCR = '#*+=/\\<>%&$@';
const S = () => FR.safe;
/** clamp a box [x, y, w, h] into the safe area */
export function clampBox(x: number, y: number, w: number, h: number): [number, number] {
  return [clamp(x, S().x0 + 2, S().x1 - 2 - w), clamp(y, Math.max(S().y0, FR.header.y1 + 8) + 2, S().y1 - 2 - h)];
}

/** payload plate at screen point `at`. k = travel progress 0..1. anchor: where the plate sits relative to the point */
export function payload(label: string, at: number[], k: number, acc: string, t: number, o: { id?: string; alpha?: number; dx?: number; dy?: number; anchor?: 'above' | 'below' | 'left' | 'right' | 'center'; decoded?: boolean; scramble?: boolean } = {}) {
  const s = FR.TS, alpha = o.alpha ?? 1;
  if (alpha <= .003) return '';
  const chars = graphemes(label), len = chars.length, wpx = monoWidth(label, 11) + 40, W = wpx * s, H = 22 * s;
  const seed = Math.floor(t * 24), typedK = clamp(k / payTypeK);
  const shown = o.decoded ? label
    : o.scramble ? chars.map((c, j) => c === ' ' || c === '→' || c === '·' || k >= .06 + (j / Math.max(1, len)) * .34 ? c : SCR[(j * 7 + seed * 13 + j * seed) % SCR.length]).join('')
      : chars.slice(0, Math.max(1, Math.ceil(len * typedK))).join('');
  const an = o.anchor || 'above', g = 14 * s;
  let x = at[0] - W / 2, y = at[1] - 36 * s;
  if (an === 'below') y = at[1] + g;
  if (an === 'center') y = at[1] - H / 2;
  if (an === 'left') { x = at[0] + g; y = at[1] - H / 2; }
  if (an === 'right') { x = at[0] - W - g; y = at[1] - H / 2; }
  [x, y] = clampBox(x + (o.dx || 0), y + (o.dy || 0), W, H);
  const landed = k >= .92, PG = page();
  let out = `<g transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(4)})"${opAttr(alpha)}>`;
  out += `<rect width="${f1(wpx)}" height="22" rx="2" fill="${PG.surface}" fill-opacity=".95" stroke="${acc}" stroke-opacity=".5" stroke-width="1"/>`;
  out += monoText(9, 15, shown, 11, PG.ink, { noReg: true });
  out += landed ? `<path transform="translate(${f1(wpx - 14)} 11)" d="M-3.6 .2 -1.1 2.6 3.6 -2.4" fill="none" stroke="${acc}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path transform="translate(${f1(wpx - 14)} 11) rotate(${((t * 420) % 360).toFixed(1)})" d="M0 -4A4 4 0 1 1 -4 0" fill="none" stroke="${acc}" stroke-width="1.4" stroke-linecap="round"/>`;
  regText({ id: o.id || 'pay:' + label, kind: 'payload', text: label, x, y, w: W, h: H, size: 11 * s, fg: PG.ink, bg: PG.surface, op: alpha });
  return out + '</g>';
}
/** a mono chip: rx-2 plate with mono text. size defaults to 17 x U (scale chips, tags). */
export function chip(x: number, y: number, text: string, acc: string, o: { id?: string; anchor?: 'start' | 'middle' | 'end'; op?: number; size?: number; ls?: number; color?: string; rimOp?: number; rimW?: number; h?: number; padX?: number; fillOp?: number; kind?: string } = {}) {
  const op = o.op ?? 1; if (op <= .003) return '';
  const size = o.size ?? 17 * FR.U, ls = o.ls ?? size * .06, padX = o.padX ?? size * .7, h = o.h ?? size * 1.85, PG = page();
  const w = monoWidth(text, size, ls) + padX * 2, anchor = o.anchor || 'middle';
  let x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x, y0 = y - h / 2;
  [x0, y0] = clampBox(x0, y0, w, h);
  const fg = o.color ? textOn(o.color, PG.surface) : PG.ink;
  regText({ id: o.id || `${o.kind || 'chip'}:${text}`, kind: o.kind || 'chip', text, x: x0, y: y0, w, h, size, fg, bg: PG.surface, op });
  return `<g${opAttr(op)}><rect x="${f1(x0)}" y="${f1(y0)}" width="${f1(w)}" height="${f1(h)}" rx="2" fill="${PG.surface}" fill-opacity="${o.fillOp ?? .95}" stroke="${acc}" stroke-opacity="${o.rimOp ?? 1}" stroke-width="${f1(o.rimW ?? 1.6)}"/>${monoText(x0 + padX, y0 + h / 2 + size * .36, text, size, fg, { ls, noReg: true })}</g>`;
}
/** the box a chip would take (for layout decisions) */
export function chipBox(text: string, size = 17 * FR.U) { const ls = size * .06, padX = size * .7; return { w: monoWidth(text, size, ls) + padX * 2, h: size * 1.85 }; }
/** an accent tag: SLOWED x20, TIME-LAPSE x5, SCHEMATIC, NOT TO SCALE */
export const tag = (x: number, y: number, text: string, acc: string, op: number, anchor: 'start' | 'middle' | 'end' = 'middle', id?: string) =>
  chip(x, y, text, acc, { anchor, op, color: acc, kind: 'tag', id });
/** part label on a payload-style plate (mono 11 x TS uppercase) */
export const plateLabel = (x: number, y: number, text: string, acc: string, op: number, anchor: 'start' | 'middle' | 'end' = 'middle', id?: string) =>
  chip(x, y, text.toUpperCase(), acc, { anchor, op, size: 11 * FR.TS, ls: 11 * FR.TS * .08, rimOp: .45, rimW: FR.TS, h: 22 * FR.TS, padX: 9 * FR.TS, kind: 'label', id });
/** a hairline from a part to a label point, with a port dot on the part; `id` is the text it leads to (QA checks the
 *  line crosses no other text) */
export function hair(from: number[], to: number[], op: number, id?: string) {
  if (op <= .003) return '';
  const m = page().muted;
  if (id) regLeader(id, from, to, op);
  return `<g${opAttr(op)}><path d="M${pt(from)}L${pt(to)}" stroke="${m}" stroke-width="${f1(1.2 * FR.U)}"/><circle cx="${f1(from[0])}" cy="${f1(from[1])}" r="${f1(3 * FR.U)}" fill="${m}"/></g>`;
}
/** a part label at the end of a straight hairline from its part (horizontal or vertical leaders read best). The plate is
 *  clamped into the safe area; the hairline is aimed at the plate where it actually lands (its edge facing the part),
 *  never at where it would have been before the clamp, so a clamped plate is still joined to its part */
export function partLabel(from: number[], to: number[], text: string, acc: string, op = 1, anchor?: 'start' | 'middle' | 'end', id?: string) {
  if (op <= .003) return '';
  const an = anchor || (Math.abs(to[0] - from[0]) < 2 ? 'middle' : to[0] >= from[0] ? 'start' : 'end');
  const T = text.toUpperCase(), size = 11 * FR.TS, h = 22 * FR.TS, w = monoWidth(T, size, size * .08) + 2 * 9 * FR.TS;
  const [bx, by] = clampBox(an === 'middle' ? to[0] - w / 2 : an === 'end' ? to[0] - w : to[0], to[1] - h / 2, w, h);
  const inX = (x: number) => clamp(x, bx + 6, bx + w - 6), inY = (y: number) => clamp(y, by + 6, by + h - 6);
  let end: number[];
  if (from[1] <= by) end = [inX(from[0]), by];                    // the part is above the plate: its top edge
  else if (from[1] >= by + h) end = [inX(from[0]), by + h];      // below: its bottom edge
  else end = [from[0] < bx ? bx : bx + w, inY(from[1])];         // beside: the near side
  if (an !== 'middle' && from[1] > by && from[1] < by + h) end = [from[0] < bx + w / 2 ? bx - 2 : bx + w + 2, inY(to[1])];
  return hair(from, end, op, id || `label:${T}`) + plateLabel(to[0], to[1], text, acc, op, an, id);
}
/** a quantity plate (already decoded, no status mark, case kept) */
export const qty = (x: number, y: number, text: string, acc: string, o: { op?: number; anchor?: 'start' | 'middle' | 'end'; id?: string } = {}) =>
  chip(x, y, text, acc, { anchor: o.anchor || 'middle', op: o.op, size: 11 * FR.TS, ls: 0, rimOp: .45, rimW: FR.TS, h: 22 * FR.TS, padX: 9 * FR.TS, kind: 'qty', id: o.id });
/** bare mono text in muted (dimension labels, distances beside a scale break), on a halo of the page colour so a line
 *  that runs behind it (a field line, a streamline, the dimension's own arc) never strikes through the words */
export const note = (x: number, y: number, text: string, op = 1, anchor: 'start' | 'middle' | 'end' = 'middle', fill?: string, id?: string) =>
  op > .003 ? monoText(x, y, text, 18 * FR.U, fill || page().muted, { ls: 1, anchor, op, kind: 'note', id, bg: page().bg, halo: 7 * FR.U }) : '';

/** dimension line along a world axis (>= 24 px off the object), ticks along the perpendicular world axis */
export function dimLine(a: V3, b: V3, perp: V3, label: string, c: Cam, draw = 1, o: { lx?: number; ly?: number; anchor?: 'start' | 'middle' | 'end'; op?: number; id?: string; labelOp?: number } = {}) {
  if (draw <= 0) return '';
  const A = scr(c, a), B = scr(c, b), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
  const pa = scr(c, add(a, perp)), dp = unit2([pa[0] - A[0], pa[1] - A[1]]), m = page().muted;
  const tk = (p: number[]) => `M${f1(p[0] - dp[0] * 7)} ${f1(p[1] - dp[1] * 7)}L${f1(p[0] + dp[0] * 7)} ${f1(p[1] + dp[1] * 7)}`;
  const Bd = [A[0] + (B[0] - A[0]) * draw, A[1] + (B[1] - A[1]) * draw];
  let out = `<g stroke="${m}" stroke-width="1.3" fill="none"${opAttr(o.op)}><path d="M${pt(A)}L${pt(Bd)}"/><path d="${tk(A)}${draw >= 1 ? tk(B) : ''}"/></g>`;
  out += note(mid[0] + (o.lx || 0), mid[1] + (o.ly || 0), label, (o.labelOp ?? (draw >= 1 ? 1 : 0)) * (o.op ?? 1), o.anchor || 'middle', undefined, o.id);
  return out;
}
/** scale break across a screen path at m with direction dir: two parallel slanted strokes, 26 px, 10 px apart */
export function scaleBreak(m: number[], dir: number[], half = 13, colr?: string) {
  const c0 = colr || page().muted, l = Math.hypot(dir[0], dir[1]) || 1, d = [dir[0] / l, dir[1] / l], nrm = [-d[1], d[0]];
  const st = (off: number) => { const c = [m[0] + d[0] * off, m[1] + d[1] * off], s = [nrm[0] * half + d[0] * 5, nrm[1] * half + d[1] * 5]; return `M${f1(c[0] - s[0])} ${f1(c[1] - s[1])}L${f1(c[0] + s[0])} ${f1(c[1] + s[1])}`; };
  return `<path d="${st(-5)}${st(5)}" stroke="${c0}" stroke-width="2.2" stroke-linecap="round"/>`;
}
/** story-player transcript tag: a past subject keeps its step number with a check */
export function stepTag(x: number, y: number, label: string, acc: string, op: number, id?: string) {
  if (op <= .003) return '';
  const PG = page(), s = 1.6 * FR.U, w = 18 + measure(label, 11, 500, FONT.mono) + 16;
  regText({ id: id || 'step:' + label, kind: 'step', text: label, x: x - w * s / 2, y: y - 9 * s, w: w * s, h: 18 * s, size: 11 * s, fg: PG.muted, bg: PG.surface, op });
  return `<g opacity="${(op * .9).toFixed(3)}" transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(3)})"><rect x="${-w / 2}" y="-9" width="${w}" height="18" rx="2" fill="${PG.surface}" fill-opacity=".95" stroke="${acc}" stroke-opacity=".45"/>` +
    `<text x="${-w / 2 + 7}" y="3.8" font-family="${FONT.mono}" font-weight="500" font-size="11" letter-spacing=".5" fill="${PG.muted}">${esc(label)}</text>` +
    `<path d="M${w / 2 - 14} .3l2.4 2.5 4.6 -5" fill="none" stroke="${acc}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}
/** the product's packet glyph (data riding a physical path) */
export function packet(x: number, y: number, fill: string, r = 6, op = 1) {
  if (op <= .003) return '';
  const s = r / 6 * FR.TS, rim = page().surface;
  return `<g${opAttr(op)} transform="translate(${f1(x)} ${f1(y)}) scale(${s.toFixed(3)})"><circle r="6" fill="${fill}" stroke="${rim}" stroke-width="1.5"/><circle cx="-2" cy="-2" r="1.6" fill="${rim}" opacity=".75"/></g>`;
}
/** a dotted aim line (a direction, not a signal) */
export const aim = (a: number[], b: number[], op = 1, colr?: string) => path([a, b], colr || page().muted, 2, { dash: '0.1 6', op });

/* ---------- scheduled items: the words and their timing come from the beat's Clock ---------- */
/** a part label for item `id` on a hairline from the part (from) to the plate (to) */
export const label = (b: Clock, id: string, t: number, from: number[], to: number[], anchor?: 'start' | 'middle' | 'end', op = 1) =>
  partLabel(from, to, b.txt(id), accent(b.acc), b.op(id, t) * op, anchor, id);
/** an accent tag chip for item `id` */
export const tagItem = (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' | 'middle' | 'end' = 'middle', op = 1) =>
  tag(x, y, b.txt(id), accent(b.acc), b.op(id, t) * op, anchor, id);
/** a quantity plate for item `id` */
export const qtyItem = (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' | 'middle' | 'end' = 'middle', op = 1) =>
  qty(x, y, b.txt(id), accent(b.acc), { op: b.op(id, t) * op, anchor, id });
/** a bare mono note for item `id` */
export const noteItem = (b: Clock, id: string, t: number, x: number, y: number, anchor: 'start' | 'middle' | 'end' = 'middle', op = 1) =>
  note(x, y, b.txt(id), b.op(id, t) * op, anchor, undefined, id);
/** a dimension line whose label is item `id` (the line draws on over .5 s before the label's time) */
export function dimItem(b: Clock, id: string, t: number, a: V3, bb: V3, perp: V3, c: Cam, o: { lx?: number; ly?: number; anchor?: 'start' | 'middle' | 'end' } = {}) {
  const at = b.at(id), op = b.op(id, t), draw = clamp((t - (at - .6)) / .5);
  if (op <= .003 && t > at) return '';
  // the line draws in at full strength and fades with the label at the item's end; the label fades in on its own
  const lineOp = t > at + .2 ? Math.max(op, .001) : 1;
  return dimLine(a, bb, perp, b.txt(id), c, draw, { ...o, id, labelOp: op / lineOp, op: lineOp });
}
