/* The hero machine, in metres (1 u = 1 m). One machine everywhere: the IEA Wind Task 37 3.4 MW land-based reference turbine
 * (IEA-3.4-130-RWT). Geometry comes from its windIO yaml: tower outer diameter 5.99 -> 3.0 m over 108 m, hub 2 m above
 * the tower top (hub height 110 m), overhang 5 m, hub diameter 4 m, 63 m blades with the yaml chord / twist /
 * pitch-axis offset, low-speed shaft 0.577 m, high-speed shaft 0.288 m x 1.5 m, generator 0.61 m air-gap radius and
 * 3 pole pairs, gearbox 1:97 (2 planetary stages + 1 parallel stage), uptower transformer (report 4.4.1).
 * Simplifications: blade cone (3 deg), shaft uptilt (5 deg) and prebend are not drawn. The nacelle shell, gearbox stage
 * and transformer sizes are not published: they are drawn plausibly and never labelled with a size.
 * Staging (grammar 2.4): rotor faces +v, wind travels -v (screen up-right), nacelle cut on +u. */
import * as K from '../../kit/src';
import type { V3 } from '../../kit/src';
const { add, sub, mul, dot3, proj, ringPts, cylAxis, convex, ellipsoidPts, boxQ, frustum, ghost, loft, VIEW, box, poly, line, P } = K;
const D2R = Math.PI / 180;

/* ---------- reference data (windIO yaml) ---------- */
export const RWT = { hubH: 110, towerTop: 108, overhang: 5, hubR: 2, R: 65, blade: 63, lssR: 0.577 / 2, hssR: 0.288 / 2, hssL: 1.5, poles: 6, ratio: 97, rpm: 11.75 };
export const TOWER: [number, number][] = [[0, 5.99], [10.8, 5.93], [64.82, 5.85], [75.63, 5.12], [86.43, 4.36], [97.23, 3.61], [108, 3.0]].map(([h, d]) => [h, d / 2]);
// span fraction, chord (m), twist (deg), LE offset ahead of the pitch axis (m)  (subsampled from outer_shape)
export const BL = [[0, 2.6, 20.0, 1.3], [.05, 2.777, 19.19, 1.255], [.1, 3.4, 17.93, 1.21], [.1452, 3.847, 15.46, 1.169], [.1903, 4.136, 12.30, 1.128], [.2581, 4.298, 8.81, 1.066],
  [.3258, 4.176, 5.70, 1.006], [.3935, 3.840, 3.37, .944], [.4839, 3.213, 1.73, .862], [.5742, 2.644, .86, .780], [.6645, 2.230, .09, .699], [.7548, 1.971, -.43, .623],
  [.8350, 1.862, -1.05, .554], [.9050, 1.618, -1.80, .446], [.9550, 1.090, -2.99, .292], [.985, .549, -4.03, .144], [1.0, .2, -4.64, .05]];
export const interpBL = (s: number) => { for (let i = 1; i < BL.length; i++) if (s <= BL[i][0]) { const a = BL[i - 1], b = BL[i], f = (s - a[0]) / (b[0] - a[0]); return a.map((x, j) => x + (b[j] - x) * f); } return BL[BL.length - 1]; };

/* ---------- rotor frame (yaw fixed at 0: the rotor faces +v) ---------- */
export const F = { n: [0, 1, 0] as V3, E: [1, 0, 0] as V3, W: [0, 0, 1] as V3 };
export const hubC = (base: V3): V3 => add(base, [0, RWT.overhang, RWT.hubH]);
/** blade at azimuth theta: span direction d (clockwise seen from upwind), motion m */
export function bladeDirs(theta: number) { return { d: add(mul(F.W, Math.cos(theta)), mul(F.E, Math.sin(theta))), m: add(mul(F.W, -Math.sin(theta)), mul(F.E, Math.cos(theta))), n: F.n }; }
export const bladePoint = (base: V3, theta: number, s: number) => add(hubC(base), mul(bladeDirs(theta).d, RWT.hubR + RWT.blade * s));
const FR_ = [0, .05, .1, .1452, .1903, .2581, .3258, .3935, .4839, .5742, .6645, .7548, .835, .905, .955, .985, 1];
/** one blade as a lofted, twisted plate; beta = collective pitch (deg): le = m cos(twist + beta) + n sin(twist + beta) */
export function blade(base: V3, theta: number, beta: number, k: number, sMax = 1) {
  const H = hubC(base), { d, m, n } = bladeDirs(theta);
  const fr = FR_.filter(s => s <= sMax + 1e-6); if (fr[fr.length - 1] < sMax) fr.push(sMax);
  const st = fr.map(s => {
    const [, chord, tw, off] = interpBL(s), th = (tw + beta) * D2R;
    const le = add(mul(m, Math.cos(th)), mul(n, Math.sin(th)));
    return { c: add(H, mul(d, RWT.hubR + RWT.blade * s)), le, chord, off };
  });
  return loft(st, Math.max(.06, 2.2 / k));
}
export function rotor(base: V3, theta: number, beta: number, k: number, o: { sMax?: number } = {}) {
  const H = hubC(base);
  const blades = [0, 1, 2].map(i => { const th = theta + i * 2 * Math.PI / 3, tip = bladePoint(base, th, o.sMax || 1); return { i, th, d: K.depth(tip), shapes: blade(base, th, beta, k, o.sMax || 1) }; });
  const roots = [0, 1, 2].map(i => { const th = theta + i * 2 * Math.PI / 3, { d } = bladeDirs(th); return { i, th, shapes: cylAxis(add(H, mul(d, 1.2)), add(H, mul(d, 3.2)), 1.3) }; });
  const hub = cylAxis(add(H, mul(F.n, -1.6)), add(H, mul(F.n, 1.1)), RWT.hubR);
  const nc = add(H, mul(F.n, 1.1));
  const nose = convex(ellipsoidPts(nc, mul(F.E, RWT.hubR), mul(F.W, RWT.hubR), mul(F.n, 2.3), q => dot3(sub(q, nc), F.n) >= 0, k > 20 ? 40 : 20).concat(ringPts(nc, F.n, RWT.hubR)), 'face');
  return { blades: blades.sort((a, b) => a.d - b.d), roots, hub, nose, H };
}
/** nacelle shell (closed, L1) */
export const NAC = { x0: -2.1, x1: 2.1, y0: -9.6, y1: 3.0, z0: 107.9, z1: 112.3 };
export const nacelle = (base: V3) => box(base[0] + NAC.x0, base[1] + NAC.y0, NAC.z0, NAC.x1 - NAC.x0, NAC.y1 - NAC.y0, NAC.z1 - NAC.z0, { top: 'face' });
export const towerR = (h: number) => { for (let i = 1; i < TOWER.length; i++) if (h <= TOWER[i][0]) { const a = TOWER[i - 1], b = TOWER[i]; return a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]); } return TOWER[TOWER.length - 1][1]; };
export type Layer = { shapes: any[]; state?: string; role?: string; part?: string; i?: number; key?: string; ghostTower?: boolean };
/** the whole external turbine at L1, painter-ordered. st: {theta, beta, k, towerGhost:[w0,w1]|null, lit:{blade, blades, roots}} */
export function turbine(base: V3, st: { theta: number; beta: number; k: number; towerGhost?: [number, number]; lit?: any }): Layer[] {
  const L: Layer[] = [], lit = st.lit || {};
  if (st.towerGhost) {
    const [g0, g1] = st.towerGhost;
    const piece = (h0: number, h1: number) => ([[h0, towerR(h0)], ...TOWER.filter(([h]) => h > h0 && h < h1), [h1, towerR(h1)]] as [number, number][]).map(([h, r]) => [h - h0, r] as [number, number]);
    L.push({ shapes: frustum(base, piece(0, g0), 'mid', 'face') });
    L.push({ shapes: ghost(frustum([base[0], base[1], g0], piece(g0, g1), 'mid', 'face')), ghostTower: true });
    L.push({ shapes: frustum([base[0], base[1], g1], piece(g1, RWT.towerTop), 'mid', 'face') });
  } else L.push({ shapes: frustum(base, TOWER, 'mid', 'face') });
  L.push({ shapes: nacelle(base) });
  const r = rotor(base, st.theta, st.beta || 0, st.k);
  L.push({ shapes: cylAxis(add(base, [0, NAC.y1 - .1, RWT.hubH]), add(r.H, mul(F.n, -1.5)), 1.0) });
  r.blades.forEach(b => L.push({ part: 'blade', i: b.i, state: lit.blades || lit.blade === b.i ? 'lit' : 'normal', shapes: b.shapes }));
  if (st.k >= 5.5 || lit.roots) r.roots.forEach(rt => L.push({ state: lit.roots ? 'lit' : 'normal', shapes: rt.shapes }));
  L.push({ shapes: [...r.hub, r.nose] });
  return L;
}

/* ---------- the stage tile (110 m, sized to the hero) ---------- */
export const TILE = { u0: -55, u1: 55, v0: -55, v1: 55, T: 11 };
export const slab = () => K.stage(TILE.u0, TILE.v0, TILE.u1, TILE.v1, TILE.T, [.3, .65]);
/** buried 34.5 kV cable: from the tower base along +u to the tile's +u section face */
export const CABLE_W = -1.6;
export const buried = (): V3[] => [[1.2, -.8, CABLE_W], [TILE.u1, -.8, CABLE_W]];
/** the cable inside the tower: from the yaw centre down to the base, then into the ground */
export const towerCable = (): V3[] => [[.4, -.4, 107.6], [.4, -.4, 100], [.9, .1, 97.5], [.4, .5, 95], [.4, .5, 4], [.9, -.3, 1.4], [1.2, -.8, .4], [1.2, -.8, CABLE_W]];

/* ---------- L2: the nacelle cut open (lid + the +u wall removed); same coordinates ---------- */
export const DT = {
  shaft: [3.6, -1.6], s1: [-1.6, -2.5, 1.12], s2: [-2.5, -3.3, .9], par: [-3.3, -4.15], hss: [-4.15, -6.25], gen: [-6.25, -8.05, .86], zc: 110, zh: 109.35,
  tr: { u: -.85, v: -9.35, du: 1.7, dv: 1.1, h: 1.95 },
};
export const genTerm: V3 = [.25, -6.75, DT.zh + DT.gen[2] + .02];
export const lvTerm: V3 = [0, -8.5, 108.12 + DT.tr.h + .38];
export const hvTerm: V3 = [DT.tr.u + DT.tr.du + .22, -8.9, 108.55];
export const lvCable = (): V3[] => [[genTerm[0], genTerm[1], genTerm[2] + .32], [genTerm[0], genTerm[1], genTerm[2] + .62], [genTerm[0], lvTerm[1] + .25, genTerm[2] + .62], [lvTerm[0] + .1, lvTerm[1], lvTerm[2] + .2], [lvTerm[0], lvTerm[1], lvTerm[2]]];
export const hvCable = (): V3[] => [hvTerm, [1.35, -8.9, 108.55], [1.35, -8.9, 108.3], [1.35, -.8, 108.3], [.4, -.4, 108.3], [.4, -.4, 107.6]];
/** the cut nacelle: layers painted back to front (the eye sits on the +v side). explode parts the stages along -v */
export function nacelleCut(base: V3, st: { lit?: any; explode?: number }) {
  const t = .22, { x0, x1, y0, y1, z0, z1 } = NAC, b = base;
  const B = (u: number, v: number, w: number, du: number, dv: number, dw: number, o?: any) => box(b[0] + u, b[1] + v, w, du, dv, dw, o);
  const L: Layer[] = [], lit = st.lit || {};
  // floor, far wall (-u), rear wall (-v): the tops of the cut walls are the section bands
  L.push({ shapes: [...B(x0, y0, z0, x1 - x0, y1 - y0, t, { top: 'face' }), ...B(x0, y0, z0, t, y1 - y0, z1 - z0, { top: 'face' }), ...B(x0, y0, z0, x1 - x0, t, z1 - z0, { top: 'face' })] });
  const ex = st.explode || 0, sOff = [0, .45 * ex, .9 * ex, 1.35 * ex, 1.35 * ex];
  const c = (v: number, w = DT.zc): V3 => [b[0], b[1] + v, w];
  L.push({ shapes: [...B(-.75, 1.9, z0 + t, 1.5, .8, 1.55, { top: 'face' }), ...B(-.75, -1.05, z0 + t, 1.5, .75, 1.55, { top: 'face' })] });
  const tr = DT.tr, trS = [...B(tr.u, tr.v, z0 + t, tr.du, tr.dv, tr.h, { top: 'face' })];
  [-.45, 0, .45].forEach((du, i) => trS.push(...cylAxis([du, -8.5, z0 + t + tr.h], [du, -8.5, z0 + t + tr.h + .38 - (i === 1 ? 0 : .08)], .085)));
  trS.push(...cylAxis([tr.u + tr.du, -8.9, 108.55], [tr.u + tr.du + .22, -8.9, 108.55], .1));
  L.push({ key: 'tr', shapes: trS });
  const g = DT.gen, gS = cylAxis(c(g[0], DT.zh), c(g[1], DT.zh), g[2]);
  gS.push(...B(genTerm[0] - .12, genTerm[1] - .14, genTerm[2] - .06, .24, .28, .22, { top: 'face' }));
  L.push({ key: 'gen', shapes: gS });
  L.push({ key: 'hss', shapes: cylAxis(c(DT.hss[1], DT.zh), c(DT.hss[0] - sOff[4], DT.zh), RWT.hssR) });
  L.push({ key: 'par', shapes: B(-.7, DT.par[1] - sOff[3], 108.35, 1.4, DT.par[0] - DT.par[1], 2.4, { top: 'face' }) });
  L.push({ key: 's2', shapes: cylAxis(c(DT.s2[1] - sOff[2]), c(DT.s2[0] - sOff[2]), DT.s2[2]) });
  L.push({ key: 's1', shapes: cylAxis(c(DT.s1[1] - sOff[1]), c(DT.s1[0] - sOff[1]), DT.s1[2]) });
  L.push({ key: 'shaft', shapes: cylAxis(c(DT.shaft[1]), c(DT.shaft[0]), RWT.lssR) });
  L.forEach(p => { if (p.key) p.state = (lit[p.key] || (lit.gearbox && /^(s1|s2|par)$/.test(p.key))) ? 'lit' : 'normal'; });
  L.push({ shapes: B(x0, y1 - t, z0, x1 - x0, t, z1 - z0, { top: 'face' }) });     // the remaining near end wall (+v)
  return { layers: L, sOff };
}

/* ---------- L3: the generator, front end shield off (SCHEMATIC, same place as the L2 generator) ----------
 * Stator: yoke ring + 9 teeth, each wound with a copper coil (wrap rule); rotor: 6 poles (3 pole pairs, as the yaml),
 * drawn as salient electromagnet poles (the real DFIG rotor has distributed windings: tagged SCHEMATIC). */
export const G3 = { v0: -6.35, v1: -7.15, zc: DT.zh, Ro: .86, Ry: .72, Rt: .575, tw: .14, nT: 9, Rc: .33, Rp: .553, pw: .19, nP: 6, turns: [.605, .64, .675], ca: .1, cb: .045, vf: -6.308, bus: .8 };
export const g3p = (r: number, a: number, v: number): V3 => [r * Math.cos(a), v, G3.zc + r * Math.sin(a)];
export const toothAng = (j: number) => Math.PI / 2 - (j + .5) * 2 * Math.PI / G3.nT;
/** coil loop on tooth j at radius r: a rounded rectangle normal to the tooth's radial axis; front = faces the eye */
export function coilLoop(j: number, r: number, n = 64) {
  const a = toothAng(j), th: V3 = [-Math.sin(a), 0, Math.cos(a)], vh: V3 = [0, 1, 0], rh: V3 = [Math.cos(a), 0, Math.sin(a)];
  const vm = (G3.v0 + G3.v1) / 2, A = G3.tw / 2 + G3.ca - .045, Bh = (G3.v0 - G3.v1) / 2 + G3.cb;
  const c = add([0, vm, G3.zc], mul(rh, r)), sp = (x: number, p: number) => Math.sign(x) * Math.pow(Math.abs(x), p);
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = i / n * 2 * Math.PI, q = add(c, add(mul(th, A * sp(Math.cos(s), .32)), mul(vh, Bh * sp(Math.sin(s), .32))));
    return { q, front: dot3(add(mul(th, Math.cos(s)), mul(vh, Math.sin(s))), VIEW) > 0 };
  });
}
export function toothShapes(j: number) {
  const a = toothAng(j), rh: V3 = [Math.cos(a), 0, Math.sin(a)], th: V3 = [-Math.sin(a), 0, Math.cos(a)];
  const o = add(add([0, G3.v1, G3.zc], mul(rh, G3.Rt)), mul(th, -G3.tw / 2));
  return boxQ(o, mul(rh, G3.Ry - G3.Rt + .02), mul(th, G3.tw), [0, G3.v0 - G3.v1, 0]);
}
/** generator rotor at angle A: core cylinder + salient poles (oriented boxes), poles depth-sorted */
export function rotorShapes(A: number) {
  const core = cylAxis([0, G3.v1 - .02, G3.zc], [0, G3.v0 + .02, G3.zc], G3.Rc, {}, { cap: 'face' });
  const poles: { p: number; a: number; d: number; shapes: any[] }[] = [];
  for (let p = 0; p < G3.nP; p++) {
    const a = A + p * 2 * Math.PI / G3.nP, rh: V3 = [Math.cos(a), 0, Math.sin(a)], th: V3 = [-Math.sin(a), 0, Math.cos(a)];
    const o = add(add([0, G3.v1 - .02, G3.zc], mul(rh, G3.Rc - .04)), mul(th, -G3.pw / 2));
    poles.push({ p, a, d: K.depth(add(o, mul(rh, .2))), shapes: boxQ(o, mul(rh, G3.Rp - G3.Rc + .04), mul(th, G3.pw), [0, G3.v0 - G3.v1 + .04, 0]) });
  }
  return { core, poles: poles.sort((x, y) => x.d - y.d) };
}
export { proj, poly, line, P };
