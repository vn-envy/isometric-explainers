/* How a wind turbine makes electricity: ONE world, opened in place, and its beat library.
 * Levels: L1 the turbine on its 110 m stage tile; L2 inside the nacelle (the same coordinates, cut open: lid and the
 * +u wall removed); L3 the generator with its end shield off (same place, SCHEMATIC). Plus the one true-shape section
 * A-A, in a bubble. The hero is the IEA Wind 3.4 MW reference turbine (turbine.ts); every number is in script.md.
 * long.ts and short.ts pick beats from this library; the kit times them (pacing.ts). */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
import * as G from './turbine';
const { add, sub, mul, unit, dot3, proj, scr, clamp, seg, inOut, out3, EASE, lerp, f1, col, live, accent, SW, page, A } = K;
const pathEl = K.path;
const D2R = Math.PI / 180;
const HERO: V3 = [0, 0, 0];
const HUB = G.hubC(HERO);

/* ================= physics: pure functions of t, keyed to the cut's beats in setup() ================= */
const RPM = 11.75, V0 = 9.8, STORM = 25, SLOW = 20, TLAPSE = 5, TSR = 8.16;
type Key = { t: number; v: number };
let WIND: Key[] = [{ t: 0, v: V0 }];
const keyed = (keys: Key[], t: number) => {
  if (t <= keys[0].t) return keys[0].v;
  for (let i = 1; i < keys.length; i++) if (t < keys[i].t) { const a = keys[i - 1], b = keys[i]; return lerp(a.v, b.v, inOut(seg(t, a.t, b.t))); }
  return keys[keys.length - 1].v;
};
export const windOf = (t: number) => keyed(WIND, t);
/** rotor speed the controller would hold at wind v: idle below cut-in, tip-speed ratio 8.16 up to rated, then 11.75 */
const rpmFor = (v: number) => v < 3.9 ? 0 : Math.min(RPM, Math.max(3.8, TSR * v / G.RWT.R * 60 / (2 * Math.PI)));
let slowOf = (_t: number) => 0, stopOf = (_t: number) => 0, pitchOf = (_t: number) => 0, explodeOf = (_t: number) => 0;
let thetaOf = (_t: number) => 0, airOf = (t: number) => t * V0;
let PARKED = { a: 1e9, b: 1e9 };
function rpmOf(t: number) {
  let w = 0; for (let i = 0; i < 6; i++) w += rpmFor(windOf(t - i * .25)); w /= 6;       // the rotor follows the wind over ~1.5 s
  return w * (1 - (1 - 1 / SLOW) * slowOf(t)) * (1 - stopOf(t));
}
function setup(T: Timeline) {
  const f = (id: string) => T.beats.find(b => b.id === id);
  const keys: Key[] = [{ t: 0, v: V0 }];
  const cube = f('cube'), win = f('window'), pit = f('pitch'), lift = f('lift');
  if (cube) { const A1 = cube.at('p5'), B1 = cube.at('p10'); keys.push({ t: cube.textAt, v: V0 }, { t: A1 - .4, v: 5 }, { t: A1 + 1.4, v: 5 }, { t: B1 - .4, v: 10 }, { t: cube.readEnd, v: 10 }, { t: cube.readEnd + 1.6, v: V0 }); }
  if (win) { const a4 = win.at('w4'), a10 = win.at('w10'), a25 = win.at('w25'); keys.push({ t: win.settleEnd, v: V0 }, { t: win.textAt + .4, v: 3 }, { t: a4 - .9, v: 3 }, { t: a4 - .1, v: 4 }, { t: a4 + 1.4, v: 4 }, { t: a10 - .3, v: 9.8 }, { t: a10 + 1.2, v: 9.8 }, { t: a25 - .3, v: STORM }); }
  if (pit) {
    if (!win) keys.push({ t: pit.settleEnd, v: V0 }, { t: pit.settleEnd + .8, v: STORM });
    keys.push({ t: pit.readEnd, v: STORM }, { t: pit.readEnd + 1.2, v: V0 });
    const len = 90 / 7 / TLAPSE, up0 = pit.settleEnd + .5, dn0 = pit.readEnd + .2;
    pitchOf = t => 90 * K.trap(seg(t, up0, up0 + len)) * (1 - K.trap(seg(t, dn0, dn0 + len)));
    PARKED = { a: up0 + .6, b: up0 + len + .4 };
    const RS = [dn0 + .4, dn0 + len + .4];
    stopOf = t => inOut(seg(t, PARKED.a, PARKED.b)) * (1 - inOut(seg(t, RS[0], RS[1])));
  }
  keys.sort((a, b) => a.t - b.t); WIND = keys;
  slowOf = lift ? (t => EASE(seg(t, lift.a, lift.settleEnd)) * (1 - EASE(seg(t, lift.readEnd, lift.readEnd + .8)))) : (() => 0);
  const gb = f('gearbox');
  explodeOf = gb ? (t => inOut(seg(t, gb.revealStart, gb.revealStart + .9)) * (1 - inOut(seg(t, gb.readEnd, gb.readEnd + .8)))) : (() => 0);
  const TH = K.integrator(t => rpmOf(t) / 60 * 2 * Math.PI, T.DURATION + 2), AIR = K.integrator(windOf, T.DURATION + 2);
  // blade 0 lies at 3 o'clock (pointing +E) while the lift section is read; the rotor parks in a Y in the storm
  const mid = lift ? lift.textAt + 1 : 0, TH0 = Math.PI / 2 - TH(mid);
  const third = 2 * Math.PI / 3, wrapT = (x: number) => ((x % third) + third * 1.5) % third - third / 2, PARK = Math.PI / 6;
  const FIX = pit ? -wrapT(TH0 + TH(PARKED.b) - PARK) : 0;
  thetaOf = t => TH0 + TH(t) + FIX * K.smooth(seg(t, PARKED.a, PARKED.b));
  airOf = AIR;
}

/* ================= wind: a stream tube of 8 streamlines through the rotor, comets riding them ================= */
// actuator-disc momentum theory near peak Cp (axial induction a ~ 1/3): u/V = 1 - a(1 + x / sqrt(R^2 + x^2)),
// x downstream: 2/3 of the free wind at the rotor, 1/3 far behind; the tube radius follows continuity.
const AIND = 1 / 3, RR = G.RWT.R;
const fU = (s: number) => { const x = -s; return 1 - AIND * (1 + x / Math.hypot(RR, x)); };
const fR = (s: number) => Math.sqrt((1 - AIND) / fU(s));
const S0 = 85, S1 = -105, QT: [number, number][] = [];
(() => { let q = 0; for (let s = S0; s >= S1; s -= .5) { QT.push([s, q]); q += .5 / fU(s - .25); } })();
const QMAX = QT[QT.length - 1][1];
const sOfQ = (q: number) => { let lo = 0, hi = QT.length - 1; if (q <= 0) return S0; if (q >= QMAX) return S1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (QT[m][1] < q) lo = m; else hi = m; } const a = QT[lo], b = QT[hi]; return a[0] + (b[0] - a[0]) * (q - a[1]) / (b[1] - a[1]); };
const LAT = Array.from({ length: 8 }, (_, i) => ({ i, a: i * Math.PI / 4, r: 44 }));
export const streamAt = (L: { a: number; r: number }, s: number): V3 => { const g = fR(s); return add(add(HUB, mul(G.F.n, s)), add(mul(G.F.E, L.r * Math.sin(L.a) * g), mul(G.F.W, L.r * Math.cos(L.a) * g))); };
/** the stream tube through the rotor's edge, outlined: its radius follows continuity (about 0.8 R upstream, R at the
 *  rotor, 1.4 R far behind), so the slowed air visibly spreads wider behind the blades */
function wakeSVG(c: Cam, op: number) {
  if (op <= .003) return '';
  const d = K.unit2(sub2(scr(c, add(HUB, G.F.n)), scr(c, HUB))), N2 = [-d[1], d[0]], up: number[][] = [], lo: number[][] = [];
  for (let s = S0 - 12; s >= -72; s -= 4) {
    const C0 = add(HUB, mul(G.F.n, s)), sc = scr(c, C0), rr = RR * fR(s);
    let mx = -1e9, mn = 1e9;
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, q = scr(c, add(C0, add(mul(G.F.E, rr * Math.sin(a)), mul(G.F.W, rr * Math.cos(a))))), k = (q[0] - sc[0]) * N2[0] + (q[1] - sc[1]) * N2[1]; mx = Math.max(mx, k); mn = Math.min(mn, k); }
    up.push([sc[0] + N2[0] * mx, sc[1] + N2[1] * mx]); lo.push([sc[0] + N2[0] * mn, sc[1] + N2[1] * mn]);
  }
  const m = page().muted;
  return pathEl(up, m, 1.6 * SW, { dash: K.DASH, op: op * .9 }) + pathEl(lo, m, 1.6 * SW, { dash: K.DASH, op: op * .9 });
}
const sub2 = (a: number[], b: number[]) => [a[0] - b[0], a[1] - b[1]];
function windSVG(c: Cam, t: number, o: { op: number; live?: boolean; dense?: boolean }) {
  const op = o.op, cS = col('air', 'shade'), cD = live('air'), air = airOf(t), out = { back: '', mid: '', front: '' };
  if (op <= 0) return out;
  LAT.forEach(L => {
    const up: number[][] = [], dn: number[][] = [];
    for (let s = S0; s >= 0; s -= 4) up.push(scr(c, streamAt(L, s)));
    for (let s = 0; s >= S1; s -= 4) dn.push(scr(c, streamAt(L, s)));
    let sUp = pathEl(up, cS, 1.1 * SW, { op: op * .8 }), sDn = pathEl(dn, cS, 1.1 * SW, { op: op * .8 });
    const NC = o.dense ? 5 : 3;
    for (let n = 0; n < NC; n++) {
      const q = ((air + n * QMAX / NC + L.i * QMAX * .37) % QMAX + QMAX) % QMAX, s = sOfQ(q), len = Math.min(9, 40 / c.k) * fU(s);
      const fade = clamp((S0 - s) / 22) * clamp((s - S1) / 22); if (fade <= 0) continue;
      const a = scr(c, streamAt(L, s)), b = scr(c, streamAt(L, s - len));
      const comet = `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${o.live ? cD : cS}" stroke-width="${f1(2.2 * SW)}" stroke-linecap="round" opacity="${(Math.min(1, op * (o.live ? 1 : 1.6)) * fade).toFixed(3)}"/>`;
      if (s >= 0) sUp += comet; else sDn += comet;
    }
    out.front += sUp;
    if (Math.sin(L.a) + Math.cos(L.a) <= 0) out.back += sDn; else out.mid += sDn;
  });
  return out;
}

/* ================= L1: the hero on its tile ================= */
type WS = { lit?: any; wind?: { op: number; live?: boolean; dense?: boolean }; wake?: number; cur?: number; towerGhost?: [number, number]; towerInside?: (c: Cam) => string; exitPulse?: number; extra?: (c: Cam) => string; disc?: number };
const restWS = (): WS => ({ lit: {}, wind: { op: .35 }, cur: .35 });
function worldL1(c: Cam, t: number, ws: WS) {
  K.setLOD(c.k);
  let s = K.em(G.slab(), c, 'ground');
  const bp = G.buried().map(q => scr(c, q)), e = bp[bp.length - 1];
  s += pathEl(bp, col('power', 'shade'), 1.4 * SW, { dash: K.DASH });
  if ((ws.cur ?? 0) > 0) s += K.current(bp, t * .9, { op: ws.cur, role: 'power' });
  s += `<circle cx="${f1(e[0])}" cy="${f1(e[1])}" r="${f1(Math.max(4.5, .7 * c.k))}" fill="${col('power', 'mid')}" stroke="${col('power', 'stroke')}" stroke-width="1.8"/>`;
  if ((ws.exitPulse ?? 0) > 0) s += K.pulse(e, ws.exitPulse!, live('power'));
  const st = { theta: thetaOf(t), beta: pitchOf(t), k: c.k, lit: ws.lit, towerGhost: ws.towerGhost };
  const L = G.turbine(HERO, st), wind = ws.wind ? windSVG(c, t, ws.wind) : null;
  if (wind) s += wind.back;
  if ((ws.wake ?? 0) > 0) s += wakeSVG(c, ws.wake!);
  let midDone = false;
  L.forEach(l => {
    if (wind && !midDone && l.part === 'blade') { s += wind.mid; midDone = true; }
    s += K.em(l.shapes, c, 'structure', l.state || 'normal', l.part === 'blade' && l.state === 'lit' ? { tok: { mid: col('structure', 'face', 'lit') } } : {});
    if (l.ghostTower && ws.towerInside) s += ws.towerInside(c);
  });
  if (wind) s += wind.front;
  if ((ws.disc ?? 0) > 0) s += pathEl(K.ringFrame(HUB, G.F.W, G.F.E, G.RWT.R, 90, 0, 2 * Math.PI * ws.disc!).map(q => scr(c, q)), col('air', 'shade'), 1.4 * SW, { dash: K.DASH });
  if (rpmOf(t) > .5) K.moving('rotor', c, K.ringPts(HUB, G.F.n, G.RWT.R + 2, 24));
  if (ws.extra) s += ws.extra(c);
  return s;
}

/* ================= L2: inside the nacelle ================= */
const HSS_RPM = RPM * G.RWT.ratio, HSS_SLOW = 38, HSS_VIS = HSS_RPM / 60 / HSS_SLOW;    // 1 140 rpm shown at 0.5 rev/s
const LSS_VIS = RPM / 60, LADDER = [LSS_VIS, .27, .37, HSS_VIS];
type WS2 = { lit?: any; explode?: number; cables?: number; cableLive?: number; extra?: (c: Cam) => string };
function stageFace(cv: number, R: number, nPl: number, carA: number, sunA: number) {
  const out: any[] = [], P2 = (x: number, y: number) => K.P(x, cv, 110 + y);
  out.push(K.poly(K.ringPts([0, cv, 110], [0, 1, 0], R * .86).map(proj), 'face', 'stroke', 1.2));
  for (let i = 0; i < nPl; i++) {
    const a = carA + i * 2 * Math.PI / nPl, pc = [Math.cos(a) * R * .47, Math.sin(a) * R * .47], pr = R * .3;
    out.push(K.poly(K.ringPts([pc[0], cv, 110 + pc[1]], [0, 1, 0], pr).map(proj), 'mid', 'stroke', 1.1));
    const sa = -carA * 2.4 + i;
    out.push(K.line([P2(pc[0], pc[1]), P2(pc[0] + Math.cos(sa) * pr * .8, pc[1] + Math.sin(sa) * pr * .8)], 'stroke', 1.6));
  }
  out.push(K.poly(K.ringPts([0, cv, 110], [0, 1, 0], R * .17).map(proj), 'face', 'stroke', 1.1));
  out.push(K.line([P2(0, 0), P2(Math.cos(sunA) * R * .15, Math.sin(sunA) * R * .15)], 'stroke', 1.6));
  return out;
}
function shaftStripe(p0: V3, p1: V3, r: number, ang: number) {
  const ax = unit(sub(p1, p0)), [e1, e2] = K.basis(ax), dir = add(mul(e1, Math.cos(ang)), mul(e2, Math.sin(ang)));
  if (dot3(dir, K.VIEW) < .15) return [];
  return [K.line([proj(add(p0, mul(dir, r))), proj(add(p1, mul(dir, r)))], 'stroke', 2.2)];
}
const tubeSVG = (pts: number[][], w: number, o: { edge?: string; fill?: string; op?: number } = {}) => pathEl(pts, o.edge || col('structure', 'stroke'), w + 2.6, { op: o.op }) + pathEl(pts, o.fill || col('structure', 'mid'), w, { op: o.op });
function worldL2(c: Cam, t: number, ws: WS2) {
  K.setLOD(c.k);
  let s = '';
  const th = thetaOf(t);
  s += K.em(K.frustum([0, 0, 90], [[0, G.towerR(90)], [18, G.towerR(108)]], 'mid', 'face'), c, 'structure');
  s += K.em(K.cylAxis([0, 0, 107.3], [0, 0, 108], 1.75), c, 'structure');
  const cut = G.nacelleCut(HERO, ws), sOff = cut.sOff, ex = ws.explode || 0, liveC = ws.cableLive || 0, cab = ws.cables || 0;
  cut.layers.forEach(l => {
    const st = l.state || 'normal';
    if (l.key === 's1' || l.key === 's2') {
      s += K.em(l.shapes, c, 'structure', st);
      if (ex > .05) {
        const D = l.key === 's1' ? G.DT.s1 : G.DT.s2, off = l.key === 's1' ? sOff[1] : sOff[2], i = l.key === 's1' ? 0 : 1;
        s += K.em(stageFace(D[0] - off + .001, D[2], 3, t * 2 * Math.PI * LADDER[i] + 1, t * 2 * Math.PI * LADDER[i + 1]), c, 'structure', st, { op: clamp(ex * 1.6) });
      }
    } else if (l.key === 'par') {
      s += K.em(l.shapes, c, 'structure', st);
      if (ex > .05) {
        const cv = G.DT.par[0] - sOff[3] + .001, a1 = t * 2 * Math.PI * LADDER[2], a2 = -t * 2 * Math.PI * LADDER[3];
        const wheel = (cz: number, r: number, a: number) => [K.poly(K.ringPts([0, cv, cz], [0, 1, 0], r).map(proj), 'face', 'stroke', 1.1), K.line([K.P(0, cv, cz), K.P(Math.cos(a) * r * .85, cv, cz + Math.sin(a) * r * .85)], 'stroke', 1.6)];
        s += K.em([...wheel(110, .62, a1), ...wheel(G.DT.zh, .26, a2)], c, 'structure', st, { op: clamp(ex * 1.6) });
      }
    } else if (l.key === 'shaft') s += K.em([...l.shapes, ...shaftStripe([0, G.DT.shaft[0], 110], [0, G.DT.shaft[1], 110], G.RWT.lssR, -th)], c, 'structure', st);
    else if (l.key === 'hss') s += K.em([...l.shapes, ...shaftStripe([0, G.DT.hss[0] - sOff[4], G.DT.zh], [0, G.DT.hss[1], G.DT.zh], G.RWT.hssR, -t * 2 * Math.PI * HSS_VIS)], c, 'structure', st);
    else s += K.em(l.shapes, c, 'structure', st);
    if (l.key === 'gen' && cab > 0) {   // 690 V: generator -> transformer (thick: high current)
      const lv = G.lvCable().map(q => scr(c, q));
      s += tubeSVG(lv, 9, liveC > 0 ? { edge: col('power', 'stroke'), fill: col('power', 'mid'), op: cab } : { op: cab });
      if (liveC > 0) s += K.current(lv, t * 1.1, { op: liveC * cab, role: 'power', w: 3.2 });
    }
  });
  if (cab > 0) {                         // 34.5 kV: transformer -> yaw centre -> down the tower (thin: low current)
    const hv = G.hvCable().map(q => scr(c, q));
    s += tubeSVG(hv, 4, liveC > 0 ? { edge: col('power', 'stroke'), fill: col('power', 'mid'), op: cab } : { op: cab });
    if (liveC > 0) s += K.current(hv, t * 1.1, { op: liveC * cab, role: 'power', w: 2.2, dash: [9, 8] });
  }
  const r = G.rotor(HERO, th, pitchOf(t), c.k, { sMax: .05 });
  s += K.em(K.cylAxis([0, G.NAC.y1 - .1, 110], add(r.H, [0, -1.5, 0]), 1.0), c, 'structure');
  r.roots.forEach(rt => { s += K.em(rt.shapes, c, 'structure'); });
  s += K.em([...r.hub, r.nose], c, 'structure');
  if (ws.extra) s += ws.extra(c);
  return s;
}

/* ================= L3: the generator, end shield off (SCHEMATIC) ================= */
const G3 = G.G3, GSLOW = 80;
let GEN_T0 = 0;
const genAngle = (t: number) => (HSS_RPM / 60 / GSLOW) * 2 * Math.PI * (t - GEN_T0) + .35;
const coilGlow = (j: number, A_: number) => { const a = G.toothAng(j); let near = 9; for (let p = 0; p < G3.nP; p++) { const pa = A_ + p * 2 * Math.PI / G3.nP; near = Math.min(near, Math.abs(((a - pa) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI)); } return clamp(1.3 - near / (14 * D2R)); };
function evenodd(rings: number[][][], fill: string, stroke: string, w: number) { return `<path d="${rings.map(r => K.pth(r, true)).join('')}" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${f1(w)}" stroke-linejoin="round"/>`; }
function splitRuns<T>(pts: T[], keep: (p: T) => boolean) { const runs: T[][] = []; let cur: T[] = []; pts.forEach(p => { if (keep(p)) cur.push(p); else { if (cur.length > 1) runs.push(cur); cur = []; } }); if (cur.length > 1) runs.push(cur); return runs; }
type WS3 = { fieldOp?: number; coilsLive?: boolean; curOp?: number; extra?: (c: Cam) => string };
function worldL3(c: Cam, t: number, ws: WS3) {
  K.setLOD(c.k);
  const Sp = (q: V3) => scr(c, q), A_ = genAngle(t);
  const aS = col('power', 'shade'), aSt = col('power', 'stroke'), aD = live('power'), aM = col('power', 'mid');
  const bSt = col('structure', 'stroke'), bF = col('structure', 'face');
  let s = '';
  const ring = (r: number, v: number) => K.ringPts([0, v, G3.zc], [0, 1, 0], r);
  s += K.em([K.convex(ring(G3.Ry, G3.v0).concat(ring(G3.Ry, G3.v1)), 'mid', 'stroke', 1.4), K.poly(ring(G3.Ry, G3.v1 - .02).map(proj), 'face', 'stroke', 1.4)], c, 'structure');
  const glow = (j: number) => ws.coilsLive ? coilGlow(j, A_) : 0;
  const loops = (j: number) => G3.turns.map(r => G.coilLoop(j, r));
  const wire = (pts: number[][], lit: boolean) => pathEl(pts, aSt, lit ? 6.4 : 5.0) + pathEl(pts, lit ? aD : aM, lit ? 3.4 : 2.4);
  const items: { d: number; fn: () => string }[] = [];
  for (let j = 0; j < G3.nT; j++) {
    const a = G.toothAng(j);
    items.push({ d: Math.cos(a) + Math.sin(a), fn: () => {
      const lit = glow(j) > .5, Ls = loops(j);
      let o = '';
      Ls.forEach(L => splitRuns(L, p => !p.front).forEach(run => { o += pathEl(run.map(p => Sp(p.q)), aS, 2.4); }));
      o += K.em(G.toothShapes(j), c, 'structure');
      Ls.forEach(L => splitRuns(L, p => p.front && p.q[1] < G3.v0 - .004).forEach(run => { o += wire(run.map(p => Sp(p.q)), lit); }));
      return o;
    } });
  }
  const rot = G.rotorShapes(A_);
  items.push({ d: 0, fn: () => {
    let o = K.em(rot.core, c, 'structure');
    rot.poles.forEach(p => { o += K.em(p.shapes, c, 'structure'); });
    rot.poles.forEach(p => { const q = Sp(G.g3p(.45, p.a, G3.v0 + .03)); o += K.monoText(q[0], q[1] + 7, p.p % 2 ? 'S' : 'N', 20, bSt, { anchor: 'middle', noReg: true }); });
    return o;
  } });
  items.sort((x, y) => x.d - y.d).forEach(it => { s += it.fn(); });
  const oF = ring(G3.Ro, G3.v0).map(Sp), oB = ring(G3.Ro, G3.v1).map(Sp), iF = ring(G3.Ry, G3.v0).map(Sp);
  s += evenodd([K.hull(oF.concat(oB) as any), iF], bF, bSt, 1.7 * SW);
  s += evenodd([oF, iF], bF, bSt, 1.7 * SW);
  const fronts: { j: number; d: number }[] = [];
  for (let j = 0; j < G3.nT; j++) { const a = G.toothAng(j); fronts.push({ j, d: Math.cos(a) + Math.sin(a) }); }
  const bus = K.ringPts([0, G3.vf, G3.zc], [0, 1, 0], G3.bus).map(Sp); bus.push(bus[0]);
  s += pathEl(bus, aSt, 4.6) + pathEl(bus, aM, 2.0);
  fronts.sort((x, y) => x.d - y.d).forEach(({ j }) => {
    const lit = glow(j) > .5;
    loops(j).forEach(L => splitRuns(L, p => p.front && p.q[1] >= G3.v0 - .004).forEach(run => { s += wire(run.map(p => Sp(p.q)), lit); }));
  });
  const fo = ws.fieldOp || 0, vf = G3.v0 + .05;
  if (fo > 0) {
    for (let p = 0; p < G3.nP; p++) {
      const a0 = A_ + p * 2 * Math.PI / G3.nP, a1 = a0 + 2 * Math.PI / G3.nP, fromN = p % 2 === 0;
      const pts: number[][] = []; for (let i = 0; i <= 36; i++) { const f = i / 36, a = a0 + (a1 - a0) * f, r = G3.Rp + .005 + (.795 - G3.Rp) * Math.pow(Math.sin(Math.PI * f), .55); pts.push(Sp(G.g3p(r, a, vf))); }
      s += K.fieldLoop(fromN ? pts : pts.slice().reverse(), t, { role: 'structure', op: fo, offset: p * .17 });
    }
  }
  const tb = G.genTerm, aT = Math.atan2(tb[2] - G3.zc, tb[0]);
  const toBox = [Sp(G.g3p(G3.bus, aT, G3.vf)), Sp(G.g3p(G3.Ro + .03, aT, G3.vf)), Sp([tb[0], tb[1] + .14, tb[2] + .06])];
  s += pathEl(toBox, aSt, 4.6) + pathEl(toBox, aM, 2.0);
  s += K.em(K.box(tb[0] - .12, tb[1] - .14, tb[2] - .06, .24, .28, .22, { top: 'face' }), c, 'structure');
  const cab = G.lvCable().map(Sp);
  s += pathEl(cab, aSt, 11.6) + pathEl(cab, aM, 9);
  const curOn = ws.curOp || 0;
  if (curOn > 0) s += K.current(toBox, t * 1.3, { op: curOn, role: 'power', w: 2.6, dash: [7, 6] }) + K.current(cab, t * 1.1, { op: curOn, role: 'power', w: 3.2 });
  s += K.em(K.cylAxis([0, G3.v0 + .02, G3.zc], [0, G3.v0 + .2, G3.zc], G.RWT.hssR), c, 'structure');
  K.moving('generator-rotor', c, K.ringPts([0, G3.v0, G3.zc], [0, 1, 0], G3.Rp, 16));
  if (ws.extra) s += ws.extra(c);
  return s;
}
function draw(v: View, t: number) {
  if (v.level === 'L1') return worldL1(v.cam, t, v.ws || restWS());
  if (v.level === 'L2') return worldL2(v.cam, t, v.ws || {});
  return worldL3(v.cam, t, v.ws || {});
}

/* ================= cameras: one shot per subject, framed per aspect (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const CAMS = {
  wide: () => A(cam(3.65, HERO, 640, 815), cam(4.7, HERO, 540, 1640)),
  scale: () => A(cam(3.3, HUB, 700, 520), cam(4.2, HUB, 540, 1080)),
  air: () => A(cam(4.25, HUB, 610, 520), cam(4.4, HUB, 470, 1180)),
  blade: () => A(cam(4.0, HUB, 560, 520), cam(2.4, HUB, 250, 1330)),
  tip: () => A(cam(4.4, HUB, 720, 520), cam(4.6, HUB, 540, 1140)),
  nac: () => A(cam(5.8, [0, -3, 110], 600, 600), cam(6.4, [0, -3, 110], 540, 1250)),
  L2a: () => A(cam(62, [0, -1.6, 110], 860, 660), cam(44, [0, -2.6, 110], 600, 1230)),
  L2b: () => A(cam(54, [0, -4.0, 109.8], 860, 650), cam(40, [0, -4.4, 109.8], 560, 1230)),
  L2gen: () => A(cam(52, [0, -6.3, 109.4], 760, 620), cam(40, [0, -6.3, 109.4], 540, 1230)),
  L3: () => A(cam(330, [0, -6.3, G.DT.zh], 700, 610), cam(230, [0, -6.3, G.DT.zh], 560, 900)),
  L2t: () => A(cam(58, [0, -6.6, 109.4], 800, 620), cam(44, [0, -6.8, 109.4], 520, 1230)),
  /** the recap's look inside: gearbox and generator in one frame */
  L2r: () => A(cam(44, [0, -4.9, 109.7], 900, 650), cam(33, [0, -4.9, 109.7], 560, 1240)),
  tower: () => A(cam(3.8, HERO, 640, 905), cam(4.6, HERO, 540, 1640)),
  pitch: () => A(cam(4.9, HUB, 640, 560), cam(4.8, HUB, 540, 1060)),
};
/** caption anchor and side per aspect: in 9:16 the caption is a band above or below the picture */
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });

/* ================= the beat library ================= */
const hand = (b: Clock, pts: V3[], c: Cam, o: { dx?: number; dy?: number; anchor?: any } = {}) => ({ pts: pts.map(q => scr(c, q)), ...o });
const streamPts = (L: { a: number; r: number }, s0: number, s1: number, c: Cam, step = 4) => { const out: number[][] = []; for (let s = s0; s >= s1; s -= step) out.push(scr(c, streamAt(L, s))); return out; };

const beats: Record<string, BeatDef> = {
  /* 01 establish: the whole machine on its tile; wind in and current out at rest strength; its height */
  site: {
    acc: 'air', text: 'Wind turns the blades, and the machine behind them turns that motion into electricity.',
    short: 'Wind turns the blades. The machine behind them turns that motion into electricity.',
    shot: CAMS.wide,
    items: [{ id: 'hub110', text: '110 m to the hub', at: 2.6 }],
    hand: { text: 'WIND 9.8 m/s' },
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      let over = K.dimItem(b, 'hub110', t, [-44, 44, 0], [-44, 44, 110], [1, 0, 0], c, { anchor: 'start', lx: 18, ly: 8 });
      return { level: 'L1', cam: c, ws, over, pay: { pts: streamPts(LAT[0], S0 - 10, 0, c), dy: 6 },
        cap: A(capH(scr(c, [3, 0, 26]), 'right', { gap: 430 }), capV(scr(c, [0, 0, 150]), 'top')) };
    },
  },
  /* 02 scale: 63 m blades sweep a 130 m circle */
  scale: {
    acc: 'air', text: 'Each of its three blades is 63 m long, so the rotor sweeps a circle 130 m across.',
    shot: CAMS.scale, reveal: 1.1,
    items: [{ id: 'd130', text: '130 m', at: 1.6 }],
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.disc = inOut(seg(t, b.revealStart, b.revealStart + 1.1)) * (1 - seg(t, b.readEnd, b.readEnd + .5));
      const e1 = add(HUB, mul(G.F.E, -G.RWT.R)), e2 = add(HUB, mul(G.F.E, G.RWT.R)), dz: V3 = [0, 0, -G.RWT.R - 8];
      const over = K.dimItem(b, 'd130', t, add(e1, dz), add(e2, dz), [0, 0, 1], c, { ly: 34 });
      const anc = scr(c, add(HUB, mul(G.F.E, G.RWT.R)));
      return { level: 'L1', cam: c, ws, over, cap: A(capH(anc, 'right', { gap: 120 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 03 air flow: the stream tube slows and widens through the rotor (energy taken out) */
  air: {
    acc: 'air', text: 'Moving air carries energy. The blades take some of it out, so the air behind them is slower and spreads wider.',
    short: 'Moving air carries energy. The blades take some, so the air behind them slows and spreads.',
    shot: CAMS.air,
    hand: { text: '9.8 → ~6.5 m/s' },
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.wind = { op: .35 + .65 * b.live(t) * (1 - seg(t, b.capOut, b.b)), live: b.live(t) > 0 && t < b.capOut + .3, dense: true };
      ws.disc = inOut(seg(t, b.settleEnd, b.settleEnd + .6)) * (1 - seg(t, b.readEnd, b.readEnd + .5)) * .999;
      // the tube outline draws in as the caption says "spreads wider"
      ws.wake = seg(t, b.typedAt - .4, b.typedAt + .6) * (1 - seg(t, b.readEnd, b.readEnd + .6));
      const anc = scr(c, add(HUB, mul(G.F.E, G.RWT.R)));
      return { level: 'L1', cam: c, ws, pay: { pts: streamPts(LAT[2], 40, 0, c, 2), dy: 40, dx: A(170, 60) },
        cap: A(capH(anc, 'right', { x: 1300 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 04 the cube: twice the wind, eight times the power (the wind really changes; the rotor follows) */
  cube: {
    acc: 'air', text: 'Power grows with the cube of the wind speed: twice the wind carries eight times the power.',
    shot: CAMS.air,
    items: [{ id: 'p5', text: '5 m/s · POWER ×1', at: 1.6 }, { id: 'p10', text: '10 m/s · POWER ×8', at: 4.4 }],
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.wind = { op: .35 + .65 * b.live(t) * (1 - seg(t, b.readEnd, b.b)), live: t > b.settleEnd && t < b.readEnd };
      // a power meter in free sky: its level is (wind / 10 m/s)^3 of the real, changing wind, and the two chips name
      // its marks, so "eight times the power" is a bar eight times taller, not just a number
      const P3 = Math.min(1, (windOf(t) / 10) ** 3), mx = A(1190, 820), my = A(440, 1440), mh = A(250, 300), mw = A(42, 46);
      const PG = page(), lvC = live('air'), mop = b.live(t, .5) * (1 - seg(t, b.readEnd, b.readEnd + .6));
      let over = '';
      if (mop > .003) {
        const tick = (k: number) => `<path d="M${f1(mx - 8)} ${f1(my - mh * k)}H${f1(mx + mw + 8)}" stroke="${PG.muted}" stroke-width="1.6"/>`;
        over += `<g opacity="${mop.toFixed(3)}"><rect x="${f1(mx)}" y="${f1(my - mh)}" width="${mw}" height="${mh}" rx="3" fill="${PG.surface}" stroke="${PG.muted}" stroke-width="1.6"/>` +
          `<rect x="${f1(mx + 5)}" y="${f1(my - 5 - (mh - 10) * P3)}" width="${mw - 10}" height="${f1((mh - 10) * P3)}" rx="2" fill="${lvC}"/>` + tick(1 / 8) + tick(1) + `</g>`;
        K.mark('power-meter', lvC, mop, PG.surface);
      }
      over += K.qtyItem(b, 'p5', t, mx + mw + 20, my - mh / 8, 'start') + K.qtyItem(b, 'p10', t, mx + mw + 20, my - mh, 'start');
      const anc = scr(c, add(HUB, mul(G.F.E, G.RWT.R)));
      return { level: 'L1', cam: c, ws, over, cap: A(capH(anc, 'right', { x: 1300 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 05 the limit: no rotor can take it all; this one reaches 48 % of the 59 % physics allows */
  betz: {
    acc: 'air', text: 'No rotor can catch it all, or the air would stop. The limit is 59 %; this one reaches 48 %.',
    shot: CAMS.air,
    items: [{ id: 'betz', text: 'LIMIT 59 %', at: 2.2 }, { id: 'cp', text: 'THIS ROTOR 48 %', at: 3.6 }],
    hand: { text: 'TO THE BLADES' },
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.wind = { op: .35 + .65 * b.live(t) * (1 - seg(t, b.capOut, b.b)), live: t > b.settleEnd && t < b.capOut };
      const p = scr(c, add(HUB, [0, -60, 40]));
      const over = K.tagItem(b, 'betz', t, p[0], p[1], 'start') + K.tagItem(b, 'cp', t, p[0], p[1] + 54 * K.FR.U, 'start');
      const anc = scr(c, add(HUB, mul(G.F.E, G.RWT.R)));
      return { level: 'L1', cam: c, ws, over, pay: { pts: streamPts(LAT[1], 30, 2, c, 2), dy: 20 }, cap: A(capH(anc, 'right', { x: 1300 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 06 lift: the one true-shape section, A-A at 70 % span of the lit blade (rotor SLOWED x20 while it is held) */
  lift: {
    acc: 'structure', text: 'Each blade is a wing. Moving fast, it meets the air almost side-on, so its lift leans forward and pulls it round.',
    short: 'Each blade is a wing. Its lift leans forward and pulls it round, like a sail.',
    shot: CAMS.blade, reveal: 1.0,
    items: [
      { id: 'slow', text: `ROTOR SLOWED ×${SLOW}`, phase: 'reveal', at: .2 },
      { id: 'secA', text: 'SECTION A–A', phase: 'reveal', at: 1.0 },
      { id: 'wind', text: 'WIND ~6.5 m/s', at: 1.2 }, { id: 'head', text: 'HEADWIND 57 m/s', at: 2.0 },
      { id: 'app', text: 'APPARENT WIND', at: 2.8 }, { id: 'lift', text: 'LIFT', at: 3.6 },
    ],
    hand: { text: 'TORQUE 2.9 MN·m' },
    view: (b, t) => liftView(b, t),
  },
  /* 07 tip speed: one slow turn, very fast tips */
  tip: {
    acc: 'structure', text: 'One turn takes about five seconds, yet the blade tips move at about 80 m/s: nearly 290 km/h.',
    shot: CAMS.tip,
    items: [{ id: 'turn', text: '11.75 rpm · 5.1 s A TURN', at: 1.5 }, { id: 'vtip', text: 'TIP 80 m/s', at: 3.0 }],
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.lit = { blades: t > b.settleEnd && t < b.readEnd };
      const th = thetaOf(t), tipP = G.bladePoint(HERO, th, 1);
      let over = K.arcArrow(c, HUB, G.F.W, G.F.E, G.RWT.R + 4, -.25 * Math.PI, .25 * Math.PI, live('structure'), inOut(seg(t, b.settleEnd, b.settleEnd + .5)), seg(t, b.settleEnd, b.settleEnd + .1) * (1 - seg(t, b.readEnd, b.readEnd + .4)));
      const tp = scr(c, tipP), q = scr(c, add(HUB, [0, 0, -G.RWT.R - 14]));
      over += K.qtyItem(b, 'turn', t, q[0], q[1], 'middle');
      over += K.qtyItem(b, 'vtip', t, tp[0] + 20, tp[1] - 30, 'start');
      const anc = scr(c, add(HUB, mul(G.F.E, G.RWT.R)));
      return { level: 'L1', cam: c, ws, over, cap: A(capH(anc, 'right', { x: 1300, shift: -60 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 08 dive into the nacelle (already cut open): the main shaft turns at true speed */
  shaft: {
    acc: 'structure', text: 'The rotor turns one thick main shaft: slowly, but with enormous twisting force.',
    short: 'Inside, the rotor turns one thick shaft: slowly, with enormous force.',
    shot: CAMS.L2a, enter: { dive: { src: [0, 0, 110.4], r1: 42, m: 6, c0: [.72, .44] } },
    hand: { text: '11.75 rpm' },
    view: (b, t) => {
      const c = b.cam(t), ws: WS2 = { lit: { shaft: b.settled(t) && t < b.capOut } };
      const ac: V3 = [0, .25, 110];
      const over = K.arcArrow(c, ac, G.F.W, G.F.E, .9, -.4 * Math.PI, .3 * Math.PI, live('structure'), inOut(seg(t, b.settleEnd + .2, b.settleEnd + .6)), seg(t, b.settleEnd + .2, b.settleEnd + .3) * (1 - seg(t, b.readEnd, b.readEnd + .4)));
      const ca = scr(c, [0, -1.3, 110 + G.RWT.lssR]);
      return { level: 'L2', cam: c, ws, over, pay: { pts: [[0, .6, 110.3], [0, -1.6, 110.3]].map(q => scr(c, q as V3)), dy: -10 },
        cap: A(capH(ca, 'up', { y: 300, shift: -230 }), capV(ca, 'top')) };
    },
  },
  /* 09 the gearbox: its stages part along the shaft and turn; output 1 140 rpm (SLOWED x38) */
  gearbox: {
    acc: 'structure', text: 'The gearbox trades that force for speed: its output shaft spins about 100 times faster.',
    short: 'A gearbox trades force for speed: the output spins about 100 times faster.',
    shot: CAMS.L2b, reveal: 1.0,
    items: [{ id: 'g97', text: 'GEARBOX 1 : 97', at: 1.4 }, { id: 'hslow', text: `SLOWED ×${HSS_SLOW}`, at: 2.6 }],
    hand: { text: '11.75 → 1 140 rpm' },
    view: (b, t) => {
      const ex = explodeOf(t), ws: WS2 = { lit: { gearbox: b.settled(t) && t < b.capOut }, explode: ex };
      const c = b.cam(t);
      const gp = scr(c, [0, G.DT.s1[0] - .5 * ex - .55, 110 - 1.12]), yl = A(940, 1460);
      let over = K.label(b, 'g97', t, gp, [gp[0] - 12, yl], 'start');
      const hp = scr(c, [G.RWT.hssR, G.DT.hss[1] + .1, G.DT.zh + .05]);
      // 16:9: the tag rises to the right of the caption, clear of it
      over += K.hair(hp, [hp[0], A(352, hp[1] - 260)], b.op('hslow', t)) + K.tagItem(b, 'hslow', t, A(hp[0] - 12, hp[0]), A(330, hp[1] - 276), A('start', 'middle') as any);
      const ca = scr(c, [0, G.DT.s1[0] - .5 * ex - .55, 110 + 1.12]);
      return { level: 'L2', cam: c, ws, over, pay: { pts: [[0, -1.9, 111.0], [0, G.DT.hss[0] - .3, G.DT.zh + .55], [0, G.DT.gen[0] - .3, G.DT.zh + 1.05]].map(q => scr(c, q as V3)) },
        cap: A(capH(ca, 'up', { y: 300, shift: -200 }), capV(ca, 'top')) };
    },
  },
  /* 10 dive into the generator (end shield off): the field sweeps the coils, the coils light, current leaves */
  gen: {
    acc: 'power', text: 'Spinning electromagnets sweep their field past copper coils, and the changing field pushes current through them.',
    short: 'Spinning magnets sweep past copper coils, and that pushes current through them.',
    shot: CAMS.L3, enter: { dive: { src: [0, -6.4, G.DT.zh + .1], r1: 50, m: 6, c0: [.72, .44] } },
    items: [{ id: 'schem', text: `SCHEMATIC · SLOWED ×${GSLOW}`, phase: 'reveal', at: .3 }],
    hand: { text: '690 V · AC' },
    view: (b, t) => {
      GEN_T0 = b.a;
      const c = b.cam(t), ws: WS3 = { fieldOp: b.live(t, .4, .1), coilsLive: t > b.settleEnd + .5, curOp: b.live(t, .3, .7) };
      const over = K.tagItem(b, 'schem', t, A(150, 70), A(200, K.FR.world.y0 + 40), 'start');
      const ca = scr(c, G.g3p(G3.turns[1], G.toothAng(2), G3.vf + .03));
      const cab = G.lvCable();
      return { level: 'L3', cam: c, ws, over, pay: { pts: [cab[1], cab[2]].map(q => scr(c, q)), dx: 30 },
        cap: A(capH(ca, 'right', { x: 1340, shift: 40 }), capV(ca, 'bottom')) };
    },
  },
  /* 11 surface into the nacelle: the transformer steps 690 V up to 34.5 kV */
  trafo: {
    acc: 'power', text: 'A transformer raises the voltage, so far less current flows and far less power is lost as heat.',
    short: 'A transformer raises the voltage, so less current flows and less power is lost as heat.',
    shot: CAMS.L2t, enter: { surface: { src: [0, -6.4, G.DT.zh + .1], r1: 50, m: 6, c0: [.72, .44] } },
    hand: { text: '690 V → 34.5 kV' },
    view: (b, t) => {
      const c = b.cam(t), ws: WS2 = { lit: { tr: b.settled(t) && t < b.capOut }, cables: 1, cableLive: b.live(t, .3, .3) };
      const ca = scr(c, [.85, -8.6, 109.5]);
      return { level: 'L2', cam: c, ws, pay: { pts: G.hvCable().slice(0, 5).map(q => scr(c, q)), dy: 8 },
        cap: A(capH(ca, 'right', { x: 1360, shift: 20 }), capV(ca, 'top')) };
    },
  },
  /* 12 surface to the turbine: the cable down the tower (ghost stretch), under the tile and out to the grid */
  tower: {
    acc: 'power', text: 'Cables carry the power down the tower and underground, out to the shared grid.',
    short: 'Cables carry it down the tower and underground, out to the grid.',
    shot: CAMS.tower, enter: { surface: { src: [0, -3, 110.2], r1: 40, m: 6, c0: [.72, .4] } },
    items: [{ id: 'kv', text: '34.5 kV', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t), ws = towerWS(b, t);
      const down = G.towerCable(), pth = [...down, ...G.buried().slice(1)];
      const k = seg(t, b.at('kv'), b.readEnd - .4), pt = K.pointAt(pth.map(q => scr(c, q)), k);
      // the plate rides on the cable's LEFT: the caption's leader runs right from the tower, so a plate on the right
      // crossed it on the way down (QA leader-crosses-text at 3:21)
      const over = K.qtyItem(b, 'kv', t, pt[0] - 26, pt[1], 'end');
      const ca = scr(c, [.4, .5, 26]);
      return { level: 'L1', cam: c, ws, over, cap: A(capH(ca, 'right', { x: 1300, shift: -60 }), capV(scr(c, [0, 0, 150]), 'top')) };
    },
  },
  /* 13 the operating window: it starts at 4 m/s, gives full power from 9.8, shuts down above 25 */
  window: {
    acc: 'air', text: 'It starts turning at 4 m/s, gives full power from about 10 m/s, and shuts down when the wind passes 25 m/s.',
    shot: CAMS.pitch,
    items: [{ id: 'w4', text: '4 m/s · IT STARTS', at: 2.0 }, { id: 'w10', text: '9.8 m/s · FULL POWER', at: 4.2 }, { id: 'w25', text: '25 m/s · SHUT DOWN', at: 6.4 }],
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.wind = { op: .35 + .65 * b.live(t), live: t > b.settleEnd };
      const p = scr(c, add(HUB, A([0, 34, 0] as V3, [0, 0, -78] as V3))), dy = 54 * K.FR.U;
      const over = K.tagItem(b, 'w4', t, p[0], p[1], 'end') + K.tagItem(b, 'w10', t, p[0], p[1] + dy, 'end') + K.tagItem(b, 'w25', t, p[0], p[1] + 2 * dy, 'end');
      const ca = scr(c, add(HUB, [2.5, -3, 3.2]));
      return { level: 'L1', cam: c, ws, over, cap: A(capH(ca, 'right', { x: 1320, shift: -150 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* 14 storm: the blades pitch to feather (TIME-LAPSE x5) and the rotor stops; it restarts after */
  pitch: {
    acc: 'structure', text: 'In a storm, each blade turns on its long axis until it is edge-on to the wind, and the rotor stops.',
    short: 'In a storm, each blade turns edge-on to the wind, and the rotor stops.',
    shot: CAMS.pitch,
    items: [{ id: 'tl', text: `TIME-LAPSE ×${TLAPSE}`, phase: 'reveal', at: .4, until: 'beat' }],
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.wind = { op: .35 + .4 * clamp((windOf(t) - V0) / (STORM - V0)), live: false };
      ws.lit = { roots: t > b.settleEnd && t < b.readEnd, blades: t > b.settleEnd && t < b.readEnd };
      const third = 2 * Math.PI / 3, thS = thetaOf(PARKED.b + .01), iUp = ((Math.round((Math.PI / 6 - thS) / third) % 3) + 3) % 3;
      const th = thetaOf(t) + iUp * third, { d, m, n } = G.bladeDirs(th), rc = add(HUB, mul(d, 15));
      let over = K.arcArrow(c, rc, m, n, 7, -.25, Math.PI / 2 + .1, live('structure'), inOut(seg(t, b.settleEnd + .5, b.settleEnd + .9)), seg(t, b.settleEnd + .5, b.settleEnd + .6) * (1 - seg(t, b.readEnd - .5, b.readEnd)));
      const tp = scr(c, add(HUB, [0, 0, -16]));
      over += K.tagItem(b, 'tl', t, tp[0] - 70, tp[1], 'end');
      const ca = scr(c, add(HUB, [2.5, -3, 3.2]));
      return { level: 'L1', cam: c, ws, over, cap: A(capH(ca, 'right', { x: 1320, shift: -150 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  /* recap (long cut): each line reopens its part, the camera easing slowly to it (>= 2.5 s for a change of scale) */
  'r-wind': {
    acc: 'air', text: 'The blades take energy from the wind, and lift turns the rotor.', shot: CAMS.air, push: 0,
    view: (b, t) => {
      const c = b.cam(t), ws = restWS(), on = b.live(t) * (1 - seg(t, b.readEnd, b.b));
      ws.wind = { op: .35 + .65 * on, live: b.capUp(t) }; ws.lit = { blades: b.capUp(t) };
      return { level: 'L1', cam: c, ws, cap: A(capH(scr(c, add(HUB, mul(G.F.E, G.RWT.R))), 'right', { x: 1110 }), capV(scr(c, add(HUB, [0, 0, 70])), 'top')) };
    },
  },
  'r-gear': {
    acc: 'structure', text: 'Inside, a gearbox speeds the slow shaft up about 100 times for the generator.', shot: CAMS.L2r, push: 0,
    enter: { dive: { src: [0, 0, 110.4], r1: 42, m: 6, c0: [.72, .44] } },
    view: (b, t) => {
      const c = b.cam(t), up = b.settled(t) && t < b.readEnd, ws: WS2 = { lit: { gearbox: up, hss: up, gen: up } };
      const ca = scr(c, [0, G.DT.s1[0] - .55, 110 + 1.12]);
      return { level: 'L2', cam: c, ws, cap: A(capH(ca, 'up', { y: 210, shift: -120 }), capV(ca, 'top')) };
    },
  },
  'r-grid': {
    acc: 'power', text: 'A transformer raises the voltage, and cables carry the power down to the grid.', shot: CAMS.tower, push: 0,
    enter: { surface: { src: [0, -3, 110.2], r1: 40, m: 6, c0: [.72, .4] } },
    view: (b, t) => {
      const c = b.cam(t), ws = towerWS(b, t);
      return { level: 'L1', cam: c, ws, cap: A(capH(scr(c, [.4, .5, 26]), 'right', { x: 1110, shift: -60 }), capV(scr(c, [0, 0, 150]), 'top')) };
    },
  },
  'r-year': {
    acc: 'power', text: 'In a year it makes about 14 GWh: the use of about 1 300 US homes.', shot: CAMS.wide, push: 0,
    view: (b, t) => {
      const c = b.cam(t), ws = restWS();
      ws.cur = .35 + .65 * b.live(t) * (1 - seg(t, b.readEnd, b.b)); ws.wind = { op: .35 + .3 * b.live(t), live: false };
      return { level: 'L1', cam: c, ws, cap: A(capH(scr(c, [0, 0, 60]), 'right', { x: 1110 }), capV(scr(c, [0, 0, 150]), 'top')) };
    },
  },
  /* the final hold: the establishing framing, everything explained running at rest strength */
  hold: {
    acc: 'air', text: '', shot: CAMS.wide,
    view: (b, t) => ({ level: 'L1', cam: b.cam(t), ws: restWS() }),
  },
};
/** the cable lit down the tower (ghost stretch), under the tile and out to the grid */
function towerWS(b: Clock, t: number): WS {
  const ws = restWS(), on = b.live(t, .3, .2);
  ws.towerGhost = [6, 103];
  ws.cur = .35 + .65 * on;
  ws.towerInside = cc => { const pts = G.towerCable().map(q => scr(cc, q)); return pathEl(pts, col('power', 'stroke'), 6.6) + pathEl(pts, col('power', 'mid'), 3.6) + K.current(pts, t * 1.1, { op: on, role: 'power', w: 2.6, dash: [9, 8] }); };
  ws.exitPulse = seg(t, b.readEnd - 1.2, b.readEnd + .3);
  return ws;
}

/* ---------- 06 lift: the section A-A bubble ---------- */
const BLADE_S = .7, U70 = RPM / 60 * 2 * Math.PI * (G.RWT.hubR + BLADE_S * G.RWT.blade), V_ROTOR = V0 * (1 - AIND);
function sectionAA(bc: number[], b: Clock, t: number, scale = 1) {
  const V = V_ROTOR, U = U70, sc = 5.3 * scale;            // the velocity triangle in m/s, to scale
  const [, , tw] = G.interpBL(BLADE_S), thp = (tw + 1.09) * D2R;
  const toS = (x: number, y: number) => [bc[0] + x * scale, bc[1] - y * scale];
  const cS = col('structure', 'shade'), cSt = col('structure', 'stroke'), cD = live('structure'), PG = page();
  let s = '';
  const L = 280, C0 = [-10, 40];
  const yt = (x: number) => 1.05 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4) * .5;
  const cam_ = (x: number) => .045 * Math.sin(Math.PI * x) * (1 - .3 * x);
  const cd = [-Math.cos(thp), Math.sin(thp)], cn = [Math.sin(thp), Math.cos(thp)];
  const F = (x: number, y: number) => toS(C0[0] + (x - .3) * L * cd[0] + y * L * cn[0], C0[1] + (x - .3) * L * cd[1] + y * L * cn[1]);
  const foil: number[][] = [];
  for (let i = 0; i <= 48; i++) { const x = (1 - Math.cos(Math.PI * i / 48)) / 2; foil.push(F(x, cam_(x) + yt(x))); }
  for (let i = 48; i >= 0; i--) { const x = (1 - Math.cos(Math.PI * i / 48)) / 2; foil.push(F(x, cam_(x) - yt(x) * .7)); }
  const arr = (p0: number[], p1: number[], colr: string, w: number, op = 1) => {
    if (op <= 0) return ''; const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), h = 3.4 * w, Lx = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (Lx < 3) return '';
    const hh = Math.min(h, Lx * .7);
    return `<g opacity="${op.toFixed(3)}"><path d="M${f1(p0[0])} ${f1(p0[1])}L${f1(p1[0] - Math.cos(a) * hh * .7)} ${f1(p1[1] - Math.sin(a) * hh * .7)}" stroke="${colr}" stroke-width="${f1(w)}" stroke-linecap="round" fill="none"/><path d="M${f1(p1[0])} ${f1(p1[1])}L${f1(p1[0] - Math.cos(a - .42) * hh)} ${f1(p1[1] - Math.sin(a - .42) * hh)}L${f1(p1[0] - Math.cos(a + .42) * hh)} ${f1(p1[1] - Math.sin(a + .42) * hh)}Z" fill="${colr}" stroke="${colr}" stroke-width="1" stroke-linejoin="round"/></g>`;
  };
  // each arrow grows in the 0.6 s before its label appears (cause first, then its name)
  const grow = (id: string) => out3(seg(t, b.at(id) - .6, b.at(id) - .1)) * (1 - seg(t, b.readEnd, b.readEnd + .4));
  const mix = (p: number[], q: number[], k: number) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  const lab = (id: string, x: number, y: number, colr: string, anc: 'start' | 'middle' | 'end', size = 18) => {
    const op = b.op(id, t); return op > .003 ? K.monoText(x, y, b.txt(id), Math.max(K.FR.minText, size * K.FR.U * .87), colr, { ls: 1, anchor: anc, op, kind: 'note', id, bg: PG.surface }) : '';
  };
  // the velocity triangle sits where the bubble's chord is widest enough for it and the WIND label (16:9: a little higher)
  const Q0 = K.FR.vertical ? toS(250, -150) : toS(252, -100), Q1 = [Q0[0] - U * sc, Q0[1]], Q2 = [Q1[0], Q1[1] - V * sc];
  const g1 = grow('wind'), g2 = grow('head'), g3 = grow('app'), g4 = grow('lift');
  const qc = F(.25, .035), ap = K.unit2([Q2[0] - Q0[0], Q2[1] - Q0[1]]);
  if (g3 > 0) s += `<path d="M${f1(qc[0] - ap[0] * 175 * scale)} ${f1(qc[1] - ap[1] * 175 * scale)}L${f1(qc[0] + ap[0] * 150 * scale)} ${f1(qc[1] + ap[1] * 150 * scale)}" stroke="${cS}" stroke-width="1.8" stroke-dasharray="6.5 5.2" opacity="${(g3 * .9).toFixed(3)}"/>`;
  s += `<path d="${K.pth(foil, true)}" fill="${col('structure', 'face')}" stroke="${cSt}" stroke-width="${f1(1.7 * SW)}" stroke-linejoin="round"/>`;
  s += arr(Q1, mix(Q1, Q2, g1), cS, 4.5, g1 > 0 ? 1 : 0);
  s += lab('wind', Q1[0] - 14, Q2[1] + 12, PG.muted, 'end');
  s += arr(Q0, mix(Q0, Q1, g2), cS, 4.5, g2 > 0 ? 1 : 0);
  s += lab('head', (Q0[0] + Q1[0]) / 2, Q0[1] + 34, PG.muted, 'middle');
  s += arr(Q0, mix(Q0, Q2, g3), cSt, 5, g3 > 0 ? 1 : 0);
  s += lab('app', (Q0[0] + Q2[0]) / 2 + 20, (Q0[1] + Q2[1]) / 2 - 18, K.textOn(cSt, PG.surface), 'middle');
  let ln = [ap[1], -ap[0]]; if (ln[1] > 0) ln = [-ln[0], -ln[1]];
  const LL = 205 * scale, liftEnd = [qc[0] + ln[0] * LL, qc[1] + ln[1] * LL];
  if (g4 > 0) s += `<path d="M${f1(qc[0])} ${f1(qc[1] - 30)}V${f1(qc[1] - LL - 10)}" stroke="${cS}" stroke-width="1.8" stroke-dasharray="6.5 5.2" opacity="${(g4 * .9).toFixed(3)}"/>`;
  s += arr(qc, mix(qc, liftEnd, g4), cD, 6, g4 > 0 ? 1 : 0);
  s += lab('lift', liftEnd[0] + 16, liftEnd[1] + 14, K.textOn(cD, PG.surface), 'start', 20);
  if (g4 > .6) {
    const rA = 18, pA = [qc[0] + ap[0] * rA, qc[1] + ap[1] * rA], pB = [qc[0] + ln[0] * rA, qc[1] + ln[1] * rA], pC = [pA[0] + ln[0] * rA, pA[1] + ln[1] * rA];
    s += `<path d="M${f1(pA[0])} ${f1(pA[1])}L${f1(pC[0])} ${f1(pC[1])}L${f1(pB[0])} ${f1(pB[1])}" fill="none" stroke="${cD}" stroke-width="2" opacity="${b.op('lift', t).toFixed(3)}"/>`;
  }
  return s;
}
function liftView(b: Clock, t: number): View {
  const c = b.cam(t), ws = restWS();
  ws.lit = { blade: 0 };
  const th = thetaOf(t), { m, n } = G.bladeDirs(th), q = G.bladePoint(HERO, th, BLADE_S);
  const [, chord, tw, off] = G.interpBL(BLADE_S), ang = (tw + pitchOf(t)) * D2R, le = add(mul(m, Math.cos(ang)), mul(n, Math.sin(ang)));
  const A0 = scr(c, add(q, mul(le, off + 3.5))), A1 = scr(c, add(q, mul(le, off - chord - 3.5))), sp = scr(c, q);
  const tb = t - b.revealStart, leave = b.unreveal(t, 1.0), markOp = seg(tb, .1, .35) * (1 - seg(t, b.readEnd, b.readEnd + .5));
  let over = '';
  if (markOp > 0) {
    const aC = accent('structure');
    over += `<path d="M${f1(A0[0])} ${f1(A0[1])}L${f1(A1[0])} ${f1(A1[1])}" stroke="${aC}" stroke-width="${f1(1.6 * SW)}" stroke-dasharray="${12 * SW} ${4 * SW} ${2 * SW} ${4 * SW}" opacity="${markOp.toFixed(3)}"/>`;
    const dv = K.unit2([A0[0] - A1[0], A0[1] - A1[1]]);
    over += K.monoText(A0[0] + dv[0] * 16, A0[1] + dv[1] * 16 + 6, 'A', 18, aC, { anchor: 'middle', op: markOp, noReg: true }) + K.monoText(A1[0] - dv[0] * 16, A1[1] - dv[1] * 16 + 6, 'A', 18, aC, { anchor: 'middle', op: markOp, noReg: true });
  }
  const hp = scr(c, add(HUB, [0, 0, -14]));
  over += K.FR.vertical ? K.tagItem(b, 'slow', t, K.FR.safe.x1 - 6, K.FR.safe.y1 - 40, 'end') : K.tagItem(b, 'slow', t, hp[0] - 70, hp[1] + 4, 'end');
  // 16:9: the bubble sits high on the right and the caption goes under it (34 px captions need the room)
  const bc = A([1420, 428], [560, 1000]), R2 = A(255, 320), sc = A(.86, 1);
  const overTop = K.bubble({ src: sp, r1: 30, c: bc, r2: R2, acc: accent('structure'), chip: b.txt('secA'), chipA: A(-1.92, -2.45), chipOp: b.op('secA', t), chipId: 'secA', inner: () => sectionAA(bc, b, t, sc) }, tb - .15, leave);
  return { level: 'L1', cam: c, ws, over, overTop, pay: { pts: [sp, scr(c, HUB)], dx: 120 },
    cap: A(capH([bc[0], bc[1] + R2 - 50], 'down', { gap: 92, shift: -30 }), capV([bc[0], bc[1] - R2], 'top')) };
}

const world: K.World = { slug: 'wind-turbine', title: 'How a wind turbine makes *electricity*', number: '01', beats, draw, setup };
export default world;
