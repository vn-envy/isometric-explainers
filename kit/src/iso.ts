/* Isometric geometry. The generator (vendor/isogen.js, loaded unmodified before this bundle) gives the projection
 * P(u,v,w) = ((u-v)cos30, (u+v)/2 - w), the shape constructors and emit(). This file binds those globals and adds the
 * primitives P1-P9 and N1-N4 (oriented boxes, cylinders on any axis, frustums, ghosts, lofted blades). Every point is authored in world (u, v, w);
 * nothing is ever rotated in screen space. Depth for painter's order is u + v + w (the eye looks along -(1,1,1)).
 * Two kinds of input: box, cyl, prism, onU/onV/onW, plateU/plateW and the primitives below (cylAxis, extrude, lathe,
 * boxQ, frustum, plate3, tube, loft, stage) take world numbers; the raw isogen shapes poly, line, dot, circ and ring
 * take points ALREADY PROJECTED with P or proj (the isometric plane, still in world units, not pixels):
 * poly(pts.map(proj), ...). em() (svg.ts) maps both to screen pixels at a camera. */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type V3 = [number, number, number];
export type V2 = [number, number];
export type Shape = any;
export type Tones = { top?: string; left?: string; right?: string };

const g: any = globalThis as any;
if (typeof g.P !== 'function') throw new Error('isogen.js must load before the explainer bundle');
/** the isometric projection of world (u, v, w): [(u - v) cos 30, (u + v) / 2 - w] (+u goes right and down on screen, +v left and down, +w up) */
export const P: (u: number, v: number, w?: number) => V2 = g.P;
/** a filled polygon through points already projected with P / proj (pts.map(K.proj)), not world points; fill and stroke are token names (default 'face' and 'stroke', stroke null for none), w the width before SW (default 1.7) */
export const poly: (pts: number[][], fill?: string, stroke?: string | null, w?: number, o?: any) => Shape = g.poly;
/** a polyline through points already projected with P / proj, not world points; stroke is a token name (default 'detail'), w the width before SW (default 2.2) */
export const line: (pts: number[][], stroke?: string, w?: number, o?: any) => Shape = g.line;
/** a filled circle at a projected point p, radius r in world units (scaled by the camera's k) */
export const dot: (p: number[], r: number, fill?: string, o?: any) => Shape = g.dot;
/** a circle at a projected point p, radius r in world units (fill default 'none', stroke default 'detail') */
export const circ: (p: number[], r: number, fill?: string, stroke?: string, w?: number, o?: any) => Shape = g.circ;
/** a flat horizontal ring (w = const) of radius r in world units around a projected centre p, drawn as an ellipse */
export const ring: (p: number[], r: number, stroke?: string, w?: number, o?: any) => Shape = g.ring;
export const G: (cls: string, ch: Shape[], o?: any) => Shape = g.G;
/** an upright cylinder (axis along +w) in world numbers: base centre (u, v, w0), radius r, height h; side tone 'mid', top 'face' (o.side, o.face override) */
export const cyl: (u: number, v: number, w0: number, r: number, h: number, o?: any) => Shape = g.cyl;
/** an axis-aligned box in world numbers: low corner (u0, v0, w0), positive size du x dv x dw; returns its three visible faces, the +v side ('mid', o.left), the +u side ('shade', o.right) and the top ('face', o.top); o.stroke, o.w */
export const box: (u0: number, v0: number, w0: number, du: number, dv: number, dw: number, o?: any) => Shape[] = g.box;
export const boxT: (u0: number, v0: number, w0: number, du: number, dv: number, dw: number, tf: any, o?: any) => Shape[] = g.boxT;
export const clipBox: (...a: any[]) => Shape[] = g.clipBox;
export const onU: (pr: number[][], u: number, fill?: string, stroke?: string | null, w?: number) => Shape = g.onU;
export const onV: (pr: number[][], v: number, fill?: string, stroke?: string | null, w?: number) => Shape = g.onV;
export const onW: (pr: number[][], w0: number, fill?: string, stroke?: string | null, w?: number) => Shape = g.onW;
export const plateU: (pr: number[][], u: number, d: number, fill: string) => Shape[] = g.plateU;
export const plateW: (pr: number[][], w0: number, t: number, fill: string) => Shape[] = g.plateW;
export const prism: (profile: number[][], w0: number, h: number, o?: any) => Shape[] = g.prism;
export const circleP: (r: number, n?: number, cx?: number, cy?: number) => V2[] = g.circleP;
export const rectP: (w: number, h: number, cx?: number, cy?: number) => V2[] = g.rectP;
export const hexP: (r: number) => V2[] = g.hexP;
export const gearP: (r: number, teeth: number, depth: number) => V2[] = g.gearP;
export const arrowP: (len: number, shaft: number, head: number, headLen: number) => V2[] = g.arrowP;
export const rot2: (pr: number[][], deg: number, cx?: number, cy?: number) => V2[] = g.rot2;
export const shift2: (pr: number[][], dx: number, dy: number) => V2[] = g.shift2;
export const thickPath: (pts: number[][], t: number) => V2[] = g.thickPath;
export const walk: (sh: Shape[], fn: (s: any) => void) => void = g.walk;
export const isoEmit: (shapes: Shape[], p: Record<string, string>, animated: boolean, S: number) => string = g.emit;

/* ---------- vectors ---------- */
export const VIEW: V3 = [1, 1, 1];          // (1,1,1) projects to a point: it is the eye direction
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len3 = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V3): V3 => { const m = len3(a) || 1; return [a[0] / m, a[1] / m, a[2] / m]; };
export const lerp3 = (a: V3, b: V3, s: number): V3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
/** P for a world point [u, v, w]: the projected point poly, line, dot, circ and ring take (for a screen pixel use scr) */
export const proj = (q: V3): V2 => P(q[0], q[1], q[2]);
export const mean = (ps: V3[]): V3 => mul(ps.reduce(add, [0, 0, 0] as V3), 1 / ps.length);
/** painter's depth u + v + w: a larger value is nearer the eye, so draw the smallest first */
export const depth = (q: V3) => q[0] + q[1] + q[2];
/** rotate v about unit axis a by ang (rad), Rodrigues */
export function rotAxis(v: V3, a: V3, ang: number): V3 {
  const c = Math.cos(ang), s = Math.sin(ang), k = dot3(a, v);
  return add(add(mul(v, c), mul(cross(a, v), s)), mul(a, k * (1 - c)));
}
export const U: V3 = [1, 0, 0], Vv: V3 = [0, 1, 0], Wz: V3 = [0, 0, 1];

/* ---------- P1 tone quantiser: +w face, +v mid, +u shade ---------- */
/** the tone token of a visible face from its outward normal n: mostly +w is 'face' (t.top), mostly +v 'mid' (t.left), mostly +u 'shade' (t.right) */
export function tone(n: V3, t: Tones = {}) {
  const [u, v, w] = n;
  if (w >= u - 1e-6 && w >= v - 1e-6) return t.top || 'face';
  return v >= u - 1e-6 ? (t.left || 'mid') : (t.right || 'shade');
}
export const ONE = (c: string): Tones => ({ top: c, left: c, right: c });
export function hull(pts: V2[]): V2[] {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: V2[] = [], up: V2[] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
export function basis(axis: V3): [V3, V3] {
  const a = unit(axis), ref: V3 = Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = unit(cross(a, ref)), e2 = unit(cross(a, e1));
  return [e1, e2];
}
/* curves are sampled by screen length (about 9 px a segment at the current camera scale), never fewer than 36 */
let LODK = 1;
/** set the curve detail to the camera zoom: ringPts and visibleArc (and cylAxis, frustum, ellipseW, built on them) then sample about 9 px a segment; call setLOD(c.k) in draw() before building curved shapes at camera c */
export const setLOD = (k: number) => { LODK = k; };
export const nFor = (r: number) => Math.max(36, Math.min(220, Math.ceil(2 * Math.PI * Math.abs(r) * LODK / 9)));
export const ringPts = (c: V3, axis: V3, r: number, n?: number): V3[] => {
  n = n || nFor(r); const [e1, e2] = basis(axis);
  return Array.from({ length: n }, (_, i) => { const t = i / n! * Math.PI * 2; return add(c, add(mul(e1, r * Math.cos(t)), mul(e2, r * Math.sin(t)))); });
};
/** ring with an explicit in-plane frame (so marks on it turn with a part); a0..a1 radians */
export const ringFrame = (c: V3, e1: V3, e2: V3, r: number, n = 36, a0 = 0, a1 = Math.PI * 2): V3[] =>
  Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return add(c, add(mul(e1, r * Math.cos(t)), mul(e2, r * Math.sin(t)))); });

/** P2 cylinder along any axis: side = hull of both end rings, the cap facing the eye on top */
export function cylAxis(p0: V3, p1: V3, r: number, t: Tones = {}, o: { side?: string; cap?: string; stroke?: string; w?: number } = {}): Shape[] {
  const ax = sub(p1, p0), a = unit(ax);
  const front = dot3(a, VIEW) >= 0 ? p1 : p0, nCap = dot3(a, VIEW) >= 0 ? a : mul(a, -1);
  const r0 = ringPts(p0, ax, r), r1 = ringPts(p1, ax, r);
  const sideN = unit(sub(VIEW, mul(a, dot3(VIEW, a))));
  return [poly(hull(r0.concat(r1).map(proj)), o.side || tone(sideN, t), o.stroke, o.w),
    poly(ringPts(front, ax, r).map(proj), o.cap || tone(nCap, t), o.stroke, o.w)];
}
/** P3 extrusion of a 2-D profile along any direction; visible walls whose normals turn < 40 deg merge into one band */
export function extrude(profile: V2[], origin: V3, e1: V3, e2: V3, dep: V3, t: Tones = {}, o: { cap?: string; band?: string; stroke?: string; w?: number } = {}): Shape[] {
  const Wp = (p: V2) => add(origin, add(mul(e1, p[0]), mul(e2, p[1])));
  const B = profile.map(Wp), F = B.map(q => add(q, dep)), n = B.length, ctr = mean(B);
  const walls = B.map((b, i) => {
    const j = (i + 1) % n; let nn = unit(cross(sub(B[j], b), dep));
    if (dot3(nn, sub(mean([b, B[j]]), ctr)) < 0) nn = mul(nn, -1);
    return { i, j, n: nn, vis: dot3(nn, VIEW) > 1e-4 };
  });
  let start = walls.findIndex(w => !w.vis); if (start < 0) start = 0;
  const runs: typeof walls[] = []; let cur: typeof walls = [];
  for (let k = 1; k <= n; k++) {
    const w = walls[(start + k) % n], prev = cur[cur.length - 1];
    const sharp = prev && dot3(prev.n, w.n) < Math.cos(40 * Math.PI / 180);
    if (!w.vis || sharp) { if (cur.length) runs.push(cur); cur = w.vis ? [w] : []; } else cur.push(w);
  }
  if (cur.length) runs.push(cur);
  const bands = runs.map(r => {
    const back = [B[r[0].i], ...r.map(w => B[w.j])], fr = [F[r[0].i], ...r.map(w => F[w.j])];
    const nm = unit(r.reduce((s, w) => add(s, w.n), [0, 0, 0] as V3));
    return { pts: back.concat(fr.reverse()), fill: o.band || tone(nm, t), depth: dot3(mean(back.concat(fr)), VIEW) };
  }).sort((a, b) => a.depth - b.depth);
  const dn = unit(dep), capFront = dot3(dn, VIEW) >= 0;
  const cap = (capFront ? F : B).map(proj);
  return [...bands.map(b => poly(b.pts.map(proj), b.fill, o.stroke, o.w)), poly(cap, o.cap || tone(capFront ? dn : mul(dn, -1), t), o.stroke, o.w)];
}
/** P4 lathe about a vertical axis from a [radius, height] profile (pinches on tall thin bodies: use frustum) */
export function lathe(u: number, v: number, w0: number, prof: V2[], fill = 'mid', o: { cap?: string } = {}): Shape[] {
  const S: V2[] = [];
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < 12; k++) { const s = k / 12; S.push([prof[i][0] + (prof[i + 1][0] - prof[i][0]) * s, prof[i][1] + (prof[i + 1][1] - prof[i][1]) * s]); }
  S.push(prof[prof.length - 1]);
  const el = S.map(([r, h]) => { const c = P(u, v, w0 + h); return { cx: c[0], cy: c[1], rx: 1.2247 * r, ry: 0.7071 * r }; });
  const y0 = Math.min(...el.map(e => e.cy - e.ry)), y1 = Math.max(...el.map(e => e.cy + e.ry)), N = 90;
  const right: V2[] = [], left: V2[] = [];
  for (let i = 0; i <= N; i++) {
    const y = y0 + (y1 - y0) * i / N; let hw = 0;
    for (const e of el) { const d = (y - e.cy) / (e.ry || 1e-6); if (Math.abs(d) <= 1) hw = Math.max(hw, e.rx * Math.sqrt(1 - d * d)); }
    right.push([el[0].cx + hw, y]); left.unshift([el[0].cx - hw, y]);
  }
  const out = [poly(right.concat(left), fill)];
  const top = prof[prof.length - 1];
  if (o.cap && top[0] > 0.5) out.push(poly(ringPts([u, v, w0 + top[1]], [0, 0, 1], top[0]).map(proj), o.cap));
  return out;
}
/** P5 outlined union ("blob"): only the outer silhouette keeps an outline (clouds, foliage) */
export function union(parts: { c?: V3; r?: number; pts?: V2[] }[], fill: string): Shape[] {
  const a: Shape[] = [], b: Shape[] = [];
  for (const p of parts) {
    if (p.c) { a.push(circ(proj(p.c), 1.2247 * p.r!, fill, 'stroke', 3.4)); b.push(dot(proj(p.c), 1.2247 * p.r!, fill)); }
    else { a.push(poly(p.pts!, fill, 'stroke', 3.4)); b.push(poly(p.pts!, fill, null)); }
  }
  return [G('u', a.concat(b))];
}
export const sphere = (c: V3, r: number, fill = 'mid') => circ(proj(c), 1.2247 * r, fill, 'stroke', 1.7);
/** P8 convex smooth solid: any convex body projects to the hull of its sampled surface points */
export function ellipsoidPts(c: V3, a: V3, b: V3, h: V3, clip?: (q: V3) => boolean, n = 24): V3[] {
  const pts: V3[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j < n; j++) {
    const th = Math.PI * i / n, ph = 2 * Math.PI * j / n;
    const q = add(c, add(add(mul(a, Math.sin(th) * Math.cos(ph)), mul(b, Math.sin(th) * Math.sin(ph))), mul(h, Math.cos(th))));
    if (!clip || clip(q)) pts.push(q);
  }
  return pts;
}
export const convex = (pts3: V3[], fill: string, stroke?: string, w?: number) => poly(hull(pts3.map(proj)), fill, stroke, w);
/** flat cut of an ellipsoid at w = wc (its section ellipse), for half-solids */
export function sectionW(c: V3, a: V3, b: V3, h: V3, wc: number, n = 48): V3[] {
  const k = (wc - c[2]) / (h[2] || 1e-6), s = Math.sqrt(Math.max(0, 1 - k * k));
  return Array.from({ length: n }, (_, j) => { const ph = 2 * Math.PI * j / n; return add(add(c, mul(h, k)), add(mul(a, s * Math.cos(ph)), mul(b, s * Math.sin(ph)))); });
}
/** a sphere clipped to w >= wmin: flat-bottomed puffs (clouds, foliage, mounds), for union() */
export const puff = (c: V3, r: number, wmin: number) => ({ pts: hull(ellipsoidPts(c, [r, 0, 0], [0, r, 0], [0, 0, r], q => q[2] >= wmin, 20)
  .concat(sectionW(c, [r, 0, 0], [0, r, 0], [0, 0, r], Math.max(wmin, c[2] - r + 0.01))).map(proj)) });
/** P9 visible half of a ring around an axis (bands, seams, the front arcs of the wrap rule) */
export function visibleArc(c: V3, axis: V3, r: number, n?: number): V2[] {
  n = n || Math.max(48, nFor(r));
  const [e1, e2] = basis(axis), out: V2[] = [];
  const ts = Array.from({ length: n + 1 }, (_, i) => i / n! * Math.PI * 2);
  const vis = (t: number) => dot3(add(mul(e1, Math.cos(t)), mul(e2, Math.sin(t))), VIEW) > 0.05;
  let s0 = ts.findIndex(t => !vis(t)); if (s0 < 0) s0 = 0;
  for (let k = 0; k <= n; k++) { const t = ts[(s0 + k) % n]; if (vis(t)) out.push(proj(add(c, add(mul(e1, r * Math.cos(t)), mul(e2, r * Math.sin(t)))))); }
  return out;
}
export const ellipseW = (c: V3, r: number) => ringPts(c, [0, 0, 1], r).map(proj);
/** P6 outlined tube along a 3-D polyline; the width is fixed on screen */
export function tube(pts: V3[], width: number, fill = 'mid', outline = 1.4): Shape[] {
  const s = pts.map(proj); return [line(s, 'stroke', width + 2 * outline), line(s, fill, width)];
}
/** P7 thin plate in any plane: back copy offset along the hidden side in `back`, front in `fill` */
export function plate3(profile: V2[], origin: V3, e1: V3, e2: V3, t: number, fill: string, back = 'shade'): Shape[] {
  let n = unit(cross(e1, e2)); if (dot3(n, VIEW) < 0) n = mul(n, -1);
  const Wp = (p: V2, off: number) => add(add(origin, mul(n, off)), add(mul(e1, p[0]), mul(e2, p[1])));
  return [poly(profile.map(p => proj(Wp(p, -t))), back), poly(profile.map(p => proj(Wp(p, 0))), fill)];
}
/** flat mark on any plane (generalised onU/onV/onW) */
export function onPlane(profile: V2[], origin: V3, e1: V3, e2: V3, fill: string, stroke: string | null = null, w?: number) {
  return poly(profile.map(p => proj(add(origin, add(mul(e1, p[0]), mul(e2, p[1]))))), fill, stroke, w);
}
export function lineOn(pts: V2[], origin: V3, e1: V3, e2: V3, stroke: string, w: number) {
  return line(pts.map(p => proj(add(origin, add(mul(e1, p[0]), mul(e2, p[1]))))), stroke, w);
}
/* 2-D profiles */
export const leafP = (L: number, Wd: number, n = 16): V2[] => {
  const a: V2[] = [], b: V2[] = [];
  for (let i = 0; i <= n; i++) { const s = i / n, hw = Wd * Math.pow(Math.sin(Math.PI * s), 0.85) * (1 - 0.3 * s); a.push([L * s, hw]); b.unshift([L * s, -hw]); }
  return a.concat(b.slice(1, -1));
};
export const stadiumP = (L: number, R: number, n = 14): V2[] => {
  const p: V2[] = [];
  for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + Math.PI * i / n; p.push([L / 2 + R * Math.cos(t), R * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + Math.PI * i / n; p.push([-L / 2 + R * Math.cos(t), R * Math.sin(t)]); }
  return p;
};
export const archP = (Wd: number, H: number, R: number, n = 12): V2[] => {
  const p: V2[] = [[-Wd / 2, 0], [Wd / 2, 0]];
  for (let i = 0; i <= n; i++) { const t = Math.PI / 2 * i / n; p.push([Wd / 2 - R + R * Math.cos(t), H - R + R * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = Math.PI / 2 + Math.PI / 2 * i / n; p.push([-Wd / 2 + R + R * Math.cos(t), H - R + R * Math.sin(t)]); }
  return p;
};

/* ---------- explainer primitives ---------- */
/** N1 oriented box: origin + edge vectors a, b, c. Only faces turned to the eye, toned by P1; ov overrides by key (+a,-a,+b,-b,+c,-c) */
export function boxQ(o: V3, a: V3, b: V3, c: V3, ov: Record<string, string> = {}, sty: { stroke?: string; w?: number } = {}): Shape[] {
  const q = (x: number, y: number, z: number) => add(o, add(add(mul(a, x), mul(b, y)), mul(c, z)));
  const faces: [string, V3[], V3][] = [
    ['+a', [q(1, 0, 0), q(1, 1, 0), q(1, 1, 1), q(1, 0, 1)], a], ['-a', [q(0, 0, 0), q(0, 1, 0), q(0, 1, 1), q(0, 0, 1)], mul(a, -1)],
    ['+b', [q(0, 1, 0), q(1, 1, 0), q(1, 1, 1), q(0, 1, 1)], b], ['-b', [q(0, 0, 0), q(1, 0, 0), q(1, 0, 1), q(0, 0, 1)], mul(b, -1)],
    ['+c', [q(0, 0, 1), q(1, 0, 1), q(1, 1, 1), q(0, 1, 1)], c], ['-c', [q(0, 0, 0), q(1, 0, 0), q(1, 1, 0), q(0, 1, 0)], mul(c, -1)]];
  return faces.filter(f => dot3(unit(f[2]), VIEW) > 1e-3).map(f => poly(f[1].map(proj), ov[f[0]] || tone(unit(f[2])), sty.stroke, sty.w));
}
/** N2 frustum / stepped tower: convex hull of horizontal rings [[h, r], ...] plus the top cap */
export function frustum(c: V3, rings: V2[], fill = 'mid', cap = 'face'): Shape[] {
  const pts: V3[] = []; rings.forEach(([h, r]) => pts.push(...ringPts([c[0], c[1], c[2] + h], [0, 0, 1], r)));
  const top = rings[rings.length - 1];
  return [convex(pts, fill), poly(ringPts([c[0], c[1], c[2] + top[0]], [0, 0, 1], top[1]).map(proj), cap)];
}
/** N3 ghost state: fill none, shade stroke, dashed. A shell kept as memory, or an occluder to see through. */
export function ghost(shapes: Shape[], stroke = 'shade'): Shape[] {
  walk(shapes, (o: any) => {
    if (o.t === 'poly') { o.fill = 'none'; o.stroke = stroke; o.dashed = true; o.w = 1.4; }
    else if (o.t === 'line') { o.stroke = stroke; o.dashed = true; o.w = 1.4; }
    else if (o.t === 'circ') { o.fill = 'none'; o.stroke = stroke; }
    else if (o.t === 'cyl') { o.side = 'none'; o.face = 'none'; }
  });
  return shapes;
}
/** glass state: fill none, solid shade outline (something genuinely transparent) */
export function glass(shapes: Shape[]): Shape[] { walk(shapes, (o: any) => { if (o.t === 'poly') { o.fill = 'none'; o.stroke = 'shade'; } }); return shapes; }
/** N4 lofted, twisted thin plate (blades, vanes, wings). stations: {c axis point, le unit dir to the leading edge, chord, off LE ahead of axis} */
export function loft(st: { c: V3; le: V3; chord: number; off: number }[], thick: number, o: { fill?: string; back?: string } = {}): Shape[] {
  const LE = st.map(s => add(s.c, mul(s.le, s.off))), TE = st.map(s => add(s.c, mul(s.le, s.off - s.chord)));
  const N = st.length, strips: { i: number; n: V3; sgn: number; tone: string }[] = [];
  for (let i = 0; i < N - 1; i++) {
    const span = sub(add(LE[i + 1], TE[i + 1]), add(LE[i], TE[i])), ch = sub(add(TE[i], TE[i + 1]), add(LE[i], LE[i + 1]));
    let n = unit(cross(span, ch)); const sgn = dot3(n, VIEW) >= 0 ? 1 : -1; n = mul(n, sgn);
    strips.push({ i, n, sgn, tone: o.fill || tone(n) });
  }
  const bands: { a: number; j: number; sgn: number; tone: string; ns: V3[] }[] = []; let cur: any = null;
  strips.forEach(s => { if (cur && cur.sgn === s.sgn && cur.tone === s.tone) { cur.j = s.i + 1; cur.ns.push(s.n); } else { cur = { a: s.i, j: s.i + 1, sgn: s.sgn, tone: s.tone, ns: [s.n] }; bands.push(cur); } });
  const out: { d: number; back: Shape; front: Shape }[] = [];
  bands.forEach(b => {
    const nv = unit(b.ns.reduce(add, [0, 0, 0] as V3)), ptsF: V3[] = [];
    for (let i = b.a; i <= b.j; i++) ptsF.push(LE[i]);
    for (let i = b.j; i >= b.a; i--) ptsF.push(TE[i]);
    const ptsB = ptsF.map(q => add(q, mul(nv, -thick)));
    out.push({ d: dot3(mean(ptsF), VIEW), back: poly(ptsB.map(proj), o.back || 'shade'), front: poly(ptsF.map(proj), b.tone) });
  });
  out.sort((x, y) => x.d - y.d);
  return out.flatMap(x => [x.back, x.front]);
}
/** the stage tile: a terrain slab S x S x T whose two visible sides are section faces, with up to 3 strata lines */
export function stage(u0: number, v0: number, u1: number, v1: number, T: number, strata: number[] = [.35, .7]): Shape[] {
  const s = box(u0, v0, -T, u1 - u0, v1 - v0, T, { top: 'mid' });
  strata.slice(0, 3).forEach(f => s.push(line([P(u1, v0, -T * f), P(u1, v1, -T * f), P(u0, v1, -T * f)], 'stroke', 1.1)));
  return s;
}
/** a cumulative-length point along a world polyline (s in 0..1) */
export function along(pts: V3[], s: number): V3 {
  const segs = pts.slice(1).map((p, i) => len3(sub(p, pts[i]))), tot = segs.reduce((a, b) => a + b, 0);
  let d = Math.max(0, Math.min(1, s)) * tot;
  for (let i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) return lerp3(pts[i], pts[i + 1], segs[i] ? Math.max(0, Math.min(1, d / segs[i])) : 0); d -= segs[i]; }
  return pts[pts.length - 1];
}
