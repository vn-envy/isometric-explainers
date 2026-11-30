/* World W1 (levels L1 + L2, one coordinate system, 1 unit ~ 1 m for ground objects; the gap to orbit is NOT TO
 * SCALE and crossed by one scale break). Handedness: u = East, v = South, w = Up. isogen's P() draws +u lower-right
 * and +v lower-left, which shows a left-handed triple as right-handed, so (E, S, Up) renders un-mirrored and the
 * viewer looks from the SOUTH-EAST, above. North is screen upper-right, East lower-right.
 * Every dish on the tile (the 9 m uplink dish and the rooftop dishes) aims along one direction AIM: azimuth 214 deg
 * (SSW), elevation 45 deg, Atlanta to the 105 W slot. Seen from the south-east that aim leans up-left, in a vertical
 * plane that faces the viewer, so beams read side-on. The satellite sits on the uplink dish's aim line beyond a scale
 * break; its interior (the transponder chain) exists only at L2 (cut open, LOD).
 * Colours are roles: structure (buildings, dishes, the satellite), ground (the tile), signal (all radio), power. */
import * as K from '../../kit/src';
import type { V3, Cam, Shape } from '../../kit/src';
const { P, poly, line, box, cyl, add, sub, mul, unit, dot3, cross, proj, tone, ringPts, cylAxis, convex, plate3, tube, visibleArc, VIEW, scr, clamp, seg, lerp, lerp3, SW, col, live, page } = K;
const path = K.path, DASH = K.DASH;

export const HALF = 55, T1 = 10, CROWN = 2.2;
export const wTop = (u: number, v: number) => -CROWN * ((u / HALF) ** 2 + (v / HALF) ** 2) / 2;
const rad = (d: number) => d * Math.PI / 180;
export const AZ = 214, EL = 45;
/** horizontal unit vector for a compass azimuth (deg from north, clockwise): u = sin az (east), v = -cos az (south) */
export const azDir = (az: number): V3 => [Math.sin(rad(az)), -Math.cos(rad(az)), 0];
export const HAZ = azDir(AZ);
export const elv = (deg: number): V3 => [HAZ[0] * Math.cos(rad(deg)), HAZ[1] * Math.cos(rad(deg)), Math.sin(rad(deg))];
export const AIM = elv(EL);                                        // every dish's beam direction
export const FACE = elv(EL - 22);                                  // offset dish: face normal ~22 deg below its beam
export const NORTH: V3 = [0, -1, 0], EAST: V3 = [1, 0, 0];

/* ---------- placement ---------- */
export const TP: V3 = [20, -44, 0];                               // uplink (teleport) pad centre
const DISH_R = 4.5, DISH_FL = 3.15;                                // 9 m dish, f/D 0.35
export const DISH_C: V3 = [TP[0], TP[1], 7.6];                     // rim centre
export const dishVertex = (): V3 => sub(DISH_C, mul(AIM, DISH_R * DISH_R / (4 * DISH_FL)));
export const dishFeed = (): V3 => add(dishVertex(), mul(AIM, DISH_FL));
export const D_UP = 108;                                           // drawn length of the uplink path (break inside)
export type House = { u: number; v: number; d: number; hero?: boolean };
export const HOUSES: House[] = [
  { u: 20, v: -6, d: 2.4 }, { u: 36, v: -4, d: 2.4 }, { u: 22, v: 14, d: 2.4 }, { u: 42, v: 16, d: 2.4, hero: true }, { u: 28, v: 32, d: 2.4 },
];
export const HERO = HOUSES.find(h => h.hero)!;
export const FC: V3 = [31, 12, 0];                                  // centre of the town (the downlink aims here)
const HW = 7, HD = 8, HH = 4.2, RH = 2.6;
/* satellite local frame (bus 2.4 x 2.4 x 2.8 m drawn x3: NOT TO SCALE) */
export const SB = 3.6, SH = 8.4;
const RX_LOCAL: V3 = [SB + 2.2, -1.0, 1.9];
export const RX_C: V3 = add(dishFeed(), mul(AIM, D_UP));
export const SAT: V3 = sub(RX_C, RX_LOCAL);
export const L = (q: V3): V3 => add(SAT, q);
export const TX_C: V3 = L([0.8, SB + 1.6, -1.7]);
export const RX_R = 2.2, TX_R = 2.1, SAT_F = 1.9;
export const BREAK_D = 56;
/* Every radio signal is violet (the signal role). Uplink and downlink differ only by form: arc spacing in the true
 * frequency ratio (14.0 / 11.7 GHz: uplink arcs 1.2x tighter), beam width (narrow column vs wide fan) and label. */
export const SP_UP = 6.5, SP_DN = 6.5 * 14.0 / 11.7;

/* ---------- builders ---------- */
export function slab(): Shape[] {
  const h = HALF, n = 28, bot = -T1 - CROWN, out: Shape[] = [];
  const edge = (a: number[], b: number[]) => Array.from({ length: n + 1 }, (_, i) => { const u = lerp(a[0], b[0], i / n), v = lerp(a[1], b[1], i / n); return [u, v, wTop(u, v)] as V3; });
  const eR = edge([h, -h], [h, h]), eL = edge([h, h], [-h, h]), eB = edge([-h, -h], [h, -h]), eF = edge([-h, h], [-h, -h]);
  out.push(poly(eR.map(proj).concat([P(h, h, bot), P(h, -h, bot)]), 'shade'));
  out.push(poly(eL.map(proj).concat([P(-h, h, bot), P(h, h, bot)]), 'mid'));
  out.push(poly(eB.concat(eR.slice(1), eL.slice(1), eF.slice(1)).map(proj), 'mid'));
  out.push(line(eR.concat(eL.slice(1)).map(q => proj([q[0], q[1], q[2] - 3.0])), 'stroke', 1.1));
  return out;
}
export function house(hs: House): Shape[] {
  const u0 = hs.u - HW / 2, v0 = hs.v - HD / 2, w0 = wTop(hs.u, hs.v) - .3, u1 = u0 + HW, v1 = v0 + HD, vm = hs.v, e = w0 + HH, r = e + RH;
  return [
    ...box(u0, v0, w0, HW, HD, HH, { top: 'face' }),
    poly([P(u0, v0, e), P(u1, v0, e), P(u1, vm, r), P(u0, vm, r)], 'face'),
    poly([P(u0, v1, e), P(u1, v1, e), P(u1, vm, r), P(u0, vm, r)], 'face'),
    poly([P(u1, v0, e), P(u1, v1, e), P(u1, vm, r)], 'shade'),
  ];
}
export const roofMount = (hs: House): V3 => [hs.u - 1.0, hs.v + 2.0, wTop(hs.u, hs.v) - .3 + HH + RH * .5];
/** offset home dish: an elliptical plate on a mast whose face sits ~22 deg below its beam; LNB on an arm below */
export function homeDish(base: V3, D: number, k: number): { shapes: Shape[]; centre: V3; lnb: V3; e1: V3; e2: V3 } {
  const n = FACE, mast = 1.0 + D * .2, c: V3 = add(base, [0, 0, mast + D * .5]);
  const e1 = unit(cross(n, [0, 0, 1])), e2 = unit(cross(e1, n));
  const prof: [number, number][] = Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2; return [D / 2 * Math.cos(t), D / 2 * 1.1 * Math.sin(t)]; });
  const lnb = add(add(c, mul(n, D * .62)), mul(e2, -D * .55));
  const sh: Shape[] = [];
  sh.push(...tube([base, add(base, [0, 0, mast]), add(c, mul(n, -D * .12))], Math.max(1.6, D * k * .07), 'shade', 1));
  sh.push(...plate3(prof, c, e1, e2, D * .07, 'mid'));
  if (D * k > 18) sh.push(...tube([add(c, mul(e2, -D * .53)), lnb], Math.max(1.4, D * k * .045), 'shade', 1), ...cylAxis(add(lnb, mul(n, D * .1)), add(lnb, mul(n, -D * .1)), D * .09));
  return { shapes: sh, centre: c, lnb, e1, e2 };
}
/** prime-focus paraboloid: rim centre C, axis a (out of the concave side), radius R, focal length f */
export function paraDish(C: V3, a: V3, R: number, f: number, o: { struts?: boolean; feed?: boolean; fill?: string } = {}) {
  const dd = R * R / (4 * f), V = sub(C, mul(a, dd)), F = add(V, mul(a, f));
  const rings: V3[] = [];
  for (let i = 1; i <= 4; i++) { const r = R * i / 4; rings.push(...ringPts(sub(C, mul(a, dd - r * r / (4 * f))), a, r, 40)); }
  const rim = ringPts(C, a, R, 48), concave = dot3(a, VIEW) > 0;
  const th = R * .07, back = rings.concat([V]).map(q => sub(q, mul(a, th)));
  const shell = convex(rings.concat([V]).concat(back), concave ? 'shade' : tone(mul(a, -1)) === 'face' ? 'face' : 'mid');
  const sh: Shape[] = [shell];
  if (concave) sh.push(poly(rim.map(proj), o.fill || 'face'));
  const front: Shape[] = [];
  if (o.struts !== false) [0, 16, 32].forEach(i => front.push(line([proj(rim[i]), proj(F)], 'stroke', 1.1)));
  if (o.feed !== false) front.push(...cylAxis(sub(F, mul(a, R * .16)), add(F, mul(a, R * .05)), R * .1));
  return { back: sh, front, F, V, rim, concave };
}
export function rxAxis(): V3 { return unit(sub(dishFeed(), RX_C)); }
export function txAxis(): V3 { return unit(sub(FC, TX_C)); }
/** solar wing along v (north-south); the cell plane is horizontal (sun-tracking about the N-S axis) */
export function satWing(sign: number): Shape[] {
  const sh: Shape[] = [], w = 7.4;
  sh.push(...cylAxis(L([0, sign * SB, w]), L([0, sign * (SB + 2.4), w]), .32));
  for (let i = 0; i < 3; i++) {
    const v0 = SB + 2.4 + i * 5.3, v1 = v0 + 4.8;
    const pr: [number, number][] = [[-2.7, sign * v0], [2.7, sign * v0], [2.7, sign * v1], [-2.7, sign * v1]];
    sh.push(...plate3(pr, L([0, 0, w]), [1, 0, 0], [0, 1, 0], .25, 'ink'));
    sh.push(line([P(...L([-2.7, sign * (v0 + 2.4), w])), P(...L([2.7, sign * (v0 + 2.4), w]))], 'mid', 1.1));
    sh.push(line([P(...L([0, sign * v0, w])), P(...L([0, sign * v1, w]))], 'mid', 1.1));
  }
  return sh;
}
export function satReflectors() {
  const rx = paraDish(RX_C, rxAxis(), RX_R, SAT_F), tx = paraDish(TX_C, txAxis(), TX_R, SAT_F);
  const armRx = tube([add(rx.V, mul(rxAxis(), -.2)), L([SB, -1.0, 2.6])], 2.2, 'shade', 1);
  const armTx = tube([add(tx.V, mul(txAxis(), -.2)), L([0.8, SB - .4, 0])], 2.2, 'shade', 1);
  const wgRx = tube([rx.F, L([SB - .4, -2.2, 0])], 2.6, 'mid', 1), wgTx = tube([tx.F, L([2.8, 2.2, 0])], 2.6, 'mid', 1);
  return { rx, tx, armRx, armTx, wgRx, wgTx };
}
/* interior chain, local coords on the deck (floor top at w = .35) */
export const CH = {
  ifC: [2.0, -2.2] as number[], lna: [0.2, -2.2] as number[], mix: [-1.6, -2.2] as number[], lo: [-1.6, -.4] as number[],
  of: [-2.5, .5] as number[], twtA: [-2.0, 2.2, .85] as V3, twtB: [2.0, 2.2, .85] as V3,
};
export function chainPath(): V3[] {
  const z = .75;
  return [L([SB + .2, -2.2, z]), L([CH.ifC[0] + .7, -2.2, z]), L([CH.ifC[0] - .7, -2.2, z]), L([CH.lna[0] + .55, -2.2, z]), L([CH.lna[0] - .55, -2.2, z]),
    L([CH.mix[0], -2.2, z]), L([-2.5, -2.2, z]), L([-2.5, CH.of[1] - .7, z]), L([-2.5, CH.of[1] + .7, z]), L([-2.5, 2.2, z]), L([-2.0, 2.2, z]),
    L([2.0, 2.2, z]), L([2.8, 2.2, z]), L([2.8, 2.2, 0])];
}
function comb(lu: number, lv: number, du: number, dv: number, alongU: boolean): Shape[] {
  const z = .35, h = .7, B = (u: number, v: number, w: number, a: number, b: number, c: number) => box(...L([u, v, w]), a, b, c, { top: 'face' });
  const sh: Shape[] = [...B(lu - du / 2, lv - dv / 2, z, du, dv, h)];
  for (let i = 0; i < 4; i++) {
    const f = -0.5 + (i + .5) / 4;
    if (alongU) sh.push(...B(lu + f * du - .08, lv - dv / 2 + .12, z + h, .16, dv - .24, .32));
    else sh.push(...B(lu - du / 2 + .12, lv + f * dv - .08, z + h, du - .24, .16, .32));
  }
  return sh;
}
export type PartState = 'ghost' | 'normal' | 'lit';
export type ChainState = { ifl: PartState; lna: PartState; mix: PartState; lo: PartState; of: PartState; twt: PartState; loPulse?: number; open: number; lid: number; power?: boolean };
export const chainState = (o: Partial<ChainState>): ChainState => ({ ifl: 'ghost', lna: 'ghost', mix: 'ghost', lo: 'ghost', of: 'ghost', twt: 'ghost', open: 1, lid: 1, ...o });
/** L2 bus, opened by a horizontal section sweep: the cutting plane runs down from the roof (dashed accent outline),
 * leaving far walls 1.5 high and near walls as a 0.55 sill; the removed shell stays as a ghost outline. */
export function satBusL2(cam: Cam, st: ChainState, acc: string): string {
  const t = .3, x0 = -SB, y0 = -SB, w = SB * 2, open = st.open;
  const Lb = (u: number, v: number, z: number, du: number, dv: number, dz: number) => box(...L([u, v, z]), du, dv, dz, { top: 'face' });
  const hFar = lerp(SH, 1.5, open), hNear = lerp(SH, .55, open);
  let out = '';
  if (open > .001) out += K.em(K.ghost(Lb(x0, y0, 0, w, w, SH)), cam, 'structure', 'normal', { op: .5 * seg(open, .2, 1) });
  out += K.em([...Lb(x0, y0, 0, w, w, .35), ...Lb(x0, y0, 0, t, w, hFar), ...Lb(x0 + t, y0, 0, w - t, t, hFar)], cam, 'structure');
  out += K.em(tube(chainPath().slice(0, -1), Math.max(2.4, cam.k * .16), 'mid', 1.2), cam, 'structure');
  if (open > .5) out += K.em(tube([L([0, SB - t, 5.4]), L([0, SB - .6, 5.0]), L([0, SB - .6, 1.0]), L([.3, 2.75, .85])], Math.max(2.4, cam.k * .12), 'shade', 1.1), cam, st.power ? 'power' : 'structure');
  const part = (sh: Shape[], s: PartState) => s === 'ghost' ? K.em(K.ghost(sh), cam, 'structure', 'normal', { op: .7 }) : K.em(sh, cam, 'structure', s === 'lit' ? 'lit' : 'normal');
  out += part(comb(CH.ifC[0], CH.ifC[1], 1.4, .9, true), st.ifl);
  out += part(Lb(CH.lna[0] - .55, CH.lna[1] - .5, .35, 1.1, 1.0, .95), st.lna);
  const lo = L([CH.lo[0], CH.lo[1], .35]);
  out += part([cyl(lo[0], lo[1], lo[2], .45, 1.1)], st.lo);
  if (st.loPulse !== undefined && st.loPulse > 0 && st.lo !== 'ghost') {
    const pr = .5 + st.loPulse * 1.3;
    out += K.em([{ t: 'ring', c: P(lo[0], lo[1], lo[2] + 1.1), rx: 1.2247 * pr, ry: .7071 * pr, stroke: 'detail', w: 2.2 }], cam, 'signal', 'normal', { op: 1 - st.loPulse });
  }
  out += part(tube([L([CH.lo[0], CH.lo[1] - .45, .8]), L([CH.mix[0], CH.mix[1] + .5, .8])], Math.max(1.8, cam.k * .08), 'shade', 1), st.lo === 'ghost' ? 'ghost' : 'normal');
  const mx = L([CH.mix[0], CH.mix[1], .35]);
  out += part([cyl(mx[0], mx[1], mx[2], .55, .85)], st.mix);
  out += part(comb(CH.of[0], CH.of[1], .9, 1.4, false), st.of);
  const ta = L(CH.twtA), tb = L(CH.twtB);
  out += part([...cylAxis(ta, tb, .33), ...cylAxis(sub(tb, [.9, 0, 0]), tb, .5)], st.twt);
  if (st.twt !== 'ghost') {
    const bands: string[] = [];
    for (let i = 0; i < 7; i++) { const p = visibleArc(lerp3(ta, tb, .12 + i * .075), [1, 0, 0], .34); if (p.length) bands.push(K.pth(p.map(q => scrP(cam, q)))); }
    out += `<path d="${bands.join('')}" fill="none" stroke="${col('structure', 'detail', st.twt === 'lit' ? 'lit' : 'normal')}" stroke-width="${(1.2 * SW).toFixed(2)}"/>`;
  }
  out += K.em([...Lb(SB - t, y0 + t, 0, t, w - t, hNear), ...Lb(x0, SB - t, 0, w - t, t, hNear)], cam, 'structure');
  if (open > .02 && open < .98) {
    const z = hFar, ring = [L([x0, y0, z]), L([SB, y0, z]), L([SB, SB, z]), L([x0, SB, z])].map(q => scr(cam, q));
    out += path(ring, acc, 1.4 * SW, { close: true, dash: DASH });
  }
  const lid = st.lid, lz = SH - .35 + lid * 4;
  if (lid < .999) out += K.em(Lb(x0, y0, lz, w, w, .35), cam, 'structure', 'normal', { op: 1 - lid });
  return out;
}
const scrP = (cam: Cam, p: number[]) => { const pf = proj(cam.f); return [cam.sx + cam.k * (p[0] - pf[0]), cam.sy + cam.k * (p[1] - pf[1])]; };
export function satBusL1(): Shape[] { return box(...L([-SB, -SB, 0]), SB * 2, SB * 2, SH, { top: 'face' }); }
/** uplink station: pad, small control building, amplifier cabinet, 9 m dish on a pedestal, aimed along AIM */
export function teleport() {
  const g = (u: number, v: number) => wTop(u, v) - .2;
  const dish = paraDish(DISH_C, AIM, DISH_R, DISH_FL);
  const ped: Shape[] = [cyl(TP[0], TP[1], g(TP[0], TP[1]), 1.1, 3.6), ...cylAxis([TP[0], TP[1], g(TP[0], TP[1]) + 3.4], sub(dish.V, mul(AIM, .3)), .55)];
  const bld = box(TP[0] + 6, TP[1] + 2, g(TP[0] + 9, TP[1] + 5), 7, 6, 3.6, { top: 'face' });
  const cab = box(TP[0] - 7, TP[1] + 1, g(TP[0] - 6, TP[1] + 2), 2.4, 1.8, 2.6, { top: 'face' });
  const cable = tube([[TP[0] - 4.6, TP[1] + 1.9, g(TP[0] - 4.6, TP[1] + 2) + .8], [TP[0] - 1.1, TP[1] + .4, g(TP[0], TP[1]) + .8]], 1.6, 'shade', 1);
  return { dish, ped, bld, cab, cable };
}

/* ---------- the composer: tile, station, town, satellite and the phenomena, in painter's order ---------- */
export type Beam = { op: number; phase: number; packet?: [number, number] };
export type W1O = {
  t: number; up?: Beam; dn?: Beam; brk?: number; brkLabel?: string; brkId?: string; brkLabelOp?: number;
  lock?: (h: House) => number;
  cabLit?: boolean; dishLit?: boolean; satLit?: boolean; wingsLit?: boolean; heroLit?: boolean;
  sat?: { lod: 'L1' } | { lod: 'L2'; st: ChainState; acc: string };
  satGhostExt?: boolean; dnCone?: number; upCone?: number; rxIn?: Beam; txOut?: Beam;
  extraGround?: (cam: Cam) => string; extraFront?: (cam: Cam) => string; extraSky?: (cam: Cam) => string; noTile?: boolean;
};
export const upSrc = () => dishFeed();
export const upLen = () => D_UP - 2.6;
export const dnSrc = () => satReflectors().tx.F;
export const dnAxis = () => unit(sub(FC, dnSrc()));
export const dnLen = () => Math.hypot(...sub(FC, dnSrc()));
/** uplink beam width (m, drawn): a 9 m column below the break (near field), spreading above it */
export const upWidth = (d: number) => d < BREAK_D ? 9 : lerp(9, 24, clamp((d - BREAK_D) / (D_UP - BREAK_D), 0, 1));
export const DN_HALF = .3;
export function upBeam(cam: Cam, b: Beam, o: { cone?: number } = {}) {
  const src = upSrc(), a = AIM, p = unit(cross(a, VIEW)), len = upLen(), sigD = live('signal'), sigSh = col('signal', 'shade');
  let s = '';
  const first = Math.ceil((1.5 - b.phase) / SP_UP), last = Math.floor((len - b.phase) / SP_UP);
  for (let i = first; i <= last; i++) {
    const d = b.phase + i * SP_UP;
    if (Math.abs(d - BREAK_D) < 3.2) continue;
    if (b.packet && (d < b.packet[0] || d > b.packet[1])) continue;
    let op = b.op * seg(d, 1.5, 1.5 + SP_UP) * (1 - seg(d, len - 6, len));
    if (b.packet) op *= Math.max(.25, 1 - .13 * Math.round((b.packet[1] - d) / SP_UP));
    if (op <= .01) continue;
    const wd = upWidth(d), Rc = wd * 2.2, pts: number[][] = [];
    for (let j = 0; j <= 16; j++) { const sx = -wd / 2 + wd * j / 16; pts.push(scr(cam, add(src, add(mul(a, d - sx * sx / (2 * Rc)), mul(p, sx))))); }
    s += path(pts, sigD, 2.2 * SW, { op });
  }
  const co = o.cone ?? 0;
  if (co > 0) for (const sg of [-1, 1]) {
    const seg2 = (d0: number, d1: number) => [scr(cam, add(src, add(mul(a, d0), mul(p, sg * upWidth(d0) / 2)))), scr(cam, add(src, add(mul(a, d1), mul(p, sg * upWidth(d1 - .01) / 2))))];
    s += path(seg2(0, BREAK_D - 3.2), sigSh, 1.4 * SW, { dash: DASH, op: co }) + path(seg2(BREAK_D + 3.2, len), sigSh, 1.4 * SW, { dash: DASH, op: co });
  }
  return s;
}
/** the scale break on the uplink path (two strokes across the column) and its distance label */
export function upBreak(cam: Cam, op: number, label: string, labOp: number, id: string) {
  if (op <= 0) return '';
  const src = upSrc(), m = scr(cam, add(src, mul(AIM, BREAK_D))), m2 = scr(cam, add(src, mul(AIM, BREAK_D + 1)));
  const half = Math.max(13, 9 * cam.k * .6);
  const nrm = [-(m2[1] - m[1]), m2[0] - m[0]], nl = Math.hypot(nrm[0], nrm[1]) || 1;
  const lx = m[0] + nrm[0] / nl * (half + 18), ly = m[1] + nrm[1] / nl * (half + 18);
  return `<g opacity="${op.toFixed(3)}">${K.scaleBreak(m, [m2[0] - m[0], m2[1] - m[1]], half)}</g>` + K.note(lx, ly + 6, label, labOp, nrm[0] / nl > 0 ? 'start' : 'end', undefined, id);
}
const skyFade = (q: V3) => clamp((q[2] - 9) / 9, 0, 1);
export function drawW1(cam: Cam, o: W1O): string {
  K.setLOD(cam.k);
  let g = '';
  const k = cam.k, sigD = live('signal');
  if (!o.noTile) g += K.em(slab(), cam, 'ground');
  if (o.extraGround) g += o.extraGround(cam);
  if (o.dn && o.dn.op > 0) {
    const src = dnSrc(), ax = dnAxis(), len = dnLen() - 2;
    if (o.dnCone && o.dnCone > 0) g += K.cone(cam, src, ax, DN_HALF, 2.5, len * .78, 'signal', o.dnCone * o.dn.op);
    g += K.waveArcs(cam, src, ax, DN_HALF, SP_DN, o.dn.phase, 2.5, len, sigD, { op: o.dn.op, packet: o.dn.packet, clipW: skyFade, fadeOut: 4 });
  }
  const items: { d: number; svg: () => string }[] = [];
  const tp = teleport();
  items.push({ d: TP[0] + 9 + TP[1] + 5, svg: () => K.em(tp.bld, cam, 'structure') });
  items.push({ d: TP[0] - 6 + TP[1] + 2, svg: () => K.em(tp.cab, cam, 'structure', o.cabLit ? 'lit' : 'normal') + K.em(tp.cable, cam, 'structure') });
  items.push({ d: TP[0] + TP[1] + 2, svg: () => K.em(tp.ped, cam, 'structure') + K.em(tp.dish.back, cam, 'structure', o.dishLit ? 'lit' : 'normal') + K.em(tp.dish.front, cam, 'structure') });
  for (const hs of HOUSES) {
    items.push({ d: hs.u + hs.v, svg: () => {
      let s = K.em(house(hs), cam, 'structure', o.heroLit && hs.hero ? 'lit' : 'normal');
      const dsh = homeDish(roofMount(hs), hs.d, k);
      s += K.em(dsh.shapes, cam, 'structure');
      const lk = o.lock ? o.lock(hs) : 0;
      if (lk > 0) {
        const c = scr(cam, dsh.centre), r = Math.max(4, hs.d * k * .14), GO = col('structure', 'go');
        s += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${r.toFixed(1)}" fill="${GO}" stroke="${page().surface}" stroke-width="1.2" opacity="${clamp(lk * 3, 0, 1).toFixed(3)}"/>`;
        if (lk < 1) s += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${(r + 4 + 22 * lk).toFixed(1)}" fill="none" stroke="${GO}" stroke-width="${(2.2 * SW).toFixed(2)}" opacity="${(1 - lk).toFixed(3)}"/>`;
      }
      return s; } });
  }
  items.sort((a, b) => a.d - b.d).forEach(it => g += it.svg());
  if (o.extraFront) g += o.extraFront(cam);
  if (o.up && o.up.op > 0) g += upBeam(cam, o.up, { cone: o.upCone });
  if (o.brk && o.brk > 0) g += upBreak(cam, o.brk, o.brkLabel || '~37 400 km', o.brkLabelOp ?? o.brk, o.brkId || 'brk');
  if (o.extraSky) g += o.extraSky(cam);
  g += satellite(cam, o);
  return g;
}
function satellite(cam: Cam, o: W1O): string {
  const lod = o.sat?.lod || 'L1';
  let s = '';
  const R = satReflectors(), gx = !!o.satGhostExt, sigD = live('signal');
  const E = (sh: any[], state = 'normal') => gx ? K.em(K.ghost(sh), cam, 'structure', 'normal', { op: .55 }) : K.em(sh, cam, 'structure', state);
  s += E(satWing(-1), o.wingsLit ? 'lit' : 'normal');
  if (lod === 'L1') s += K.em(satBusL1(), cam, 'structure', o.satLit ? 'lit' : 'normal');
  else { const q = o.sat as any; s += satBusL2(cam, q.st, q.acc); }
  s += E([...R.armRx, ...R.wgRx]) + E(R.rx.back) + E(R.rx.front);
  s += E(satWing(1), o.wingsLit ? 'lit' : 'normal');
  s += E([...R.armTx, ...R.wgTx]) + E(R.tx.back) + E(R.tx.front);
  if (o.rxIn && o.rxIn.op > 0) {
    const ax = rxAxis(), far = add(RX_C, mul(ax, 30));
    s += K.waveArcs(cam, far, mul(ax, -1), .07, SP_UP * .5, o.rxIn.phase, 10, 29, sigD, { op: o.rxIn.op, fadeIn: 5, fadeOut: 3, width: 5 });
  }
  if (o.txOut && o.txOut.op > 0) s += K.waveArcs(cam, R.tx.F, txAxis(), DN_HALF, SP_DN * .5, o.txOut.phase, 1.5, 34, sigD, { op: o.txOut.op, packet: o.txOut.packet, fadeOut: 8 });
  return s;
}
/** dotted aim line from a dish: a direction, not a signal */
export function aimLine(cam: Cam, hs: House, len: number, op: number, colr?: string) {
  const d = homeDish(roofMount(hs), hs.d, cam.k), a = scr(cam, d.centre), b = scr(cam, add(d.centre, mul(AIM, len)));
  return path([a, b], colr || page().muted, 2, { dash: '0.1 6', op });
}
/** signal path through the payload: Rx feed -> chain -> Tx feed, and the fractions where each stage sits */
export const SIGP = (() => {
  const R = satReflectors(), c = chainPath();
  const pts: V3[] = [R.rx.F, L([SB - .4, -2.2, 0]), L([SB - .4, -2.2, .75]), ...c.slice(1), R.tx.F];
  const frac = (q: V3) => { let best = 0, bd = 1e9; for (let i = 0; i <= 600; i++) { const p = K.along(pts, i / 600); const d = Math.hypot(...sub(p, q)); if (d < bd) { bd = d; best = i / 600; } } return best; };
  return { pts, IN: frac(L([SB - .2, -2.2, .75])), IF: frac(L([CH.ifC[0], -2.2, .75])), LNA: frac(L([CH.lna[0], -2.2, .75])), MIX: frac(L([CH.mix[0], -2.2, .75])), OF: frac(L([-2.5, CH.of[1], .75])), TWTA: frac(L(CH.twtA)), TWTB: frac(L(CH.twtB)) };
})();
export const sigAt = (f: number) => K.along(SIGP.pts, f);
