/* Raw SVG helpers and the house emitter. em() places shapes at the camera, emits them with isogen's emit() in the
 * palette's token map for a role and state, then applies the calibrated stroke multiplier SW = 1.3 (grammar 4).
 * The frame registry (REG) collects every text box, every declared moving region (and which of them is a beat's
 * action), every leader line and every keep-clear box (a force arrow's head), so qa.mjs can check safe areas, overlaps,
 * contrast, leaders across text, text over marks and labels arriving mid-action on the exact frame that was drawn. */
import { Shape, isoEmit } from './iso';
import { Cam, place } from './cam';
import { ramp, Role, State, Tokens } from './palette';
import { clamp } from './ease';

/** the stroke multiplier (1.3): em() multiplies every isogen stroke width by it, so multiply your own raw-SVG widths by it too (2.2 * SW) to match */
export const SW = 1.3;
export const DASH = `${(5 * SW).toFixed(1)} ${(4 * SW).toFixed(1)}`;      // 6.5 5.2: ghosts, fields, envelopes, rays
/** a number rounded to one decimal, as a string, for SVG attributes */
export const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
export const pt = (p: number[]) => `${f1(p[0])} ${f1(p[1])}`;
/** an SVG path 'd' through screen points (close to end with Z) */
export const pth = (pts: number[][], close = false) => pts.length ? 'M' + pts.map(pt).join('L') + (close ? 'Z' : '') : '';
/** an SVG opacity attribute with its leading space (op clamped to 0..1), or '' when op is undefined or at least .999 */
export const opAttr = (op?: number) => (op !== undefined && op < .999 ? ` opacity="${clamp(op).toFixed(3)}"` : '');

/** emit isogen shapes (built from world numbers or projected points) for a role in a state at a camera, as an SVG string, painted in array order. o.op group opacity; o.tok token overrides. */
export function em(shapes: Shape[], c: Cam, role: Role | string = 'structure', state: State | string = 'normal', o: { op?: number; tok?: Tokens } = {}): string {
  if (!shapes.length || (o.op !== undefined && o.op <= .003)) return '';
  let p = ramp(role, state);
  if (o.tok) p = { ...p, ...o.tok };
  const svg = isoEmit(place(shapes, c), p, false, 1)
    .replace(/stroke-width="([\d.]+)"/g, (_m: string, w: string) => `stroke-width="${(Number(w) * SW).toFixed(2)}"`)
    .replace(/stroke-dasharray="5 4"/g, `stroke-dasharray="${DASH}"`);
  return o.op !== undefined && o.op < .999 ? `<g opacity="${o.op.toFixed(3)}">${svg}</g>` : svg;
}

type PathOpt = { op?: number; dash?: string; off?: number; close?: boolean; fill?: string; fop?: number; cap?: string; join?: string };
/** a screen polyline */
export function path(pts: number[][], stroke: string, w: number, o: PathOpt = {}) {
  if (pts.length < 2 || (o.op !== undefined && o.op <= .003)) return '';
  return `<path d="${pth(pts, o.close)}" fill="${o.fill || 'none'}"${o.fop !== undefined ? ` fill-opacity="${o.fop.toFixed(3)}"` : ''} stroke="${stroke}" stroke-width="${f1(w)}" stroke-linecap="${o.cap || 'round'}" stroke-linejoin="${o.join || 'round'}"${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${o.off !== undefined ? ` stroke-dashoffset="${f1(o.off)}"` : ''}${opAttr(o.op)}/>`;
}
/** a screen circle (an SVG string): centre c and radius r in px, fill a colour; o.stroke, o.w, o.op, o.dash */
export function circle(c: number[], r: number, fill: string, o: { stroke?: string; w?: number; op?: number; dash?: string } = {}) {
  if (o.op !== undefined && o.op <= .003) return '';
  return `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r)}" fill="${fill}"${o.stroke ? ` stroke="${o.stroke}" stroke-width="${f1(o.w ?? 2)}"` : ''}${o.dash ? ` stroke-dasharray="${o.dash}"` : ''}${opAttr(o.op)}/>`;
}
export const plen = (pts: number[][]) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
/** the sub-polyline from fraction a to b of its length */
export function subPath(pts: number[][], a: number, b: number): number[][] {
  const L = plen(pts); if (L <= 0 || b <= a) return [];
  const A = a * L, B = b * L, out: number[][] = []; let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), s0 = acc, s1 = acc + l;
    if (s1 >= A && s0 <= B) {
      const t0 = clamp((A - s0) / (l || 1)), t1 = clamp((B - s0) / (l || 1));
      const P0 = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0], P1 = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
      if (!out.length) out.push(P0); out.push(P1);
    }
    acc = s1;
  }
  return out;
}
/** point and heading at fraction f of a screen polyline: [x, y, angle] */
export function pointAt(pts: number[][], f: number): [number, number, number] {
  const L = plen(pts), A = clamp(f) * L; let acc = 0;
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (acc + l >= A) { const s = (A - acc) / (l || 1); return [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, Math.atan2(q[1] - p[1], q[0] - p[0])]; } acc += l; }
  const q = pts[pts.length - 1], p = pts[pts.length - 2] || q; return [q[0], q[1], Math.atan2(q[1] - p[1], q[0] - p[0])];
}
/** a filled arrow head at p pointing along ang */
export function headAt(p: number[], ang: number, size: number, fill: string, op = 1) {
  const h = [[p[0] + Math.cos(ang) * size * .55, p[1] + Math.sin(ang) * size * .55], [p[0] + Math.cos(ang + 2.5) * size * .7, p[1] + Math.sin(ang + 2.5) * size * .7], [p[0] + Math.cos(ang - 2.5) * size * .7, p[1] + Math.sin(ang - 2.5) * size * .7]];
  return `<path d="${pth(h, true)}" fill="${fill}" stroke="${fill}" stroke-width="1.5" stroke-linejoin="round"${opAttr(op)}/>`;
}
/** a filled arrow head at p1 coming from p0 */
export function arrowHead(p1: number[], p0: number[], c: string, len = 13, op = 1) {
  const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  const q = [[p1[0], p1[1]], [p1[0] - Math.cos(a - .42) * len, p1[1] - Math.sin(a - .42) * len], [p1[0] - Math.cos(a + .42) * len, p1[1] - Math.sin(a + .42) * len]];
  return `<path d="${pth(q, true)}" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"${opAttr(op)}/>`;
}
export const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, n = 64) =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
export const unit2 = (v: number[]) => { const m = Math.hypot(v[0], v[1]) || 1; return [v[0] / m, v[1] / m]; };
let IDN = 0;
/** unique ids for clip paths within a frame */
export const uid = (p: string) => p + (IDN++).toString(36);
export const resetIds = () => { IDN = 0; };

/* ---------- the frame registry, read by qa.mjs through window.render(t)'s return value ----------
 * Every text the kit draws registers its box: a stable id (the same id on every frame it is up, so QA can measure how
 * long it stayed and when it appeared), the text it says, its size, its colour and the colour behind it (the plate it
 * sits on, or the page). A text under an opaque card (REG.vis < .5) is not visible and is not registered. */
export type TextBox = { id: string; kind: string; text: string; x: number; y: number; w: number; h: number; size: number; fg: string; bg: string; op: number };
/** a screen region: `action` marks the region of a beat's ACTION (the subject itself moving: a car driving, hopping,
 *  rolling), as opposed to a running phenomenon (a spinning fan, a beam): QA wants no new label while an action runs */
export type Region = { kind: string; x: number; y: number; w: number; h: number; action?: boolean };
/** a phenomenon mark that carries meaning (a live beam, a footprint ring, current): its colour, the colour it is drawn
 *  on and its opacity; QA wants 3:1 between the two after the opacity (WCAG 1.4.11, non-text contrast) */
export type Mark = { id: string; kind: string; fg: string; bg: string; op: number };
/** a leader line (a caption's or a label's hairline), owned by the text it leads to: QA wants it across no other text */
export type Leader = { id: string; x0: number; y0: number; x1: number; y1: number; part?: 1 };
export const REG = { texts: [] as TextBox[], moving: [] as Region[], marks: [] as Mark[], leaders: [] as Leader[], keep: [] as Region[], subs: [] as Omit<TextBox, 'size' | 'fg' | 'bg' | 'op'>[], suppress: 0, vis: 1 };
export function regText(b: Omit<TextBox, 'bg'> & { bg?: string }) {
  const op = b.op * REG.vis;
  if (REG.suppress || op < .5) return;
  REG.texts.push({ ...b, id: b.id || `${b.kind}:${b.text}`, bg: b.bg || '', op });
}
/** a part of a registered text (a narrated caption's sentence): not a text of its own for the layout checks, but its
 *  box, so QA can find the moment it appears in the final MP4 */
export function regSub(b: Omit<TextBox, 'size' | 'fg' | 'bg' | 'op'>) { if (!REG.suppress && REG.vis >= .5) REG.subs.push(b); }
/** register a meaning-carrying mark for the non-text contrast check (only marks drawn at op >= .5 count, and none
 *  while a card, the title or the end card veils the world: those fades are transitions, not what the viewer reads) */
export function regMark(m: Mark) {
  const op = m.op;
  if (REG.suppress || REG.vis < .9 || op < .5) return;
  if (REG.marks.some(x => x.id === m.id && x.fg === m.fg && x.bg === m.bg)) return;
  REG.marks.push({ ...m, op: +op.toFixed(2) });
}
/** declare a screen region where something moves this frame (rotor disc, live beam): captions must stay off it */
export function regMoving(kind: string, x0: number, y0: number, x1: number, y1: number, action = false) { if (!REG.suppress) REG.moving.push({ kind, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), ...(action ? { action: true } : {}) }); }
/** register a leader line from a to b, owned by the text `id` it leads to (only while it is visible: op >= .5);
 *  `part`: a leader withdrawing from a subject that has left (it no longer starts on what it names) */
export function regLeader(id: string, a: number[], b: number[], op = 1, part = false) {
  if (REG.suppress || op * REG.vis < .5) return;
  REG.leaders.push({ id, x0: a[0], y0: a[1], x1: b[0], y1: b[1], ...(part ? { part: 1 as const } : {}) });
}
/** register a screen box that no text may cover (a force arrow's head, the tip of a meaning-carrying mark) */
export function regKeep(kind: string, x0: number, y0: number, x1: number, y1: number, op = 1) {
  if (REG.suppress || op * REG.vis < .5) return;
  REG.keep.push({ kind, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
}
export function resetReg() { REG.texts = []; REG.moving = []; REG.marks = []; REG.leaders = []; REG.keep = []; REG.subs = []; REG.suppress = 0; REG.vis = 1; }
/** draw something without registering its text (e.g. the shrinking inner world of a dive) */
export function quiet<T>(fn: () => T): T { REG.suppress++; try { return fn(); } finally { REG.suppress--; } }
/** draw something under a card of opacity a: its texts count as visible only while 1 - a >= .5 */
export function under<T>(a: number, fn: () => T): T { const v = REG.vis; REG.vis = v * (1 - a); try { return fn(); } finally { REG.vis = v; } }
