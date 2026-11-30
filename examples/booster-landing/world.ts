/* How a falling rocket lands upright: ONE world, opened in place, and its beat library (SCHEMATIC: a launch site and
 * the sky above it, nothing to scale; the NOT TO SCALE tag stays up). Level L1: a generic BOOSTER (a tall cylinder with
 * an engine bell, four lattice fins at its top and four folding legs) and a LANDING PAD on a ground tile. The booster's
 * path lies in the plane of the screen: it drops away from the rest of the rocket still climbing and moving away, small
 * thrusters turn it round, a BOOSTBACK burn sends it back towards the pad, it falls tail first (drag grows as the air
 * thickens), its fins steer it, and a late LANDING BURN (thrust bigger than weight) slows it so its speed reaches zero
 * exactly at the ground; the engines swivel to keep it upright; legs soak up the touchdown. Every number on screen is
 * an item's or a caption's text; script.md sources each. No vehicle, company or person is named or drawn. */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, page, SW } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];

/* ================= the world: X along the screen (downrange is +X), Z up, Y away from the viewer ================= */
const RIGHT: V3 = [.7071, -.7071, 0], AWAY: V3 = [-.7071, -.7071, 0];
const at = (X: number, Z: number, Y = 0): V3 => [RIGHT[0] * X + AWAY[0] * Y, RIGHT[1] * X + AWAY[1] * Y, Z];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dotV = (a: V3) => a[0] + a[1] + a[2];          // towards the viewer (the eye looks along -(1,1,1))
const H = 6, R = .42, BELL = .75, LEG = 1.45, PAD_R = 1.9, TILE = 3.6;
/** the base of the booster's body (where the engine bell starts), along its flight: a smooth curve through these
 * points (X, Z), s from 0 (it has just dropped away) to 1 (standing on the pad) */
const PTS: number[][] = [[8.4, 12.4], [10, 14.2], [11.2, 15.2], [11.6, 15.5], [10.6, 15.2], [8, 13.4], [4.9, 10.6], [2.4, 8.4], [.8, 6.5]];
const LANDED = LEG - .05 + .12;
/** the landing (s from .8 to 1): straight down, nearly steady through the burn, then easing to rest exactly at the pad */
function landing(u: number): [number, number] {
  const x = .8 * (1 - clamp(u / .5));
  if (u < .4) return [x, 6.5 - 2.4 * (u / .4)];
  if (u < .65) return [x, 4.1 - 1.3 * ((u - .4) / .25)];
  const v = clamp((u - .65) / .35);
  return [x, 2.8 - (2.8 - LANDED) * (1 - Math.pow(1 - v, 1.42))];
}
function curve(s: number): [number, number] {
  if (s > .8) return landing((s - .8) / .2);
  const n = PTS.length - 1, x = clamp(s / .8) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const p0 = PTS[Math.max(0, i - 1)], p1 = PTS[i], p2 = PTS[i + 1], p3 = PTS[Math.min(n, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) => .5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  return [cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])];
}
const tangent = (s: number): [number, number] => { if (s >= .8) return [0, -1]; const a = curve(clamp(s - .004)), b = curve(clamp(s + .004)); const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };
/** how fast it is going (schematic, 0..1): slowing as it climbs, turned back by the boostback, falling faster, slowed
 * to zero by the landing burn exactly at the ground */
function speed(s: number) {
  if (s < .2) return lerp(1, .7, s / .2);
  if (s < .36) return lerp(.7, .25, (s - .2) / .16);
  if (s < .62) return lerp(.25, 1, (s - .36) / .26);
  if (s < .8) return 1;
  return Math.max(0, lerp(1, 0, (s - .8) / .19));
}

/* ================= what is on screen, per beat ================= */
type Pose = { s: number; th: number; burn: number; puff: number; legs: number; up: number; op: number; gim?: number };
type Raw = Omit<Pose, 'op'>;
let TL: Timeline | null = null;
const deg = Math.PI / 180;
/** from when the caption comes up to just before the beat ends, steadily */
const run = (b: Clock, t: number) => clamp((t - b.textAt + .2) / Math.max(4, b.b - b.textAt - 1.2));
const span = (b: Clock, t: number, tail = 0) => clamp((t - b.a) / Math.max(1, b.b - b.a - tail));
const whole = (b: Clock, t: number) => inOut(clamp((t - b.a - .6) / Math.max(4, b.b - b.a - 1.6)));
const P0: Raw = { s: 0, th: 30, burn: 0, puff: 0, legs: 0, up: 0 };
const POSE: Record<string, (b: Clock, t: number) => Raw> = {
  hook: (b, t) => { const k = whole(b, t), s = lerp(.8, 1, k); return { ...P0, s, th: 0, burn: s < .99 ? 1 : 0, legs: clamp((s - .95) / .035), up: 1 }; },
  sep: (b, t) => ({ ...P0, s: lerp(0, .12, run(b, t)), up: clamp((t - b.a - .4) / Math.max(4, b.b - b.a - 1.4)) }),
  flip: (b, t) => { const k = run(b, t); return { ...P0, s: lerp(.12, .2, k), th: lerp(30, -75, inOut(clamp(k * 1.25))), puff: k > 0 && k < .8 ? 1 : 0, up: 1 }; },
  boost: (b, t) => { const k = run(b, t); return { ...P0, s: lerp(.2, .36, k), th: -75, burn: k > .02 && k < .97 ? 1 : 0, up: 1 }; },
  falls: (b, t) => { const k = run(b, t); return { ...P0, s: lerp(.36, .62, k), th: lerp(-75, 0, inOut(clamp(k * 2.2))), puff: k > 0 && k < .4 ? 1 : 0, up: 1 }; },
  fins: (b, t) => { const k = run(b, t); return { ...P0, s: lerp(.62, .8, k), th: 4 * Math.sin(k * Math.PI * 3), up: 1 }; },
  burn: (b, t) => ({ ...P0, s: lerp(.8, .87, span(b, t)), th: 0, burn: 1, up: 1 }),
  gimbal: (b, t) => { const k = run(b, t), th = 7 * inOut(clamp(k / .25)) * (1 - inOut(clamp((k - .35) / .45))); return { ...P0, s: lerp(.87, .88, span(b, t)), th, gim: 1.9 * th * clamp((k - .22) / .13), burn: 1, up: 1 }; },
  hover: (b, t) => ({ ...P0, s: lerp(.88, .93, span(b, t)), th: 0, burn: 1, up: 1 }),
  zero: (b, t) => { const s = lerp(.93, 1, span(b, t, 1.6)); return { ...P0, s, th: 0, burn: s < .99 ? 1 : 0, legs: clamp((s - .95) / .035), up: 1 }; },
  touch: (b, t) => ({ ...P0, s: 1, th: 0, legs: 1, up: 1 }),
  'r-turn': (b, t) => { const k = clamp((t - b.a) / Math.max(1, b.b - b.a)), s = lerp(0, .36, k); return { ...P0, s, th: s < .12 ? 30 : s < .2 ? lerp(30, -75, (s - .12) / .08) : -75, burn: s > .2 && s < .35 ? 1 : 0, up: 1 }; },
  'r-fall': (b, t) => { const k = clamp((t - b.a) / Math.max(1, b.b - b.a)), s = lerp(.36, .8, k); return { ...P0, s, th: s < .45 ? lerp(-75, 0, (s - .36) / .09) : 0, up: 1 }; },
  'r-burn': (b, t) => { const k = clamp((t - b.a) / Math.max(1, b.b - b.a)), s = lerp(.8, 1, inOut(k)); return { ...P0, s, th: 0, burn: s < .99 ? 1 : 0, legs: clamp((s - .95) / .035), up: 1 }; },
};
const rawPose = (b: Clock, t: number): Raw => (POSE[b.id] ? POSE[b.id](b, t) : { ...P0, s: 1, th: 0, legs: 1, up: 1 });
const same = (a: Raw, b: Raw) => Math.abs(a.s - b.s) < .025 && Math.abs(a.th - b.th) < 4;
function poseOf(t: number): Pose {
  if (!TL) return { ...P0, s: 1, th: 0, legs: 1, op: 1 };
  const bs = TL.beats;
  if (!bs.length || t < bs[0].a) return { ...P0, s: lerp(.72, .8, clamp(t / Math.max(1, bs[0].a))), th: 0, burn: 1, up: 1, op: 1 };
  let b: Clock | null = null; try { b = TL.clockAt(t); } catch { b = null; }
  if (!b) return { ...P0, s: 1, th: 0, legs: 1, op: 1 };
  const self = b.id === 'hold' && b.prev ? b.prev : b, tt = b.id === 'hold' ? Math.min(t, self.b) : t, base = rawPose(self, tt);
  const idx = bs.findIndex(x => x.id === self.id), next = idx >= 0 ? bs[idx + 1] : undefined;
  let op = 1;
  if (b.id !== 'hold' && self.prev && !same(rawPose(self.prev, self.prev.b), rawPose(self, self.a))) op *= clamp((t - self.a - .2) / .8);
  if (b.id !== 'hold' && next && next.id !== 'hold' && !same(rawPose(self, self.b), rawPose(next, next.a))) op *= clamp((self.b - t - .2) / .8);
  return { ...base, op };
}
function setup(T: Timeline) { TL = T; }
/** the booster's frame: base point, axis (towards the nose), the in-plane side, the out-of-plane side */
function frame(ps: Pose) {
  const c = curve(ps.s), th = ps.th * deg;
  const a = add(mul(RIGHT, Math.sin(th)), [0, 0, Math.cos(th)]), p = add(mul(RIGHT, Math.cos(th)), [0, 0, -Math.sin(th)]);
  const g = (ps.th + (ps.gim ?? 0)) * deg, ab = add(mul(RIGHT, Math.sin(g)), [0, 0, Math.cos(g)]), pb = add(mul(RIGHT, Math.cos(g)), [0, 0, -Math.sin(g)]);
  const B = at(c[0], c[1]);
  return { B, a, p, q: AWAY, ab, pb, T: add(B, mul(a, H)), E: add(B, mul(ab, -BELL)), C: add(B, mul(a, H * .5)) };
}

/* ================= drawing ================= */
type WS = { ground?: number; lit?: string; litK?: number; vel?: number; wt?: number; th?: number; dr?: number; trail?: number; padLit?: number; finLit?: number; legLit?: number; meters?: number; fuel?: number; spd?: number };
/** an arrow in space from q along d (world units) */
function arrow3(c: Cam, q: V3, d: V3, colr: string, w: number, op: number, kind: string) {
  if (op <= .01) return '';
  const a = scr(c, q), b = scr(c, add(q, d));
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 4) return '';
  K.mark(kind, colr, op, page().bg);
  K.keepClear(kind + '-head', [[b[0] - 12, b[1] - 12], [b[0] + 12, b[1] + 12]], op);
  return pathEl([a, b], colr, w * SW, { op, cap: 'round' }) + K.arrowHead(b, a, colr, 12 + 2 * w, op);
}
function boosterSVG(c: Cam, ps: Pose, ws: WS) {
  if (ps.op <= .003) return '';
  const f = frame(ps), PG = page(), lit = ws.lit === 'booster' ? (ws.litK ?? 1) : 0;
  const st = lit > .5 ? 'lit' : 'normal';
  const parts: { d: number; svg: string }[] = [];
  // fins (four lattice panels near the top) and legs (four struts at the base), behind or in front of the body
  const sides: V3[] = [f.p, mul(f.p, -1), f.q, mul(f.q, -1)];
  const finC = (ws.finLit ?? 0) > .5 ? K.accent('structure') : PG.ink;
  sides.forEach(d => {
    const h = add(f.T, mul(f.a, -.32)), o1 = add(h, mul(d, R)), o2 = add(h, mul(d, R + .62)), o3 = add(o2, mul(f.a, -.5)), o4 = add(o1, mul(f.a, -.5));
    const pts = [o1, o2, o3, o4].map(q => scr(c, q));
    const mid1 = scr(c, add(o1, mul(f.a, -.25))), mid2 = scr(c, add(o2, mul(f.a, -.25))), m3 = scr(c, add(h, mul(d, R + .31))), m4 = scr(c, add(add(h, mul(d, R + .31)), mul(f.a, -.5)));
    const svg = `<path d="M${pts.map(p => `${f1(p[0])},${f1(p[1])}`).join('L')}Z" fill="${col('structure', 'face')}" stroke="${finC}" stroke-width="${f1(1.6 * SW)}"/>` + pathEl([mid1, mid2], finC, 1 * SW) + pathEl([m3, m4], finC, 1 * SW);
    parts.push({ d: dotV(d), svg });
    // a leg: hinged on the side of the body, its foot swinging out and down
    const hinge = add(add(f.B, mul(f.a, 1.5)), mul(d, R)), stow = add(add(f.B, mul(f.a, .05)), mul(d, R + .06)), out = add(add(f.B, mul(f.a, -LEG)), mul(d, R + 1.25));
    const foot = [lerp(stow[0], out[0], ps.legs), lerp(stow[1], out[1], ps.legs), lerp(stow[2], out[2], ps.legs)] as V3;
    const lc = (ws.legLit ?? 0) > .5 ? K.accent('structure') : PG.ink, hp = scr(c, hinge), fp = scr(c, foot);
    parts.push({ d: dotV(d) - .01, svg: pathEl([hp, fp], lc, 3.2 * SW, { cap: 'round' }) + `<circle cx="${f1(fp[0])}" cy="${f1(fp[1])}" r="${f1(3.4 * SW)}" fill="${lc}"/>` });
  });
  let s = '';
  parts.filter(x => x.d < 0).forEach(x => { s += x.svg; });
  // the engine bell and the body
  s += K.em([K.convex([...K.ringPts(f.B, f.ab, R * .55), ...K.ringPts(f.E, f.ab, R * .92)], 'shade', 'stroke', 1.4)], c, 'structure', st);
  s += K.em(K.cylAxis(f.B, f.T, R), c, 'structure', st);
  // a band near the top (where it held the rest of the rocket)
  s += pathEl(K.ringPts(add(f.T, mul(f.a, -.9)), f.a, R, 16).filter(q => dotV(add(q, mul(f.C, -1))) >= -.05).map(q => scr(c, q)), PG.ink, 1 * SW, { op: .6 });
  parts.filter(x => x.d >= 0).forEach(x => { s += x.svg; });
  return `<g${K.opAttr(ps.op)}>${s}</g>`;
}
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page(), ps = poseOf(t), f = frame(ps);
  K.setLOD(c.k);
  let s = '';
  // the ground tile and the landing pad
  const go = ws.ground ?? 1;
  if (go > .01) {
  s += K.em(K.stage(-TILE, -TILE, TILE, TILE, .6), c, 'ground', 'normal', { op: go });
  const pl = (ws.padLit ?? 0) > .5, pc = pl ? K.accent('ground') : K.markOn('ground', col('ground', 'face'), 3);
  s += K.em([K.poly(K.ringPts([0, 0, .02], [0, 0, 1], PAD_R, 40).map(K.proj), 'mid', null, 0)], c, 'ground', 'normal', { op: go });
  s += pathEl(K.ringPts([0, 0, .03], [0, 0, 1], PAD_R, 40).map(q => scr(c, q)).concat([scr(c, K.ringPts([0, 0, .03], [0, 0, 1], PAD_R, 40)[0])]), pc, 2.4 * SW, { op: go });
  s += pathEl(K.ringPts([0, 0, .03], [0, 0, 1], PAD_R * .55, 32).map(q => scr(c, q)).concat([scr(c, K.ringPts([0, 0, .03], [0, 0, 1], PAD_R * .55, 32)[0])]), pc, 1.8 * SW, { op: go });
  K.mark('pad', pc, go, col('ground', 'face'));
  }
  // the path: all of it dashed, the part flown solid (only while looking at the whole flight)
  const tr = ws.trail ?? 0;
  if (tr > .01) {
    const pts: number[][] = [], done: number[][] = [];
    for (let i = 0; i <= 140; i++) { const ss = i / 140; if (ss > ps.s + .07) break; const q = curve(ss), p = scr(c, at(q[0], q[1])); pts.push(p); if (ss <= ps.s) done.push(p); }
    const tc = K.markOn('signal', PG.bg, 3.2);
    s += pathEl(pts, tc, 1.8 * SW, { dash: '8 8', op: .5 * tr }) + pathEl(done, tc, 2.6 * SW, { op: .8 * tr * ps.op });
    K.mark('path', tc, tr, PG.bg);
  }
  // the upper stage, flying on and away (the sep beat)
  if (ps.up < 1 && ps.op > .01) {
    const u0 = add(f.T, mul(f.a, .25 + 2.6 * ps.up)), u1 = add(u0, mul(f.a, 2.8)), uo = ps.op * (1 - clamp((ps.up - .45) / .35));
    s += K.em(K.cylAxis(u0, u1, R * .92), c, 'structure', 'normal', { op: uo });
    if (uo > .05) { const e = scr(c, u0), bc = K.markOn('power', PG.bg, 3.4); for (let i = 0; i < 8; i++) { const ph = (t * 2.4 + i / 8) % 1, p = scr(c, add(u0, mul(f.a, -(.2 + 1.2 * ph)))); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(c.k * .08 * (1 + ph))}" fill="${bc}"${K.opAttr(uo * (1 - ph))}/>`; } K.mark('upper-plume', bc, uo, PG.bg); void e; }
  }
  // the plume (engines burning): dots streaming out of the bell, away from the way the thrust pushes
  if (ps.burn > .01 && ps.op > .01) {
    const bc = K.markOn('power', PG.bg, 3.4);
    for (let i = 0; i < 18; i++) {
      const ph = (t * 2.6 + i / 18) % 1, sp = ((i * 37) % 10) / 10 - .5, q = add(add(f.E, mul(f.ab, -(.1 + 2.2 * ph))), add(mul(f.pb, sp * .9 * ph), mul(f.q, sp * .5 * ph)));
      const p = scr(c, q); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(c.k * .1 * (1 + ph))}" fill="${bc}"${K.opAttr(ps.burn * ps.op * (1 - ph))}/>`;
    }
    K.mark('plume', bc, ps.burn * ps.op, PG.bg);
  }
  // the small thrusters' puffs near the top (turning it round)
  if (ps.puff > .01 && ps.op > .01) {
    const bc = K.markOn('air', PG.bg, 4.5);
    for (let i = 0; i < 10; i++) {
      const ph = (t * 3 + i / 10) % 1, side = i % 2 ? 1 : -1, q = add(add(f.T, mul(f.a, -.15)), mul(f.p, side * (R + .1 + 1.1 * ph)));
      const p = scr(c, q); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(c.k * .07 * (1 + 1.5 * ph))}" fill="${bc}"${K.opAttr(ps.puff * ps.op * (1 - ph))}/>`;
    }
    K.mark('thrusters', bc, ps.puff * ps.op, PG.bg);
  }
  s += boosterSVG(c, ps, ws);
  K.moving('booster', c, [f.B, f.T, add(f.E, mul(f.a, -.6)), add(f.C, mul(f.p, 1.2)), add(f.C, mul(f.p, -1.2))]);
  // the arrows: its velocity (where it is going), its weight, the engines' thrust, the air's drag
  const sp = speed(ps.s), tg = tangent(ps.s), vd: V3 = add(mul(RIGHT, tg[0]), [0, 0, tg[1]]);
  const vc = K.markOn('signal', PG.bg, 3.4), wc = PG.ink, thc = K.markOn('power', PG.bg, 3.4), dc = K.markOn('air', PG.bg, 3.2);
  s += arrow3(c, velAt(f, ps), mul(vd, 2.6 * sp), vc, 3.6, (ws.vel ?? 0) * ps.op * clamp(sp / .12), 'velocity');
  s += arrow3(c, add(f.C, mul(f.p, -(R + .45))), [0, 0, -1.7], wc, 3.6, (ws.wt ?? 0) * ps.op, 'weight');
  s += arrow3(c, add(f.E, mul(f.ab, -.05)), mul(f.ab, 3.3 * ps.burn), thc, 4.4, (ws.th ?? 0) * ps.op * ps.burn, 'thrust');
  s += arrow3(c, dragAt(f), mul(vd, -(.5 + 2.4 * sp)), dc, 3.6, (ws.dr ?? 0) * ps.op, 'drag');
  return s;
}

/* ================= the meters (speed and fuel), on the page beside the booster ================= */
const fuelAt = (s: number) => lerp(.68, .12, clamp((s - .88) / .12));
function metersSVG(t: number, op: number, ps: Pose, show: { spd?: number; fuel?: number }) {
  if (op <= .01) return '';
  const PG = page(), x0 = A(250, 120), y0 = A(800, 1330), w = A(46, 46), gap = A(120, 120), Hm = A(220, 200);
  let s = '';
  const bars: [number, number, string][] = [];
  if ((show.spd ?? 0) > .01) bars.push([0, speed(ps.s), K.markOn('signal', PG.bg, 3.4)]);
  if ((show.fuel ?? 0) > .01) bars.push([1, fuelAt(ps.s), K.markOn('power', PG.bg, 3.4)]);
  bars.forEach(([i, v, c]) => { const x = x0 + i * gap, h = Hm * v; s += `<rect x="${f1(x)}" y="${f1(y0 - Hm)}" width="${f1(w)}" height="${f1(Hm)}" fill="${PG.bg}" stroke="${PG.ink}" stroke-width="2"/><rect x="${f1(x)}" y="${f1(y0 - h)}" width="${f1(w)}" height="${f1(h)}" fill="${c}"/>`; K.mark(i ? 'fuel' : 'speed', c, op, PG.bg); });
  return `<g${K.opAttr(op)}>${s}</g>`;
}
const meterTop = (i: number, ps: Pose) => { const x0 = A(250, 120), y0 = A(800, 1330), w = A(46, 46), gap = A(120, 120), Hm = A(220, 200); const v = i ? fuelAt(ps.s) : speed(ps.s); return [x0 + i * gap + w / 2, y0 - Hm * v] as [number, number]; };

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  /** the whole flight: the launch site at the lower left, the sky above */
  wide: () => A(cam(30, at(6, 9), 560, 600), cam(30, at(5.5, 9), 470, 1090)),
  /** up high, where it turns back */
  high: () => A(cam(44, at(9.5, 16), 520, 470), cam(46, at(9.5, 16), 470, 1060)),
  /** the descent and the pad */
  low: () => A(cam(36, at(5.7, 11.2), 560, 560), cam(30, at(5.5, 9), 470, 1090)),
  /** close on the pad (the landing) */
  pad: () => A(cam(50, at(0, 6), 600, 600), cam(48, at(0, 5), 470, 1130)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on a still point of the sky, right of the action (16:9) or above it (9:16) */
const skyCap = (c: Cam, X: number, Z: number, Xv: number, Zv: number) => A(capH(P(c, at(X, Z)), 'right', { x: 1180 }), capV(P(c, at(Xv, Zv)), 'top'));
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };
const SPOT: Record<string, [number[], number[], 'start' | 'end']> = {
  L1: [[90, 300], [70, 860], 'start'], L2: [[90, 380], [70, 930], 'start'],
  R1: [[900, 260], [640, 860], 'start'], R2: [[900, 340], [640, 930], 'start'],
  B1: [[90, 900], [70, 1400], 'start'], B2: [[1100, 900], [900, 1400], 'end'],
  PD: [[250, 1040], [880, 1330], 'end'], TH: [[90, 300], [70, 1250], 'start'], US: [[1010, 185], [640, 860], 'start'], DG: [[900, 260], [880, 1220], 'end'], GF: [[90, 300], [890, 800], 'end'],
};
const labAt = (b: Clock, id: string, t: number, c: Cam, q: V3, spot: keyof typeof SPOT) => {
  if (!has(b, id)) return '';
  const S = SPOT[spot];
  return K.label(b, id, t, P(c, q), A(S[0], S[1]), S[2] as any);
};

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
const into = (b: Clock, t: number) => clamp((t - b.settleEnd) / .8);
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}
const fr = (t: number) => frame(poseOf(t));
/** where the velocity arrow starts: ahead of the leading end (nose or engines), or beside the upper body in the landing */
function velAt(f: ReturnType<typeof frame>, ps: Pose): V3 {
  if (ps.s >= .8) return add(add(f.T, mul(f.a, -.9)), mul(f.p, R + .5));
  const tg = tangent(ps.s), vd: V3 = add(mul(RIGHT, tg[0]), [0, 0, tg[1]]), d = vd[0] * f.a[0] + vd[1] * f.a[1] + vd[2] * f.a[2], k = clamp(.5 + d * 1.5);
  return add(add(f.E, mul(f.ab, -.35)), mul(f.a, k * (H + BELL + .7)));
}
/** where the drag arrow starts: beside the leading (engine) end */
const dragAt = (f: ReturnType<typeof frame>) => add(add(f.B, mul(f.a, .3)), mul(f.p, R + .35));
const capWide = (c: Cam) => skyCap(c, 13, 6, 3, 20);
const capHigh = (c: Cam) => skyCap(c, 13.5, 13, 7, 20.2);
const capLow = (c: Cam) => skyCap(c, 13, 6, 3, 20);
const capPad = (c: Cam) => skyCap(c, 4.2, 6, -2.6, 11.6);

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'power',
    text: 'A giant rocket tried this week to bring both its stages home. How does a falling rocket land upright?',
    shot: C.pad,
    items: [NTS, { id: 'bs', text: 'A BOOSTER', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'bs', t, c, fr(t).C, 'L1'), capPad(c)); },
  },
  sep: {
    acc: 'signal',
    text: 'When the booster drops away from the rest of the rocket, it is still racing upwards and away from its launch site.',
    shot: C.wide,
    items: [NTS, { id: 'us', text: 'UPPER STAGE', at: .9 }, { id: 'cl', text: 'STILL CLIMBING', at: 2.4 }],
    view: (b, t) => {
      const c = b.cam(t), f = fr(t), ps = poseOf(t), uq = add(f.T, mul(f.a, .25 + 2.6 * ps.up + 1.4));
      return view(b, t, c, ntsTag(b, t) + (ps.up < .78 ? labAt(b, 'us', t, c, uq, 'US') : '') + labAt(b, 'cl', t, c, add(velAt(f, ps), mul([.7071 * tangent(ps.s)[0], -.7071 * tangent(ps.s)[0], tangent(ps.s)[1]], 1.3 * speed(ps.s))), 'R2'), capWide(c), undefined, { vel: into(b, t), trail: into(b, t) });
    },
  },
  flip: {
    acc: 'air',
    text: 'Small thrusters, or its swivelling engines, turn it round until its engines point the way it is travelling.',
    shot: C.high,
    items: [NTS, { id: 'th', text: 'THRUSTERS', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'th', t, c, add(f.T, mul(f.a, -.15)), 'TH'), capHigh(c), undefined, { vel: 1, trail: 1, ground: 1 - into(b, t) }); },
  },
  boost: {
    acc: 'power',
    text: 'A short engine burn, the boostback, cancels its speed away from the pad and sends it heading back towards it.',
    shot: C.high,
    items: [NTS, { id: 'bb', text: 'BOOSTBACK BURN', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'bb', t, c, add(f.E, mul(f.a, -.9)), 'R1'), capHigh(c), undefined, { vel: 1, th: 1, trail: 1, ground: 0 }); },
  },
  falls: {
    acc: 'air',
    text: 'Engines off, it falls tail first. Lower down the air is thicker, so at the same speed it meets more drag.',
    shot: C.wide,
    items: [NTS, { id: 'dg', text: 'DRAG', at: 1.2 }, { id: 'wt', text: 'WEIGHT', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'dg', t, c, add(dragAt(f), mul(add(mul(RIGHT, -tangent(fr(t) && poseOf(t).s)[0]), [0, 0, -tangent(poseOf(t).s)[1]]), .25 + 1.2 * speed(poseOf(t).s))), 'DG') + labAt(b, 'wt', t, c, add(add(f.C, mul(f.p, -(R + .45))), [0, 0, -1.2]), 'L2'), capWide(c), undefined, { vel: 1, wt: into(b, t), dr: into(b, t), trail: 1 - into(b, t) }); },
  },
  fins: {
    acc: 'structure',
    text: 'Lattice-shaped fins near its top tilt to steer it, guiding it down towards the landing pad.',
    shot: C.low,
    items: [NTS, { id: 'gf', text: 'GRID FINS', at: 1.2 }, { id: 'pd', text: 'LANDING PAD', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'gf', t, c, A(add(f.T, mul(f.p, -(R + .5))), add(add(f.T, mul(f.a, -.3)), mul(f.p, R + .62))) as V3, 'GF') + (has(b, 'pd') ? K.label(b, 'pd', t, P(c, at(PAD_R * .7, 0)), A([560, 1035], [880, 1330]), A('start', 'end') as any) : ''), capLow(c), undefined, { vel: 1, finLit: litK(b, t), padLit: has(b, 'pd') ? 1 : 0 }); },
  },
  burn: {
    acc: 'power',
    text: 'Near the ground the engines light again. Their thrust is bigger than its weight, so the falling rocket slows down.',
    short: 'Near the ground the engines light again. Thrust bigger than its weight slows the falling rocket down.',
    shot: C.pad,
    items: [NTS, { id: 'tr', text: 'THRUST', at: 1.2 }, { id: 'w2', text: 'WEIGHT', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'tr', t, c, add(f.E, mul(f.ab, .5)), 'B2') + labAt(b, 'w2', t, c, add(add(f.C, mul(f.p, -(R + .45))), [0, 0, -1.2]), 'L1'), capPad(c), undefined, { vel: 1, wt: into(b, t), th: into(b, t) }); },
  },
  gimbal: {
    acc: 'power',
    text: 'The engines swivel to tilt their thrust, turning the rocket so that it stays upright.',
    shot: C.pad,
    items: [NTS, { id: 'gm', text: 'ENGINES SWIVEL', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'gm', t, c, f.E, 'L1'), capPad(c), undefined, { th: 1 }); },
  },
  hover: {
    acc: 'power',
    text: 'It cannot afford to hover: every second its engines hold it up wastes fuel, so the burn is kept short and late.',
    shot: C.pad,
    items: [NTS, { id: 'fu', text: 'FUEL', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t), ok = into(b, t); return view(b, t, c, ntsTag(b, t) + metersSVG(t, ok, ps, { fuel: 1 }) + (has(b, 'fu') ? K.label(b, 'fu', t, meterTop(1, ps), A([330, 520], [90, 1060]), 'start') : ''), capPad(c), undefined, { vel: 1 }); },
  },
  zero: {
    acc: 'signal',
    text: 'It is timed so its speed falls to zero at exactly the moment it reaches the ground.',
    shot: C.pad,
    items: [NTS, { id: 'sp', text: 'SPEED', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t), ok = into(b, t); return view(b, t, c, ntsTag(b, t) + metersSVG(t, ok, ps, { spd: 1 }) + (has(b, 'sp') ? K.label(b, 'sp', t, meterTop(0, ps), A([110, 470], [110, 1000]), 'start') : ''), capPad(c), undefined, { vel: 1 }); },
  },
  touch: {
    acc: 'structure',
    text: 'Legs soak up the landing, and the booster can be checked, refuelled and flown again, not thrown away.',
    shot: C.pad,
    items: [NTS, { id: 'lg', text: 'LANDING LEGS', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), f = fr(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'lg', t, c, add(add(f.B, mul(f.a, -.6)), mul(f.p, -(R + .75))), 'L1'), capPad(c), undefined, { legLit: litK(b, t) }); },
  },
  'r-turn': {
    acc: 'power',
    text: 'After it drops away, the booster turns round and burns its engines to head back towards its launch site.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), capWide(c), undefined, { vel: 1, trail: 1 }); },
  },
  'r-fall': {
    acc: 'air',
    text: 'It falls tail first, slowed by the air’s drag and steered by its fins.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), capWide(c), undefined, { vel: 1, dr: 1 }); },
  },
  'r-burn': {
    acc: 'power',
    text: 'A late burn, swivelling to stay upright, brings its speed to zero just as it lands.',
    shot: C.pad, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), capPad(c), undefined, { th: 1 }); },
  },
  hold: {
    acc: 'signal', text: '', shot: C.pad, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: {}, over: ntsTag(b, t) }; },
  },
};

const world: K.World = { slug: 'booster-landing', title: 'How a falling rocket lands *upright*', beats, draw, setup };
export default world;
