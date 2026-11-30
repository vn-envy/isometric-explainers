/* The phenomena vocabulary (grammar 7): every invisible thing has exactly one drawing, its motion is a pure function
 * of t, linear for constant phenomena, and its speed is honest (or tagged SLOWED xN / TIME-LAPSE xN).
 * Live = full opacity in the role's detail colour; rest = about 35 % opacity, still moving. Colours come from roles.
 * Every live drawing registers itself as a MARK (svg.ts regMark) with the colour it is drawn on (o.on, default the
 * page): QA wants 3:1 between them in every palette (WCAG 1.4.11). Pass o.on when a phenomenon is drawn over a
 * body (a planet, a cable's fill), and the kit picks a role colour that keeps 3:1 there (palette.ts markOn). */
import { V3, add, sub, mul, unit, cross, VIEW, ringFrame } from './iso';
import { Cam, scr } from './cam';
import { clamp, seg } from './ease';
import { SW, DASH, f1, pth, path, pointAt, headAt, opAttr, arcPts, regMoving, regMark, regKeep } from './svg';
import { col, live, page, markOnAt, mixHex, contrast } from './palette';
/** register a live mark: fg drawn on `on` (default the page). Only a phenomenon at its live strength (op >= .9) is
 *  checked (fades and rest strength are transitions, not the state the viewer reads); look = the drawing's own
 *  opacity on top of that (a dashed field loop is drawn at .85) */
export const mark = (kind: string, fg: string, op: number, on?: string, id?: string, look = 1) => { if (op >= .9) regMark({ id: id || kind, kind, fg, bg: on || page().bg, op: op * look }); };

export const REST = .35;

/** air / fluid flow: a faint path along the flow with `n` comets riding it. phase = distance travelled (world units),
 *  speed(s) optional local speed factor (comets shorten where the medium slows). */
export function stream(c: Cam, pts: V3[], phase: number, o: { role?: string; op?: number; live?: boolean; n?: number; len?: number; fade?: number; spacing?: number; base?: boolean; on?: string } = {}) {
  const op = o.op ?? 1; if (op <= .003 || pts.length < 2) return '';
  const role = o.role || 'air', S = pts.map(q => scr(c, q));
  if (o.live) mark('stream:' + role, live(role), op, o.on);
  let L = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) { L += Math.hypot(...sub(pts[i], pts[i - 1])); acc.push(L); }
  let out = o.base === false ? '' : path(S, col(role, 'shade'), 1.1 * SW, { op: op * .8 });
  const n = o.n ?? 3, len = o.len ?? 9, fade = o.fade ?? L * .12, cyc = Math.max(L, (o.spacing ?? 0) * n);
  const atD = (d: number) => { for (let i = 1; i < acc.length; i++) if (d <= acc[i]) { const f = (d - acc[i - 1]) / ((acc[i] - acc[i - 1]) || 1); return scr(c, add(pts[i - 1], mul(sub(pts[i], pts[i - 1]), f))); } return S[S.length - 1]; };
  for (let k = 0; k < n; k++) {
    const d = ((phase + k * cyc / n) % cyc + cyc) % cyc;
    if (d > L) continue;
    const f = clamp(d / fade) * clamp((L - d) / fade); if (f <= 0) continue;
    const a = atD(Math.max(0, d - len)), b = atD(d);
    out += `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${o.live ? live(role) : col(role, 'shade')}" stroke-width="${f1(2.2 * SW)}" stroke-linecap="round"${opAttr(Math.min(1, op * (o.live ? 1 : 1.6)) * f)}/>`;
  }
  return out;
}
/** rotation sense: 90-120 deg of a world ring in the plane of rotation (e1, e2), with a filled head; draw 0..1 */
export function arcArrow(c: Cam, centre: V3, e1: V3, e2: V3, r: number, a0: number, a1: number, colr: string, draw = 1, op = 1, on?: string) {
  if (draw <= 0 || op <= .003) return '';
  mark('arc-arrow', colr, op, on);
  const pts = ringFrame(centre, e1, e2, r, 40, a0, a0 + (a1 - a0) * draw).map(q => scr(c, q));
  const end = pts[pts.length - 1], pr = pts[pts.length - 3] || pts[0], ang = Math.atan2(end[1] - pr[1], end[0] - pr[0]);
  return path(pts.slice(0, -1), colr, 2.2 * SW, { op }) + headAt(end, ang, 16, colr, op);
}
/** electric current: a dashed line on the conductor's axis, dashes travelling source -> load at constant speed.
 *  phase in cycles (t x rate); AC is stated in the label, never animated as oscillation. */
export function current(S: number[][], phase: number, o: { role?: string; op?: number; dash?: [number, number]; w?: number; color?: string; on?: string } = {}) {
  if (S.length < 2) return '';
  const dash = o.dash || [13, 9], per = dash[0] + dash[1], role = o.role || 'power';
  // the dashes take the role's live colour where it keeps 3:1 at the opacities QA checks (0.9 and up), else the role
  // colour that does: on a conductor's fill (o.on) or on the page (amber on the light page reads 3.26:1 at full
  // strength but only 2.87:1 at 0.9, so a current fading in through 0.9 failed mark-contrast)
  const bg = o.on || page().bg, liveOK = contrast(mixHex(bg, live(role), .9), bg) >= 3;
  const colr = o.color || (o.on ? markOnAt(role, o.on) : liveOK ? live(role) : markOnAt(role, bg));
  mark('current:' + role, colr, o.op ?? 1, o.on);
  return path(S, colr, o.w || 2.2 * SW, { dash: `${dash[0]} ${dash[1]}`, off: -((phase % 1 + 1) % 1) * per, op: o.op, cap: 'butt' });
}
/** a conductor drawn as a tube in screen space (edge + fill), optionally live */
export function conductor(S: number[][], w: number, o: { role?: string; lit?: boolean; op?: number } = {}) {
  const role = o.role || 'power';
  return path(S, o.lit ? col(role, 'stroke') : col('structure', 'stroke'), w + 2.6, { op: o.op }) + path(S, o.lit ? col(role, 'mid') : col('structure', 'mid'), w, { op: o.op });
}
/** a closed field loop (screen points) drawn dashed in the source's colour, with one chevron travelling along it */
export function fieldLoop(S: number[][], t: number, o: { role?: string; op?: number; period?: number; offset?: number; knock?: boolean } = {}) {
  const op = o.op ?? 1; if (op <= .003 || S.length < 2) return '';
  const cD = live(o.role || 'structure');
  mark('field:' + (o.role || 'structure'), cD, op, o.knock !== false ? page().surface : undefined, undefined, .85);
  let s = o.knock !== false ? path(S, page().surface, 6, { op: op * .8 }) : '';
  s += path(S, cD, 1.6 * SW, { dash: '7 5', op: op * .85 });
  const pos = pointAt(S, ((t / (o.period ?? 3) + (o.offset ?? 0)) % 1) * .7 + .15), ch = 14;
  s += `<path d="M${f1(pos[0] - Math.cos(pos[2] - .6) * ch)} ${f1(pos[1] - Math.sin(pos[2] - .6) * ch)}L${f1(pos[0])} ${f1(pos[1])}L${f1(pos[0] - Math.cos(pos[2] + .6) * ch)} ${f1(pos[1] - Math.sin(pos[2] + .6) * ch)}" fill="none" stroke="${cD}" stroke-width="${f1(2 * SW)}" stroke-linecap="round" stroke-linejoin="round"${opAttr(op)}/>`;
  return s;
}
/** directed beam: wavefront arcs in the screen-facing plane through the axis (a section through the beam).
 *  phase = distance travelled (world units), spacing encodes frequency (the ratio between links is true). */
export function waveArcs(c: Cam, src: V3, axis: V3, half: number, spacing: number, phase: number, d0: number, d1: number, colr: string,
  o: { op?: number; packet?: [number, number]; clipW?: (q: V3) => number; fadeIn?: number; fadeOut?: number; w?: number; width?: number; skip?: (d: number) => boolean; on?: string } = {}) {
  const a = unit(axis), p = unit(cross(a, VIEW)), out: string[] = [], op0 = o.op ?? 1;
  if (op0 <= .003) return '';
  mark('beam', colr, op0, o.on);
  const first = Math.ceil((d0 - phase) / spacing), last = Math.floor((d1 - phase) / spacing);
  for (let i = first; i <= last; i++) {
    const d = phase + i * spacing;
    if (o.skip && o.skip(d)) continue;
    if (o.packet && (d < o.packet[0] || d > o.packet[1])) continue;
    let opc = op0 * seg(d, d0, d0 + (o.fadeIn ?? spacing)) * (1 - seg(d, d1 - (o.fadeOut ?? spacing * 1.5), d1));
    if (o.packet) opc *= Math.max(.25, 1 - .13 * Math.round((o.packet[1] - d) / spacing));
    if (opc <= .01) continue;
    const pts: number[][] = []; let gop = 1;
    for (let j = 0; j <= 18; j++) {
      let q: V3;
      if (o.width) { const s = -o.width / 2 + o.width * j / 18, Rc = o.width * 2.2; q = add(src, add(mul(a, d - s * s / (2 * Rc)), mul(p, s))); }
      else { const f = -half + 2 * half * j / 18; q = add(src, add(mul(a, d * Math.cos(f)), mul(p, d * Math.sin(f)))); }
      if (o.clipW && j === 9) gop = o.clipW(q);
      pts.push(scr(c, q));
    }
    out.push(path(pts, colr, (o.w ?? 2.2) * SW, { op: opc * gop }));
  }
  return out.join('');
}
/** beam envelope: dashed edges (and an optional faint fill) from d0 to d1; w0 = width at the aperture */
export function cone(c: Cam, src: V3, axis: V3, half: number, d0: number, d1: number, role: string, op = 1, o: { fillOp?: number; edges?: boolean; w0?: number } = {}) {
  if (op <= .003) return '';
  const a = unit(axis), p = unit(cross(a, VIEW)), w0 = o.w0 ?? 0;
  const E = (d: number, s: number) => o.w0 !== undefined ? scr(c, add(src, add(mul(a, d), mul(p, s * (w0 / 2 + d * Math.tan(half)))))) : scr(c, add(src, add(mul(a, d * Math.cos(half)), mul(p, s * d * Math.sin(half)))));
  const q = [E(d0, -1), E(d1, -1), E(d1, 1), E(d0, 1)];
  let out = (o.fillOp ?? 0) > 0 ? `<path d="${pth(q, true)}" fill="${col(role, 'mid')}" fill-opacity="${((o.fillOp ?? 0) * op).toFixed(3)}"/>` : '';
  if (o.edges !== false) out += path([E(d0, -1), E(d1, -1)], col(role, 'shade'), 1.4 * SW, { dash: DASH, op }) + path([E(d0, 1), E(d1, 1)], col(role, 'shade'), 1.4 * SW, { dash: DASH, op });
  return out;
}
/** broadcast / omni signal: expanding flat rings on the ground plane around a point; t in seconds */
export function rings(c: Cam, centre: V3, t: number, o: { role?: string; op?: number; r0?: number; r1?: number; period?: number; n?: number; on?: string } = {}) {
  const op = o.op ?? 1; if (op <= .003) return '';
  mark('rings:' + (o.role || 'signal'), live(o.role || 'signal'), op, o.on, undefined, .9);
  const per = o.period ?? 1.8, n = o.n ?? 2, r0 = o.r0 ?? 1, r1 = o.r1 ?? 8;
  let s = '';
  for (let i = 0; i < n; i++) {
    const k = (((t / per) + i / n) % 1 + 1) % 1, r = r0 + (r1 - r0) * k;
    const pts = ringFrame(centre, [1, 0, 0], [0, 1, 0], r, 64).map(q => scr(c, q));
    s += path(pts, live(o.role || 'signal'), 2.2 * SW, { op: op * (.9 * (1 - k)) });
  }
  return s;
}
/** the 'hot' colour for light and heat drawn on bg, or the structure's mark colour where 'hot' would read below 3:1 at
 *  0.9 opacity (in mono-light 'hot' is a pale grey, 2.2:1 on the page; the dashes still tell rays apart by form) */
const hotOn = (bg: string) => { const h = col('structure', 'hot'); return contrast(mixHex(bg, h, .9), bg) >= 3 ? h : markOnAt('structure', bg); };
/** light rays: straight dashed rays (hot), travelling from `from` to `to` (world points), optionally bouncing */
export function rays(c: Cam, segs: V3[][], t: number, o: { op?: number; speed?: number; color?: string; w?: number; draw?: number; on?: string } = {}) {
  const op = o.op ?? 1; if (op <= .003) return '';
  const colr = o.color || hotOn(o.on || page().bg);
  mark('rays', colr, op, o.on);
  return segs.map(ptsW => {
    let S: number[][] = ptsW.map(q => scr(c, q));
    if (o.draw !== undefined && o.draw < 1) { const L = S.reduce((a, p, i) => i ? a + Math.hypot(p[0] - S[i - 1][0], p[1] - S[i - 1][1]) : 0, 0); const keep: number[][] = [S[0]]; let acc = 0; for (let i = 1; i < S.length; i++) { const l = Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1]); if (acc + l <= L * o.draw) { keep.push(S[i]); acc += l; } else { const f = (L * o.draw - acc) / (l || 1); keep.push([S[i - 1][0] + (S[i][0] - S[i - 1][0]) * f, S[i - 1][1] + (S[i][1] - S[i - 1][1]) * f]); break; } } S = keep; }
    return path(S, colr, (o.w ?? 1.4) * SW, { dash: DASH, off: -((t * (o.speed ?? 40)) % 11.7), op });
  }).join('');
}
/** heat: wavy lines rising off a hot surface (world points along the surface), staggered, 1.2 s each */
export function heat(c: Cam, base: V3[], t: number, o: { op?: number; rise?: number; amp?: number; color?: string } = {}) {
  const op = o.op ?? 1; if (op <= .003) return '';
  const colr = o.color || hotOn(page().bg);
  return base.map((q, i) => {
    const k = ((t / 1.2 + i * .37) % 1 + 1) % 1, p = scr(c, q), rise = (o.rise ?? 34) * k, amp = o.amp ?? 5;
    const pts = Array.from({ length: 13 }, (_, j) => [p[0] + Math.sin(j / 12 * Math.PI * 2 + t * 4) * amp, p[1] - rise - j * 2.6]);
    return path(pts, colr, 2.2, { op: op * Math.sin(Math.PI * k) });
  }).join('');
}
/** particles: dots along screen paths at seeded deterministic phases (molecules, droplets, charge). At most 24. */
export function particles(paths: number[][][], t: number, o: { role?: string; op?: number; r?: number; speed?: number; color?: string; seed?: number } = {}) {
  const op = o.op ?? 1; if (op <= .003) return '';
  const colr = o.color || live(o.role || 'air'), r = o.r ?? 4.5;
  let s = '', n = 0;
  paths.forEach((P, i) => {
    if (n >= 24) return; n++;
    const k = (((t * (o.speed ?? .25)) + ((i * 0.618 + (o.seed ?? 0)) % 1)) % 1 + 1) % 1, q = pointAt(P, k);
    s += `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(r)}" fill="${colr}"${opAttr(op * Math.min(1, Math.sin(Math.PI * k) * 3))}/>`;
  });
  return s;
}
/** a flat force arrow lying in the plane (e1 along the force, e2 across), growing from its point of action */
export function force(c: Cam, at: V3, e1: V3, e2: V3, len: number, colr: string, grow = 1, op = 1) {
  if (grow <= 0 || op <= .003) return '';
  const L = len * grow, sh = len * .07, hd = len * .2, hl = Math.min(L * .45, len * .22);
  const prof = [[0, -sh], [L - hl, -sh], [L - hl, -hd], [L, 0], [L - hl, hd], [L - hl, sh], [0, sh]];
  const S = prof.map(([x, y]) => scr(c, add(at, add(mul(e1, x), mul(e2, y)))));
  return `<path d="${pth(S, true)}" fill="${colr}"${opAttr(op)}/>`;
}
/** a focus pulse (rays converging, a receiver lighting): ring r 4 -> 12 px, fading */
export const pulse = (p: number[], k: number, colr: string) => k <= 0 || k >= 1 ? '' : `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(4 + 12 * k)}" fill="none" stroke="${colr}" stroke-width="2.6"${opAttr(1 - k)}/>`;
/** arc drawn in screen space around a screen centre (time counters, sweeps) */
export const screenArc = (cx: number, cy: number, r: number, a0: number, a1: number, colr: string, w: number, op = 1) => path(arcPts(cx, cy, r, a0, a1, 48), colr, w, { op });
/** declare the screen box of world points as moving this frame (captions must not cover it; qa.mjs checks) */
export function moving(kind: string, c: Cam, pts: V3[], o: { action?: boolean } = {}) {
  const S = pts.map(q => scr(c, q));
  regMoving(kind, Math.min(...S.map(p => p[0])), Math.min(...S.map(p => p[1])), Math.max(...S.map(p => p[0])), Math.max(...S.map(p => p[1])), !!o.action);
}
/** declare the beat's ACTION this frame (the subject itself moving: a vehicle driving, hopping, rolling): a moving
 *  region for the caption check, and QA wants no new label, plate or note to appear while it runs, nor within 1 s
 *  before it starts (show the plates first, then let the action play: one new thing at a time) */
export const action = (kind: string, c: Cam, pts: V3[]) => moving(kind, c, pts, { action: true });
/** keep a screen box clear of every text (a force arrow's head, the point a label must not hide): screen points, a pad */
export function keepClear(kind: string, pts: number[][], op = 1, pad = 2) {
  if (!pts.length) return;
  regKeep(kind, Math.min(...pts.map(p => p[0])) - pad, Math.min(...pts.map(p => p[1])) - pad, Math.max(...pts.map(p => p[0])) + pad, Math.max(...pts.map(p => p[1])) + pad, op);
}
