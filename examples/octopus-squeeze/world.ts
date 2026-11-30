/* How an octopus squeezes through a tiny hole: ONE world, opened in place, and its beat library (SCHEMATIC, NOT TO
 * SCALE). Level L1: two clear ACRYLIC BOXES joined by a PARTITION with a round HOLE, and an OCTOPUS in the left box: a
 * soft MANTLE, a HEAD with two eyes, and eight ARMS drawn as tapering curves. Its only hard parts (a BEAK and a CARTILAGE
 * CASE round the brain) glow inside the head when named. A magnifier opens an arm as a muscular hydrostat (thinner
 * means longer, the volume kept). The escape runs in steps: one arm probes the hole, more arms thread through and grip
 * the wall with their suckers, then the body squeezes through (squashed thinner and longer to fit); with a narrower
 * hole, all the arms go first and the body follows as a step of its own. Every motion is a pure function of the beat
 * clock; every number on screen is an item's or a caption's text (script.md sources each). */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, page } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];

/* ================= the world (units: schematic) ================= */
const BX = 3.2, BV = 1.2, BH = 2.2;                    // each box: length along u, half-depth, height
const HC: V3 = [0, 0, 1.05];                           // the hole's centre in the partition (u = 0)
const RW = .42, RN = .2;                               // the hole's radius: wide (wider than the eye gap) and narrow
const EG = .5;                                         // the gap between the eyes
const MA = .58, MB = .46, HR = .32;                    // the mantle's half-length and half-width, the head's radius
// the octopus starts in the NEAR box (u > 0) and squeezes through into the far one (u < 0), head first
const REST: V3 = [1.75, .05, .5];
const PASS: V3 = [-1.75, .05, .55];
type WS = { lit?: string; litK?: number; rh?: number; hard?: number; eyes?: number };

const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** the mantle's path through the hole: s = 0 resting, .5 in the hole, 1 through */
function bodyAt(s: number): V3 {
  const k = clamp(s), h = k + .1 * Math.sin(2 * Math.PI * k), u = lerp(REST[0], PASS[0], h);   // slowest at the hole
  if (u >= 0) { const q = Math.sin((1 - u / REST[0]) * Math.PI / 2); return [u, lerp(REST[1], 0, q), lerp(REST[2], HC[2], q)]; }
  const q = u / PASS[0]; return [u, lerp(0, PASS[1], q), lerp(HC[2], PASS[2], 1 - Math.cos(q * Math.PI / 2))];
}
/** the mantle's shape: thinner and longer near the hole (its volume kept) */
function mantleOf(s: number, off: V3, rh: number) {
  const body = add(bodyAt(s), off), near = inOut(clamp(1 - Math.abs(body[0]) / 1.4)), bwW = Math.min(MB, rh * .82), baW = Math.min(MA * Math.pow(MB / bwW, 2), MA * 2.1);
  return { body, bw: lerp(MB, bwW, near), ba: lerp(MA, baW, near) };
}
/** the head sits on the mantle's front tip (towards -u), a little higher, so the two always touch on screen */
function headOf(s: number, off: V3, rh = RW): V3 {
  const { body, ba } = mantleOf(s, off, rh), dw = bodyAt(Math.min(s + .12, 1))[2] + .08 + off[2] - body[2];
  const D = ba * 1.12 + HR * .5, L = (-dw + Math.sqrt(Math.max(0, 4 * D * D - 3 * dw * dw))) / 2;
  return [body[0] - L, body[1], body[2] + dw];
}

/* ================= the octopus's pose, per beat ================= */
// p: each arm's way through the hole (0 resting, 1 through); s: the body's way through; off: where it sits; op: fade
type Pose = { p: number[]; s: number; rh: number; off: V3; op: number };
const P0 = (): number[] => [0, 0, 0, 0, 0, 0, 0, 0];
const Z: V3 = [0, 0, 0];
let TL: Timeline | null = null;
const holePt = (i: number, rh: number): V3 => { const phi = (i / 8) * Math.PI * 2 + .3; return [0, .55 * rh * Math.cos(phi), HC[2] + .55 * rh * Math.sin(phi)]; };
/** an arm's waypoints: from its root on the head, through the hole if it crosses the wall, to its tip */
function armPts(i: number, ps: Pose, t: number, rh: number): V3[] {
  const s = ps.s, p = ps.p[i], head = headOf(s, ps.off, rh);
  const phi = (i / 8) * Math.PI * 2 + .3, root: V3 = [head[0] + .08, head[1] + .2 * Math.cos(phi), head[2] - .12 + .14 * Math.sin(phi)];
  const tk = TL && TL.beats.length ? clamp((TL.beats[0].a - t) / 1.5) : 0;
  // resting: splayed on the near floor round the body, swaying
  const psi = (-150 + i * 300 / 7) * Math.PI / 180 + (.2 + .35 * tk) * Math.sin(t * (.9 + .9 * tk) + i * 1.7), reach = .92 + .18 * Math.sin(t * .7 + i * 2.3);
  const restT: V3 = [root[0] - reach * Math.cos(psi) * .2 + reach * .55 * Math.abs(Math.sin(psi)) * .3 + .35, root[1] + reach * Math.sin(psi) * .95, .05];
  const restM: V3 = [(root[0] + restT[0]) / 2 + .1, (root[1] + restT[1]) / 2, .3 + .14 * Math.sin(t * 1.1 + i * .9)];
  // through: two arms grip the far face of the wall round the hole (suckers), the others lie on the far floor
  const g = i % 4 === 1, a = i * 1.1, hp = holePt(i, rh);
  const thrT: V3 = g ? [-.07, .52 * Math.cos(a) + .04 * Math.sin(t * 1.3 + i), HC[2] + .46 * Math.sin(a)] : [-1.0 - .35 * Math.cos(a + t * .5), .7 * Math.sin(a), .05];
  const near: V3 = [.32, hp[1] * 1.2, hp[2] - .05], far: V3 = [-.3, hp[1] * 1.1, hp[2] - .05];
  if (p <= 0) return [root, restM, restT];
  if (p < .5) { const k = inOut(p * 2); return [root, lerp3(restM, near, k), lerp3(restT, add(hp, [.02, 0, 0]), k)]; }
  const k = inOut((p - .5) * 2), T = lerp3(far, thrT, k);
  if (root[0] > .02) return [root, near, hp, far, T];
  // the body is through too: the arm runs from the head straight to its tip on the far side
  return [root, lerp3(root, T, .5), T];
}
/** Catmull-Rom through the waypoints */
function spline(P: V3[], n = 18): V3[] {
  if (P.length < 3) return P;
  if (P.length === 3) { const out: V3[] = []; for (let k = 0; k <= n; k++) { const u = k / n, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; out.push([a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1], a * P[0][2] + b * P[1][2] + c * P[2][2]]); } return out; }
  const out: V3[] = [], m = Math.ceil(n / (P.length - 1));
  for (let j = 0; j < P.length - 1; j++) {
    const p0 = P[Math.max(0, j - 1)], p1 = P[j], p2 = P[j + 1], p3 = P[Math.min(P.length - 1, j + 2)];
    for (let k = 0; k < m; k++) { const u = k / m, u2 = u * u, u3 = u2 * u; out.push([0, 1, 2].map(d => .5 * ((2 * p1[d]) + (-p0[d] + p2[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * u3)) as V3); }
  }
  out.push(P[P.length - 1]);
  return out;
}

/* ================= drawing ================= */
function glassBox(c: Cam, u0: number, op = 1) {
  return K.em(K.box(u0, -BV, 0, BX, 2 * BV, BH, { top: 'face' }), c, 'water', 'lit', { op: .1 * op }) + K.em(K.glass(K.box(u0, -BV, 0, BX, 2 * BV, BH, { top: 'face' })), c, 'water', 'normal', { op });
}
/** the partition: a frosted plate at u = 0 with the round hole (what is behind it shows clearly only through the hole) */
function partition(c: Cam, rh: number, lit: number) {
  const PG = page(), corners: V3[] = [[0, -BV, 0], [0, BV, 0], [0, BV, BH], [0, -BV, BH]], cp = corners.map(q => scr(c, q));
  const hole = Array.from({ length: 49 }, (_, k) => scr(c, [0, rh * Math.cos(k / 48 * Math.PI * 2), HC[2] + rh * Math.sin(k / 48 * Math.PI * 2)]));
  const id = K.uid('hm'), hc = col('water', 'stroke'), rimC = lit > .01 ? K.mixHex(hc, K.accent('signal'), lit) : hc;
  return `<defs><mask id="${id}"><rect x="-2000" y="-2000" width="6000" height="6000" fill="white"/><path d="${K.pth(hole, true)}" fill="black"/></mask></defs>` +
    `<path d="${K.pth(cp, true)}" fill="${PG.bg}" fill-opacity=".62" stroke="none" mask="url(#${id})"/>` +
    `<path d="${K.pth(cp, true)}" fill="${col('water', 'face', 'lit')}" fill-opacity=".3" stroke="${hc}" stroke-width="1.6" mask="url(#${id})"/>` +
    pathEl(hole, rimC, 2.6 + 1.6 * lit, { close: true });
}
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page();
  K.setLOD(c.k);
  const ps: Pose = poseOf(t), rh = ws.rh ?? ps.rh, lk = (id: string) => (ws.lit === id ? ws.litK ?? 1 : 0), oc = col('power', 'face', 'lit'), os = col('power', 'stroke');
  let back = '', front = '';
  // the arms: tapering strokes, the far-side segments drawn behind the wall
  K.mark('octopus', K.markOn('power', PG.bg, 3), 1);
  const armLit = lk('arms');
  for (let i = 0; i < 8; i++) {
    const S = spline(armPts(i, ps, t, rh)), n = S.length - 1;
    for (let k = 0; k < n; k++) {
      const a = S[k], b = S[k + 1], w = (16 - 13 * k / n) * c.k / 110, fill = armLit > .5 ? K.mixHex(oc, K.accent('power'), .45) : oc;
      const seg = pathEl([scr(c, a), scr(c, b)], os, w + 3, { cap: 'round' }) + pathEl([scr(c, a), scr(c, b)], fill, w, { cap: 'round' });
      if ((a[0] + b[0]) / 2 < 0) back += seg; else front += seg;
    }
    if (i % 4 === 1 && ps.p[i] > .9) { const tp = scr(c, S[n]); back += K.circle(tp, 6 * c.k / 110, os, { op: .9 }) + K.circle([tp[0] + 7, tp[1] - 5], 4.5 * c.k / 110, os, { op: .8 }); }
  }
  // the mantle: thinner and longer while it is in the hole (its volume kept); drawn behind, and again in front of the
  // wall clipped to the near side, so it comes out of the hole
  const { body, bw, ba } = mantleOf(ps.s, ps.off, rh), headW = headOf(ps.s, ps.off, rh), hp = scr(c, headW);
  const bp = scr(c, body), ang = Math.atan2(bp[1] - hp[1], bp[0] - hp[0]) * 180 / Math.PI, breath = 1 + .06 * Math.sin(t * 1.3);
  const Wy0 = bw * c.k * 1.08 * breath, Wy = Math.abs(body[0]) < ba * 1.12 + .15 ? Math.min(Wy0, rh * c.k * .9) : Wy0, Lx = Math.max(Wy, ba * c.k * 1.12 * breath), cy0 = bp[1] - 6;
  const ell = (extra = '') => `<rect x="${f1(bp[0] - Lx)}" y="${f1(cy0 - Wy)}" width="${f1(2 * Lx)}" height="${f1(2 * Wy)}" rx="${f1(Wy)}" transform="rotate(${f1(ang)} ${f1(bp[0])} ${f1(cy0)})" fill="${oc}" stroke="${os}" stroke-width="2.6"${extra}/>`;
  const hNear = clamp(1 - Math.abs(headW[0]) / .5), hrr = lerp(HR, Math.min(HR, rh * .95), hNear) * c.k * 1.1;
  let head = `<circle cx="${f1(hp[0])}" cy="${f1(hp[1])}" r="${f1(hrr)}" fill="${oc}" stroke="${os}" stroke-width="2.6"/>`;
  const e1 = scr(c, add(headW, [-.12, -EG / 2 * hrr / (HR * c.k * 1.1), .1])), e2 = scr(c, add(headW, [-.12, EG / 2 * hrr / (HR * c.k * 1.1), .1]));
  head += K.circle(e1, 6.5 * c.k / 110, PG.surface, { stroke: os, w: 2 }) + K.circle(e2, 6.5 * c.k / 110, PG.surface, { stroke: os, w: 2 }) + K.circle(e1, 2.8 * c.k / 110, PG.ink) + K.circle(e2, 2.8 * c.k / 110, PG.ink);
  if ((ws.eyes ?? 0) > .01) {
    const dc = K.markOn('signal', PG.bg, 4.5), o = ws.eyes!, d1 = [e1[0], e1[1] - 26], d2 = [e2[0], e2[1] - 26];
    K.mark('eye-gap', dc, o);
    head += pathEl([d1, d2], dc, 4, { op: o }) + pathEl([[d1[0], d1[1] - 10], [d1[0], d1[1] + 10]], dc, 4, { op: o }) + pathEl([[d2[0], d2[1] - 10], [d2[0], d2[1] + 10]], dc, 4, { op: o });
  }
  const hardK = ws.hard ?? 0;
  if (hardK > .01) {
    const hc = K.markOn('signal', oc, 4.5);
    K.mark('hard-parts', hc, hardK, oc);
    head += `<ellipse cx="${f1(hp[0] + 4)}" cy="${f1(hp[1] - 4)}" rx="${f1(hrr * .56)}" ry="${f1(hrr * .44)}" fill="${hc}" fill-opacity=".28" stroke="${hc}" stroke-width="4"${K.opAttr(hardK)}/>`;
    const bk = [hp[0] - hrr * .5, hp[1] + hrr * .5];
    head += pathEl([[bk[0] + 10, bk[1] - 8], [bk[0] - 12, bk[1]], [bk[0] + 10, bk[1] + 8]], hc, 1, { close: true, fill: hc, op: hardK });
  }
  // the clip for the near-side copy of the mantle: the half-plane past the wall's line, along the motion
  const Lh = Math.max(.01, body[0] - headW[0]), dl = Math.hypot(bp[0] - hp[0], bp[1] - hp[1]) || 1;
  const P0 = scr(c, [0, body[1], body[2] + (headW[2] - body[2]) * clamp(body[0] / Lh)]), dn = [(bp[0] - hp[0]) / dl, (bp[1] - hp[1]) / dl], nn = [-dn[1], dn[0]], cid = K.uid('nc');
  const half = [[P0[0] + nn[0] * 3000, P0[1] + nn[1] * 3000], [P0[0] - nn[0] * 3000, P0[1] - nn[1] * 3000], [P0[0] - nn[0] * 3000 + dn[0] * 3000, P0[1] - nn[1] * 3000 + dn[1] * 3000], [P0[0] + nn[0] * 3000 + dn[0] * 3000, P0[1] + nn[1] * 3000 + dn[1] * 3000]];
  const holeP = Array.from({ length: 49 }, (_, k) => scr(c, [0, rh * Math.cos(k / 48 * Math.PI * 2), HC[2] + rh * Math.sin(k / 48 * Math.PI * 2)]));
  const clip = `<defs><clipPath id="${cid}"><path d="${K.pth(half, true)}"/><path d="${K.pth(holeP, true)}"/></clipPath></defs>`;
  const crossing = body[0] - ba < 0 && body[0] + ba > 0;
  let s = glassBox(c, -BX, 1);
  let oBack = back, oFront = front;
  if (body[0] < 0 || crossing) oBack += ell();
  if (headW[0] < 0) oBack += head;
  const mid = partition(c, rh, lk('hole'));
  if (body[0] >= 0 && !crossing) oFront = ell() + oFront;
  else if (crossing) oFront = clip + ell(` clip-path="url(#${cid})"`) + oFront;
  if (headW[0] >= 0) oFront += head;
  const op = ps.op;
  s += `<g${K.opAttr(op)}>${oBack}</g>` + mid + `<g${K.opAttr(op)}>${oFront}</g>` + glassBox(c, 0, .55);
  if (op > .5) K.moving('octopus', c, [add(body, [-MA - .6, -MB, -.3]), add(body, [MA, MB, .5])]);
  return s;
}

/* ================= the poses, keyed to the beat clock ================= */
/** the beat's own action: after its label, over d seconds (read, then watch) */
const actK = (b: Clock, t: number, id: string, d: number) => { const t0 = has(b, id) ? b.at(id) + 1.25 : b.settleEnd + 1; return inOut(clamp((t - t0) / d)); };
/** the action's length: up to dMax, ending before the beat does */
const actD = (b: Clock, id: string, dMax: number) => (has(b, id) ? clamp(b.b - (b.at(id) + 1.25) - .4, 3.5, dMax) : dMax);
const MAYAN: V3 = [.75, -.8, 0];
/** narrow hole: a monotone cubic through (time, s) knots, slow while the head squeezes through */
const KN = [[0, 0], [.25, .12], [.55, .22], [.8, .6], [1, 1]];
function dwell(x: number): number {
  const q = clamp(x); let i = 0; while (i < KN.length - 2 && q > KN[i + 1][0]) i++;
  const sl = (j: number) => { const a = KN[Math.max(0, j - 1)], b = KN[Math.min(KN.length - 1, j + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
  const [x0, y0] = KN[i], [x1, y1] = KN[i + 1], h = x1 - x0, u = (q - x0) / h, m0 = Math.min(sl(i), 3 * (y1 - y0) / h), m1 = Math.min(sl(i + 1), 3 * (y1 - y0) / h);
  return (2 * u ** 3 - 3 * u * u + 1) * y0 + (u ** 3 - 2 * u * u + u) * h * m0 + (-2 * u ** 3 + 3 * u * u) * y1 + (u ** 3 - u * u) * h * m1;
}
const POSE: Record<string, (b: Clock, t: number) => Omit<Pose, 'op'>> = {
  probe: (b, t) => { const k = actK(b, t, 'pr', 3); return { p: [k, 0, 0, 0, 0, 0, 0, 0], s: 0, rh: RW, off: Z }; },
  shift: (b, t) => { const k = actK(b, t, 'gr', 4); return { p: [1, k, clamp(k * 1.3 - .1), clamp(k * 1.3 - .3), 0, k, 0, 0], s: 0, rh: RW, off: Z }; },
  squeeze: (b, t) => { const k = actK(b, t, 'sq', actD(b, 'sq', 7)); return { p: [1, 1, 1, 1, clamp(k * 1.6 - .3), 1, clamp(k * 1.6 - .5), clamp(k * 1.6 - .6)], s: k, rh: RW, off: Z }; },
  small: () => ({ p: P0(), s: 0, rh: RN, off: Z }),
  split: (b, t) => { const k = clamp((t - b.settleEnd - 1) / 4), k2 = dwell(actK(b, t, 'bf', actD(b, 'bf', 7))); return { p: [0, 1, 2, 3, 4, 5, 6, 7].map(i => clamp(inOut(k) * 1.25 - i * .03)), s: k2, rh: RN, off: Z }; },
  mayan: () => ({ p: P0(), s: 0, rh: RN, off: MAYAN }),
  limit: (b, t) => ({ p: [1, 1, 1, 1, .5, 1, .5, .5], s: .4 + .03 * Math.sin(t * 1.1), rh: RN, off: Z }),
  'r-steps': (b, t) => { const k = clamp((t - b.settleEnd) / Math.max(4, (b.b - b.settleEnd) * .85)); return { p: [0, 1, 2, 3, 4, 5, 6, 7].map(i => clamp(k * 3 - (i < 1 ? 0 : i < 5 ? .5 + i * .05 : 1.2))), s: clamp(k * 2.2 - 1.1), rh: RW, off: Z }; },
  'r-tight': (b, t) => { const k = clamp((t - b.settleEnd) / Math.max(4, (b.b - b.settleEnd) * .85)); return { p: [0, 1, 2, 3, 4, 5, 6, 7].map(() => clamp(k * 2.2)), s: dwell(clamp(k * 2.4 - 1.3)), rh: RN, off: Z }; },
};
const REST_POSE = (rh: number): Omit<Pose, 'op'> => ({ p: P0(), s: 0, rh, off: Z });
const rawPose = (b: Clock, t: number): Omit<Pose, 'op'> => (POSE[b.id] ? POSE[b.id](b, t) : REST_POSE(b.id === 'r-soft' ? RW : RW));
/** beats that start from a fresh pose (a fade hides the reset), and so the beats before them fade out */
const RESET = new Set(['small', 'mayan', 'limit', 'r-soft', 'r-tight']);
function poseOf(t: number): Pose {
  if (!TL) return { ...REST_POSE(RW), op: 1 };
  const bs = TL.beats, first = bs[0];
  // the title: it crawls into place
  if (first && t < first.a) { const e = 1 - inOut(clamp(t / Math.max(1, first.a - .5))); return { ...REST_POSE(RW), off: [1.3 * e, -.6 * e, 0], op: 1 }; }
  let b: Clock | null = null; try { b = TL.clockAt(t); } catch { b = null; }
  if (!b) return { ...REST_POSE(RW), op: 1 };
  const self = b.id === 'hold' && b.prev ? b.prev : b, base = rawPose(self, b.id === 'hold' ? Math.min(t, self.b) : t);
  const idx = bs.findIndex(x => x.id === self.id), next = idx >= 0 ? bs[idx + 1] : undefined;
  let op = 1;
  if (b.id !== 'hold' && RESET.has(self.id) && self.prev) op *= clamp((t - self.a - .2) / .8);
  if (b.id !== 'hold' && next && (RESET.has(next.id) || (next.id === 'hold' && self.id === 'limit'))) op *= clamp((self.b - t - .2) / .8);
  if (b.id === 'hold' && self.id === 'limit') return { p: [1, 1, 1, 1, 1, 1, 1, 1], s: 1, rh: RN, off: Z, op: clamp((t - b.a - .2) / .8) };
  // the hole changes size while the octopus is faded out
  const prevRh = self.prev ? rawPose(self.prev, self.prev.b).rh : base.rh, rh = RESET.has(self.id) ? lerp(prevRh, base.rh, clamp((t - self.a) / .9)) : base.rh;
  return { ...base, rh, op };
}
function setup(T: Timeline) { TL = T; }

/* ================= the magnifier: an arm as a muscular hydrostat ================= */
function armIn(C0: number[], Rb: number, t: number) {
  const PG = page(), sc = Rb / 200, cx = C0[0], cy = C0[1], oc = col('power', 'face', 'lit'), os = col('power', 'stroke');
  let s = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Rb + 2)}" fill="${PG.surface}"/>`;
  // a piece of arm: as it narrows it lengthens, its area (its volume) kept
  const k = .5 + .5 * Math.sin(t * 1.1), w = lerp(64, 30, k) * sc, L = (64 * 120) / lerp(64, 30, k) * sc;
  s += `<rect x="${f1(cx - L / 2)}" y="${f1(cy - w / 2)}" width="${f1(L)}" height="${f1(w)}" rx="${f1(w / 2)}" fill="${oc}" stroke="${os}" stroke-width="3"/>`;
  // muscle fibres: rings and lengthwise lines
  for (let j = 1; j < 6; j++) { const x = cx - L / 2 + L * j / 6; s += pathEl([[x, cy - w / 2 + 3], [x, cy + w / 2 - 3]], os, 1.6, { op: .6 }); }
  s += pathEl([[cx - L / 2 + w / 2, cy], [cx + L / 2 - w / 2, cy]], os, 1.6, { op: .6 });
  // arrows: squeezed in from the sides, longer at the ends
  const ac = K.markOn('signal', PG.surface, 3);
  K.mark('squeeze', ac, 1, PG.surface);
  const ar = (x0: number, y0: number, x1: number, y1: number) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, hb = [x1 - ux * 12, y1 - uy * 12]; return pathEl([[x0, y0], hb], ac, 3.4, { cap: 'butt' }) + pathEl([[x1, y1], [hb[0] - uy * 8, hb[1] + ux * 8], [hb[0] + uy * 8, hb[1] - ux * 8]], ac, 1, { close: true, fill: ac }); };
  s += ar(cx, cy - w / 2 - 54 * sc, cx, cy - w / 2 - 8 * sc) + ar(cx, cy + w / 2 + 54 * sc, cx, cy + w / 2 + 8 * sc);
  s += ar(cx + L / 2 + 6 * sc, cy, cx + L / 2 + 40 * sc, cy) + ar(cx - L / 2 - 6 * sc, cy, cx - L / 2 - 40 * sc, cy);
  return s;
}
/** the hole seen face-on, the bases of the eight arms crowding through it round the beak */
function holeIn(C0: number[], Rb: number, t: number) {
  const PG = page(), sc = Rb / 200, cx = C0[0], cy = C0[1], oc = col('power', 'face', 'lit'), os = col('power', 'stroke'), R = 130 * sc;
  let s = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Rb + 2)}" fill="${PG.surface}"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Rb + 2)}" fill="${col('water', 'face', 'lit')}" fill-opacity=".35"/>`;
  s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(R)}" fill="${PG.surface}" stroke="${col('water', 'stroke')}" stroke-width="4"/>`;
  const sq = .92 + .06 * Math.sin(t * 1.2);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .2, r = R * .62 * sq; s += K.circle([cx + r * Math.cos(a), cy + r * Math.sin(a)], R * .3 * (1.02 - .04 * Math.sin(t * 1.2 + i)), oc, { stroke: os, w: 2.4 }); }
  s += K.circle([cx, cy], R * .36, oc, { stroke: os, w: 2.4 });
  const hc = K.markOn('signal', oc, 3), q = 13 * sc;
  K.mark('beak', hc, 1, oc);
  s += `<path d="M${f1(cx - q)} ${f1(cy - q * .2)} Q${f1(cx - q * .1)} ${f1(cy - q * 1.3)} ${f1(cx + q * .9)} ${f1(cy - q * .3)} Q${f1(cx + q * .3)} ${f1(cy + q * .1)} ${f1(cx + q * .25)} ${f1(cy + q * .9)} Q${f1(cx - q * .3)} ${f1(cy + q * .2)} ${f1(cx - q)} ${f1(cy - q * .2)}Z" fill="${hc}" stroke="${hc}" stroke-width="1.5" stroke-linejoin="round"/>`;
  return s;
}
const BUB = () => A({ c: [1330, 400], r: 215 }, { c: [540, 965], r: 185 });
const magTag = (b: Clock, id: string, t: number) => { if (!has(b, id)) return ''; const B = BUB(); const p = A([B.c[0] + B.r * .45, B.c[1] - B.r - 26], [B.c[0], B.c[1] - B.r * .7]); return K.tagItem(b, id, t, p[0], p[1], A('start', 'middle') as any); };
const sideTag = (b: Clock, id: string, t: number, ky: number, kv = .72) => { if (!has(b, id)) return ''; const B = BUB(), p = A([B.c[0] + B.r + 16, B.c[1] + ky * B.r], [B.c[0], B.c[1] + B.r * kv]); return K.tagItem(b, id, t, p[0], p[1], A('start', 'middle') as any); };
function magnifier(b: Clock, t: number, c: Cam, src: V3, id: string, inner: (C0: number[], R: number) => string) {
  const B = BUB(), leave = b.unreveal(t, .8), t0 = b.revealStart;
  const bb: K.Bubble = { src: scr(c, src), r1: A(34, 28), c: B.c, r2: B.r, acc: K.accent(b.acc), chipId: id, cone: 'apart', inner: () => inner(B.c, B.r) };
  const inBeat = t >= b.a && t <= b.b;
  return (inBeat ? K.bubbleCone(bb, t - t0, leave) : '') + K.bubble(bb, t - t0, leave);
}

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  /** both boxes, the caption on the right (16:9) or above (9:16) */
  wide: () => A(cam(100, [0, 0, .9], 640, 620), cam(94, [0, 0, .9], 530, 1105)),
  /** closer on the octopus at rest */
  near: () => A(cam(150, [1.1, 0, .7], 600, 600), cam(110, [1.1, 0, .7], 480, 1150)),
  /** the boxes lower left, a magnifier upper right (16:9) or above (9:16) */
  bub: () => A(cam(85, [0, 0, .9], 560, 720), cam(62, [0, 0, .9], 500, 1300)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on the right box (it never moves): its far top corner (16:9), the partition's top (9:16) */
const boxCap = (c: Cam, r = RW) => A(capH(P(c, [0, 0, HC[2] + r * 1.05]), 'right', { x: 1180 }), capV(P(c, [0, -BV, BH]), 'top'));
const capBub = (): K.CapPlaceLike => { const B = BUB(); return A(capH([B.c[0], B.c[1] + B.r], 'down', { y: B.c[1] + B.r + 60 }), capV([B.c[0], B.c[1] - B.r], 'top')); };
const lab = (b: Clock, id: string, t: number, c: Cam, q: V3, h: number[], v: number[], ah: 'start' | 'end' = 'start', av: 'start' | 'end' = 'start') => {
  if (!has(b, id)) return '';
  const p = P(c, q);
  return K.label(b, id, t, p, A([p[0] + h[0], p[1] + h[1]], [p[0] + v[0], p[1] + v[1]]), A(ah, av) as any);
};
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}
const into = (b: Clock, t: number) => inOut(clamp((t - b.a) / Math.max(.6, b.settleEnd - b.a)));
const outof = (b: Clock, t: number) => 1 - clamp((t - b.b + 1) / 1);
/** the octopus's own move, declared while it runs (labels come first) */
function moving(b: Clock, t: number, c: Cam, id: string, d: number) {
  if (!has(b, id)) return;
  const t0 = b.at(id) + 1.25;
  if (t > t0 && t < t0 + d) K.action('squeezing', c, [[-2.4, -1, 0], [2.4, 1, 1.8]]);
}
const headAt = (s = 0): V3 => headOf(s, Z);

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'power',
    text: 'Octopuses can squeeze through holes smaller than their bodies. A new study filmed how they do it, step by step.',
    short: 'Octopuses can squeeze through holes smaller than their bodies. A new study filmed how they do it, step by step.',
    shot: C.wide,
    items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), boxCap(c)); },
  },
  boneless: {
    acc: 'power',
    text: 'An octopus has no bones. Its arms are muscle that keeps its volume, so as an arm gets thinner, it gets longer.',
    short: 'An octopus has no bones. Its arms are muscle that keeps its volume, so as an arm thins, it gets longer.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'AN ARM, CLOSE UP', phase: 'reveal', at: .5, until: 'read' }, { id: 'sv', text: 'SAME VOLUME', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t), src = spline(armPts(2, { p: P0(), s: 0, rh: RW, off: Z, op: 1 }, t, RW))[9];
      const over = ntsTag(b, t) + magnifier(b, t, c, src, 'cu', (C0, R) => armIn(C0, R, t)) + magTag(b, 'cu', t) + sideTag(b, 'sv', t, .3, .58);
      return view(b, t, c, over, capBub());
    },
  },
  hard: {
    acc: 'signal',
    text: 'But it does have hard parts: a beak, and a stiff case of cartilage around its brain.',
    shot: C.near,
    items: [NTS, { id: 'bk', text: 'BEAK', at: 1.2 }, { id: 'bc', text: 'BRAIN CASE', at: 2.4 }],
    view: (b, t) => {
      const c = b.cam(t), h = headAt();
      const over = ntsTag(b, t) + lab(b, 'bk', t, c, add(h, [-.2, .15, -.2]), [-120, 110], [-100, 130], 'end', 'end') + lab(b, 'bc', t, c, add(h, [0, -.05, .05]), [60, -130], [-40, -170], 'start', 'end');
      const cap = K.FR.vertical ? boxCap(c) : capH(P(c, add(h, [0, 0, .42])), 'right', { x: 1180 });
      return view(b, t, c, over, cap, undefined, { hard: clamp((t - b.textAt) / .8) * outof(b, t) });
    },
  },
  eyes: {
    acc: 'signal',
    text: 'Researchers used the gap between its eyes as a guide to that brain case, and made holes just wider or just narrower than that gap.',
    short: 'It has a hard beak and a stiff cartilage case round its brain; the gap between its eyes is a guide to that case.',
    shot: C.near,
    items: [NTS, { id: 'eg', text: 'EYE GAP', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t), h = headAt();
      const over = ntsTag(b, t) + lab(b, 'eg', t, c, add(h, [-.12, 0, .38]), [-210, 70], [-40, -140], 'end', 'end');
      return view(b, t, c, over, boxCap(c), 'hole', { eyes: clamp((t - b.textAt) / .8) * outof(b, t), hard: .5 * clamp((t - b.a) / 1) * outof(b, t) });
    },
  },
  probe: {
    acc: 'signal',
    text: 'When the hole is wider than the gap between its eyes, the octopus first explores it, then pushes one arm through.',
    short: 'With a hole wider than the gap between its eyes, the octopus first explores it, then pushes one arm through.',
    shot: C.wide,
    items: [NTS, { id: 'pr', text: 'PROBE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t); moving(b, t, c, 'pr', 3);
      const over = ntsTag(b, t) + lab(b, 'pr', t, c, [0, -RW * .5, HC[2] - RW * .6], [-120, 130], [-70, 170], 'end', 'end');
      return view(b, t, c, over, boxCap(c), 'hole');
    },
  },
  shift: {
    acc: 'signal',
    text: 'Next it threads three to five more arms through, and two of them grip the far side of the wall with their suckers.',
    short: 'Next it threads three to five more arms through, and two of them grip the far wall with their suckers.',
    shot: C.wide,
    items: [NTS, { id: 'gr', text: 'SUCKERS GRIP', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t); moving(b, t, c, 'gr', 4);
      const over = ntsTag(b, t) + lab(b, 'gr', t, c, [-.07, .52 * Math.cos(1.1), HC[2] + .46 * Math.sin(1.1)], [-90, -120], [-60, -140], 'end', 'end');
      return view(b, t, c, over, boxCap(c));
    },
  },
  squeeze: {
    acc: 'power',
    text: 'Those arms stiffen and push on the wall, and the head, body and other arms come through in one squeeze.',
    short: 'Those arms stiffen and push on the wall, and the head, body and other arms come through in one squeeze.',
    shot: C.wide,
    items: [NTS, { id: 'sq', text: 'ONE SQUEEZE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t); moving(b, t, c, 'sq', actD(b, 'sq', 7));
      const over = ntsTag(b, t) + lab(b, 'sq', t, c, [0, -RW * .7, HC[2] + RW * .7], [90, -120], [80, -140], 'start', 'start');
      return view(b, t, c, over, boxCap(c), 'hole');
    },
  },
  small: {
    acc: 'signal',
    text: 'In the study, with a hole narrower than their eye gap, common octopuses added a fourth step.',
    shot: C.wide,
    items: [NTS, { id: 'nh', text: 'NARROWER HOLE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + lab(b, 'nh', t, c, [0, -RN, HC[2] + RN], [70, -120], [-90, 230], 'start', 'end');
      return view(b, t, c, over, boxCap(c, RN), 'hole');
    },
  },
  split: {
    acc: 'power',
    text: 'It pulls all its remaining arms through first, then squashes its body slightly and drags it through after.',
    short: 'It pulls all its remaining arms through first, then squashes its body slightly and drags it through after.',
    shot: C.wide,
    items: [NTS, { id: 'af', text: 'ARMS FIRST', at: 1.2 }, { id: 'bf', text: 'THEN THE BODY', at: 2.4 }],
    view: (b, t) => {
      const c = b.cam(t); moving(b, t, c, 'bf', actD(b, 'bf', 7));
      const over = ntsTag(b, t) + lab(b, 'af', t, c, [-1.0, .6, .1], [-130, 60], [-60, 40], 'end', 'end') + lab(b, 'bf', t, c, [0, 0, HC[2] - RN * 1.1], [-80, 200], [-60, 170], 'end', 'end');
      return view(b, t, c, over, boxCap(c, RN));
    },
  },
  mayan: {
    acc: 'signal',
    text: 'Faced with only the narrower hole, the Mayan octopuses in the study sat in a corner and didn’t try it.',
    shot: C.wide,
    items: [NTS, { id: 'my', text: 'MAYAN OCTOPUS', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + lab(b, 'my', t, c, [1.75 + MAYAN[0], -.9, .9], [-150, 60], [60, -120], 'end', 'start');
      return view(b, t, c, over, boxCap(c, RN));
    },
  },
  limit: {
    acc: 'power',
    text: 'So what limits it? The researchers suggest the thickness of all its arms where they meet the body, not just its beak.',
    short: 'What limits it? The researchers suggest the thickness of all its arms where they meet the body, not just its beak.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'THE HOLE, FACE ON', phase: 'reveal', at: .5, until: 'read' }, { id: 'ab', text: 'ARM BASES', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + magnifier(b, t, c, HC, 'cu', (C0, R) => holeIn(C0, R, t)) + magTag(b, 'cu', t) + sideTag(b, 'ab', t, .3);
      return view(b, t, c, over, capBub(), undefined, { rh: RN });
    },
  },
  'r-soft': {
    acc: 'power',
    text: 'With no bones, an octopus’s arms are muscle that keeps its volume, so they get longer as they get thinner.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), boxCap(c), 'arms'); },
  },
  'r-steps': {
    acc: 'signal',
    text: 'Probe with one arm, thread more through and grip the wall, then pull the body through in one squeeze.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), boxCap(c)); },
  },
  'r-tight': {
    acc: 'power',
    text: 'In the study, with a hole narrower than their eye gap, common octopuses sent their arms first, then the body.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), boxCap(c, RN)); },
  },
  hold: {
    acc: 'power', text: '', shot: C.wide, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: {}, over: ntsTag(b, t) }; },
  },
};

const world: K.World = { slug: 'octopus-squeeze', title: 'How an octopus squeezes through a *tiny hole*', beats, draw, setup };
export default world;
