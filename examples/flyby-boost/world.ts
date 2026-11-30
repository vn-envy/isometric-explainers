/* How a flyby flings a spacecraft: ONE world, opened in place, and its beat library (SCHEMATIC: a patch of space in the
 * plane of Earth's orbit, nothing to scale; the NOT TO SCALE tag stays up). Level L1: EARTH and a PROBE that swings past
 * it on a curved path. SEEN FROM EARTH (Earth held still) the probe falls in, speeds up, swings round behind Earth and
 * climbs out at the speed it came in with: only its direction changes (arrows of equal length). SEEN FROM THE SUN, Earth
 * is racing along its orbit (a long arrow); add that motion to the probe's way in and way out (arrows tip to tail) and
 * the bend has turned the probe along with Earth, so it leaves faster. Passing in front instead slows it. A BURN at the
 * closest point, where it is fastest, adds the most energy for the fuel; together they send it towards MARS. Every
 * number on screen is an item's or a caption's text; script.md sources each. */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, live, accent, page, SW } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];

/* ================= the world: a plane of space, X along Earth's motion (screen right), Y away (screen up) ================= */
const RIGHT: V3 = [.7071, -.7071, 0], AWAY: V3 = [-.7071, -.7071, 0];
const at = (X: number, Y: number, Z = 0): V3 => [RIGHT[0] * X + AWAY[0] * Y, RIGHT[1] * X + AWAY[1] * Y, Z];
const R_E = 1.05;                                   // Earth (drawn far larger than to scale)
/** the probe's path seen from Earth: a hyperbola, closest point behind Earth (-X), arms opening towards +X */
function conic(rp: number, e: number, rmax: number, side: 1 | -1) {
  const p = rp * (1 + e), thMax = Math.acos(Math.max(-1, Math.min(1, (p / rmax - 1) / e))), N = 360;
  const th: number[] = [], cum: number[] = [0];
  for (let i = 0; i <= N; i++) th.push(-thMax + 2 * thMax * i / N);
  const r = (t: number) => p / (1 + e * Math.cos(t));
  for (let i = 1; i <= N; i++) { const m = (th[i] + th[i - 1]) / 2; cum.push(cum[i - 1] + r(m) * r(m)); }
  const tot = cum[N];
  /** where it is at a fraction k of the time from the first point to the last (equal areas in equal times) */
  return (k: number): [number, number] => {
    const target = clamp(k) * tot; let lo = 0, hi = N;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid; else hi = mid; }
    const f = (target - cum[lo]) / Math.max(1e-9, cum[hi] - cum[lo]), t = lerp(th[lo], th[hi], f), rr = r(t), phi = Math.PI + side * t;
    return [side * rr * Math.cos(phi) * -1 * -1, rr * Math.sin(phi)];
  };
}
const BEHIND = conic(1.9, 1.35, 6.5, 1);              // passes behind Earth: speeds up (seen from the Sun)
const FRONT = (k: number): [number, number] => { const q = BEHIND(k); return [-q[0], q[1]]; };   // the mirror: passes in front
const SECOND = conic(1.6, 1.35, 6.5, 1);              // the twin, two days later, a little closer
const EARTH_RUN = 7;                                // how far Earth moves (seen from the Sun) during one pass
const relAt = (path: (k: number) => [number, number], k: number) => path(k);
/** a direction (unit, in X/Y) of travel along a path at fraction k */
const dirAt = (path: (k: number) => [number, number], k: number): [number, number] => { const a = path(clamp(k - .01)), b = path(clamp(k + .01)); const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };

/* ================= what is on screen, per beat ================= */
type Pose = { k: number; sun: number; path?: 'b' | 'f'; op: number; ex?: number };
let TL: Timeline | null = null;
const lin = (b: Clock, t: number) => clamp((t - b.a) / Math.max(1, b.b - b.a));
/** from when the caption comes up to just before the beat ends, steadily */
const run = (b: Clock, t: number) => clamp((t - b.textAt + .2) / Math.max(4, b.b - b.textAt - 1.2));
/** a pass played on a loop through a beat (for the beats that only look at it) */
const loop = (t: number, per = 9) => ((t / per) % 1);
const POSE: Record<string, (b: Clock, t: number) => Omit<Pose, 'op'>> = {
  hook: (b, t) => ({ k: lerp(.02, .98, inOut(clamp((t - b.a - .6) / Math.max(4, b.b - b.a - 1.6)))), sun: 1 }),
  twins: (b, t) => ({ k: loop(t, 10), sun: 0 }),
  falls: (b, t) => ({ k: lerp(.05, .5, run(b, t)), sun: 0 }),
  same: (b, t) => ({ k: lerp(.5, .97, run(b, t)), sun: 0 }),
  // Earth (with the waiting probe and its path) glides along its orbit, arriving where the next beat's pass starts
  moving: (b, t) => ({ k: .02, sun: 1, ex: lerp(A(-4.2, -5.6), 0, inOut(clamp((t - b.a - .4) / Math.max(4, b.b - b.a - 1.4)))) }),
  adds: (b, t) => ({ k: lerp(.02, .98, run(b, t)), sun: 1 }),
  planet: (b, t) => ({ k: .98, sun: 1 }),
  // stops just past the closest point: Earth, catching up, would otherwise run over the trail
  brake: (b, t) => ({ k: lerp(.02, .55, run(b, t)), sun: 1, path: 'f' }),
  burn: (b, t) => ({ k: lerp(.3, .62, run(b, t)), sun: 0 }),
  oberth: (b, t) => ({ k: .55, sun: 0 }),
  aim: (b, t) => ({ k: lerp(.55, .99, run(b, t)), sun: 1 }),
  'r-same': (b, t) => ({ k: lin(b, t), sun: 0 }),
  'r-adds': (b, t) => ({ k: lin(b, t), sun: 1 }),
  'r-burn': (b, t) => ({ k: lerp(.35, .7, lin(b, t)), sun: 0 }),
};
const rawPose = (b: Clock, t: number): Omit<Pose, 'op'> => (POSE[b.id] ? POSE[b.id](b, t) : { k: loop(t, 10), sun: 0 });
const same = (a: Omit<Pose, 'op'>, b: Omit<Pose, 'op'>) => Math.abs(a.k - b.k) < .03 && a.sun === b.sun && (a.path ?? 'b') === (b.path ?? 'b') && Math.abs((a.ex ?? 0) - (b.ex ?? 0)) < .05;
function poseOf(t: number): Pose {
  if (!TL) return { k: loop(t, 10), sun: 0, op: 1 };
  const bs = TL.beats;
  if (!bs.length || t < bs[0].a) return { k: .02, sun: 1, op: 1 };
  let b: Clock | null = null; try { b = TL.clockAt(t); } catch { b = null; }
  if (!b) return { k: loop(t, 10), sun: 0, op: 1 };
  const self = b.id === 'hold' && b.prev ? b.prev : b, tt = b.id === 'hold' ? Math.min(t, self.b) : t, base = rawPose(self, tt);
  const idx = bs.findIndex(x => x.id === self.id), next = idx >= 0 ? bs[idx + 1] : undefined;
  let op = 1;
  if (b.id !== 'hold' && self.prev && !same(rawPose(self.prev, self.prev.b), rawPose(self, self.a))) op *= clamp((t - self.a - .2) / .8);
  if (b.id !== 'hold' && next && next.id !== 'hold' && !same(rawPose(self, self.b), rawPose(next, next.a))) op *= clamp((self.b - t - .2) / .8);
  return { ...base, op };
}
function setup(T: Timeline) { TL = T; }
/** Earth's place (seen from the Sun it runs along +X during the pass; seen from Earth it stays put) */
const shiftX = (ps: Pose) => ps.ex ?? 0;
const earthX = (ps: Pose) => ps.sun * EARTH_RUN * (ps.k - .5) + shiftX(ps);
const pathOf = (ps: Pose) => (ps.path === 'f' ? FRONT : BEHIND);
const probeXY = (ps: Pose): [number, number] => { const r = relAt(pathOf(ps), ps.k); return [r[0] + earthX(ps), r[1]]; };

/* ================= drawing ================= */
type WS = { future?: number; lit?: string; litK?: number; vin?: number; vout?: number; earthV?: number; sum?: number; burn?: number; bars?: number; mars?: number; twin?: number; ghostF?: number; shrink?: number };
const sphereSVG = (c: Cam, ctr: V3, r: number, role: string, rim: string) => {
  const p = scr(c, ctr), R = 1.2247 * r * c.k, id = K.uid('er'), hc = [p[0] - R * .38, p[1] - R * .42];
  return `<defs><radialGradient id="${id}" cx="${f1(hc[0])}" cy="${f1(hc[1])}" r="${f1(R * .7)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${col(role, 'glint')}" stop-opacity=".45"/><stop offset="1" stop-color="${col(role, 'glint')}" stop-opacity="0"/></radialGradient></defs>` +
    `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(R)}" fill="${col(role, 'body')}"/><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(R)}" fill="url(#${id})" stroke="${rim}" stroke-width="${f1(2.6 * SW)}"/>`;
};
function probeSVG(c: Cam, q: V3, op: number, ink: string) {
  if (op <= .003) return '';
  const p = scr(c, q), u = A(9, 10), PG = page();
  return `<g${K.opAttr(op)}><rect x="${f1(p[0] - 3.3 * u)}" y="${f1(p[1] - .6 * u)}" width="${f1(2.1 * u)}" height="${f1(1.2 * u)}" fill="${ink}" stroke="${PG.ink}" stroke-width="1.2"/><rect x="${f1(p[0] + 1.2 * u)}" y="${f1(p[1] - .6 * u)}" width="${f1(2.1 * u)}" height="${f1(1.2 * u)}" fill="${ink}" stroke="${PG.ink}" stroke-width="1.2"/><rect x="${f1(p[0] - u)}" y="${f1(p[1] - u)}" width="${f1(2 * u)}" height="${f1(2 * u)}" fill="${PG.surface}" stroke="${PG.ink}" stroke-width="2"/></g>`;
}
/** an arrow on the plane from (X,Y) along (dx,dy) */
function arrow(c: Cam, X: number, Y: number, dx: number, dy: number, colr: string, w: number, op: number) {
  if (op <= .01) return '';
  const a = scr(c, at(X, Y, .02)), b = scr(c, at(X + dx, Y + dy, .02));
  return pathEl([a, b], colr, w * SW, { op, cap: 'round' }) + K.arrowHead(b, a, colr, 12 + 2 * w, op);
}
const LV = 2.6, LW = 3.1;                            // arrow lengths: the probe's speed far from Earth, Earth's speed
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page(), ps = poseOf(t), lk = (id: string) => (ws.lit === id ? ws.litK ?? 1 : 0);
  K.setLOD(c.k);
  let s = '';
  // the plane: a faint grid (it slides past while Earth is held still, so the motion reads)
  const gc = col('air', 'stroke'), slide = ps.sun > .5 ? 0 : -((t * .9) % 2);
  const a1 = TL && TL.beats.length ? TL.beats[0].a : 4, tp = t < a1 ? .5 * (.5 - .5 * Math.cos(2 * Math.PI * t / 2.6)) * clamp((a1 - t) / 1) : 0;
  for (let i = -6; i <= 6; i++) {
    const X = i * 2 + slide;
    s += pathEl([scr(c, at(X, -8)), scr(c, at(X, 8))], gc, 1 * SW, { op: .35 + tp }) + pathEl([scr(c, at(-12, i * 1.33)), scr(c, at(12, i * 1.33))], gc, 1 * SW, { op: .35 + tp });
  }
  // Earth's orbit (the line it runs along, seen from the Sun) and its motion
  const ex = earthX(ps), oc = col('water', 'stroke');
  if (ps.sun > .5) s += pathEl([scr(c, at(-12, 0)), scr(c, at(12, 0))], oc, 1.8 * SW, { dash: '12 9', op: .8 });
  // the path: the whole curve (dashed), then the part already flown (solid)
  const path = pathOf(ps), pc = K.markOn('signal', PG.bg, 3.2), pts: number[][] = [], done: number[][] = [];
  for (let i = 0; i <= 120; i++) { const kk = i / 120, r = path(kk), xx = r[0] + ps.sun * EARTH_RUN * (kk - .5) + shiftX(ps), q = scr(c, at(xx, r[1])); pts.push(q); if (kk <= ps.k) done.push(q); }
  s += pathEl(pts, pc, 1.8 * SW, { dash: '8 8', op: .55 * ps.op * (ws.future ?? 1) }) + pathEl(done, pc, 3 * SW, { op: ps.op });
  K.mark('path', pc, ps.op, PG.bg);
  // the mirror pass in front, faint (brake beat)
  if ((ws.ghostF ?? 0) > .01) { const gp: number[][] = []; for (let i = 0; i <= 80; i++) { const kk = i / 80, r = BEHIND(kk); gp.push(scr(c, at(r[0] + ps.sun * EARTH_RUN * (kk - .5), r[1]))); } s += pathEl(gp, pc, 1.6 * SW, { dash: '4 8', op: .45 * ws.ghostF! }); }
  // the twin's pass two days later (closer), faint
  if ((ws.twin ?? 0) > .01) { const tw: number[][] = []; for (let i = 0; i <= 80; i++) { const r = SECOND(i / 80); tw.push(scr(c, at(r[0], r[1]))); } const tc = K.markOn('power', PG.bg, 3); s += pathEl(tw, tc, 2.4 * SW, { op: ws.twin!, dash: '10 6' }); K.mark('twin', tc, ws.twin!, PG.bg); }
  // Earth
  s += sphereSVG(c, at(ex, 0, 0), R_E, 'water', lk('earth') > .5 ? accent('water') : K.markOn('water', PG.bg, 3));
  K.mark('earth', K.markOn('water', PG.bg, 3), 1, PG.bg);
  // Earth's own motion (seen from the Sun)
  const ev = (ws.earthV ?? 0), wc = K.markOn('power', PG.bg, 3.2), lwN = LW * (1 - .06 * (ws.shrink ?? 0));
  if (ev > .01) { s += arrow(c, ex + R_E * 1.2, 0, lwN, 0, wc, 4, ev); K.mark('earth-motion', wc, ev, PG.bg); }
  // the probe, and the burn at its closest point
  const pq = probeXY(ps), q3 = at(pq[0], pq[1], .05);
  const bu = ws.burn ?? 0;
  if (bu > .01) {
    const d = dirAt(path, ps.k), bc = K.markOn('power', PG.bg, 3.4);
    for (let i = 0; i < 14; i++) { const ph = (t * 2.2 + i / 14) % 1, sp = ((i * 37) % 10) / 10 - .5; const p = scr(c, at(pq[0] - d[0] * (.5 + 2.2 * ph) + sp * .5 * ph * -d[1], pq[1] - d[1] * (.5 + 2.2 * ph) + sp * .5 * ph * d[0], .05)); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(c.k * .09 * (1 + ph))}" fill="${bc}"${K.opAttr(bu * ps.op * (1 - ph))}/>`; }
    K.mark('burn', bc, bu * ps.op, PG.bg);
  }
  s += probeSVG(c, q3, ps.op, K.markOn('signal', PG.bg, 3));
  K.mark('probe', K.markOn('signal', PG.bg, 3), ps.op, PG.bg);
  K.moving('probe', c, [add3(q3, [.8, .8, 0]), add3(q3, [-.8, -.8, 0])]);
  // the speed arrows: in and out (seen from Earth, equal); added to Earth's motion (seen from the Sun)
  const vi = ws.vin ?? 0, vo = ws.vout ?? 0, sm = ws.sum ?? 0, ac = K.markOn('signal', PG.bg, 3.4), rc = PG.ink;
  const din = dirAt(path, .02), dout = dirAt(path, .98), pin = path(0), pout = path(1);
  const ex0 = ps.sun * EARTH_RUN * (0 - .5) + shiftX(ps), ex1 = ps.sun * EARTH_RUN * (1 - .5) + shiftX(ps);
  if (vi > .01) { s += arrow(c, pin[0] + ex0, pin[1], din[0] * LV, din[1] * LV, ac, 3.4, vi); K.mark('v-in', ac, vi, PG.bg); }
  if (vo > .01) { s += arrow(c, pout[0] + ex1, pout[1], dout[0] * LV, dout[1] * LV, ac, 3.4, vo); K.mark('v-out', ac, vo, PG.bg); }
  if (sm > .01) {
    // tip to tail: the probe's own arrow, then Earth's motion from its tip, then the total (ink, thick)
    const tail = (x: number, y: number, d: [number, number]) => { const tx = x + d[0] * LV, ty = y + d[1] * LV; const ux = d[0] * LV + lwN * .62, uy = d[1] * LV, ul = Math.hypot(ux, uy), sh = Math.max(.2, 1 - .38 / ul); return arrow(c, tx, ty, lwN * .62, 0, wc, 3, sm) + arrow(c, x, y, ux * sh, uy * sh, rc, 4.2, sm); };
    s += tail(pin[0] + ex0, pin[1], din) + tail(pout[0] + ex1, pout[1], dout);
    K.mark('total', rc, sm, PG.bg);
  }
  // Mars, far off along the way out
  const mo = ws.mars ?? 0;
  if (mo > .01) { const mq = at(pout[0] + ex1 + 1.5, pout[1] - 2.5, 0), mp = scr(c, mq), mc = K.markOn('ground', PG.bg, 3); s += pathEl([scr(c, at(pout[0] + ex1, pout[1])), mp], mc, 2 * SW, { dash: '6 8', op: mo }) + `<circle cx="${f1(mp[0])}" cy="${f1(mp[1])}" r="${f1(A(14, 15))}" fill="${col('ground', 'body')}" stroke="${mc}" stroke-width="3"${K.opAttr(mo)}/>`; K.mark('mars', mc, mo, PG.bg); }
  return s;
}
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/* ================= the energy bars (the oberth beat): the same burn far out, and at the closest point ================= */
function barsSVG(t: number, op: number) {
  if (op <= .01) return '';
  const PG = page(), x0 = A(1160, 640), y0 = A(416, 1420), w = A(60, 56), gap = A(170, 150), H = A(200, 150), bc = K.markOn('power', PG.bg, 3.4);
  const grow = clamp((op - .2) / .8), hs = [H * .38 * grow, H * .95 * grow];
  let s = `<g${K.opAttr(op)}>`;
  hs.forEach((h, i) => { const x = x0 + i * gap; s += `<rect x="${f1(x)}" y="${f1(y0 - H)}" width="${f1(w)}" height="${f1(H)}" fill="${PG.bg}" stroke="${PG.ink}" stroke-width="2"/><rect x="${f1(x)}" y="${f1(y0 - h)}" width="${f1(w)}" height="${f1(h)}" fill="${bc}"/>`; });
  s += '</g>';
  K.mark('energy-bars', bc, op, PG.bg);
  return s;
}

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  /** the pass, Earth in the middle; the caption on the right (16:9) or above (9:16) */
  wide: () => A(cam(42, at(0, 0), 480, 600), cam(36, at(0, 0), 500, 1150)),
  /** closer on Earth and the closest point */
  near: () => A(cam(64, at(-1.2, 0), 520, 600), cam(52, at(-1.2, 0), 500, 1080)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on a grid corner (still) */
const gridCap = (c: Cam) => A(capH(P(c, at(9, 6)), 'right', { x: 1180 }), capV(P(c, at(0, 8)), 'top'));
/** close up: a still point right of Earth (16:9), above it (9:16) */
const nearCap = (c: Cam) => A(capH(P(c, at(5, -.5)), 'right', { x: 1180 }), capV(P(c, at(0, 6)), 'top'));
const SPOT: Record<string, [number[], number[], 'start' | 'end']> = {
  R1: [[1000, 230], [600, 870], 'start'], R2: [[1000, 300], [600, 940], 'start'],
  L1: [[90, 290], [70, 870], 'start'], L2: [[90, 360], [70, 940], 'start'],
  B1: [[90, 880], [70, 1385], 'start'], B2: [[520, 920], [520, 1400], 'end'],
  AD: [[1010, 900], [700, 1450], 'start'],
};
const labAt = (b: Clock, id: string, t: number, c: Cam, q: V3, spot: keyof typeof SPOT) => {
  if (!has(b, id)) return '';
  const S = SPOT[spot];
  return K.label(b, id, t, P(c, q), A(S[0], S[1]), S[2] as any);
};
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };
/** the frame chip: who is watching (Earth or the Sun) */
const FRAME_E = { id: 'fe', text: 'SEEN FROM EARTH', phase: 'reveal' as const, at: .2, until: 'keep' as const };
const FRAME_S = { id: 'fs', text: 'SEEN FROM THE SUN', phase: 'reveal' as const, at: .2, until: 'keep' as const };
const frameTag = (b: Clock, t: number) => { const id = has(b, 'fe') ? 'fe' : has(b, 'fs') ? 'fs' : ''; if (!id) return ''; const p = A([K.FR.safe.x0 + 4, 215], [K.FR.safe.x0 + 4, 795]); return K.tagItem(b, id, t, p[0], p[1], 'start'); };
const tags = (b: Clock, t: number) => ntsTag(b, t) + frameTag(b, t);

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
const into = (b: Clock, t: number) => clamp((t - b.settleEnd) / .8);
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}
const probeNow = (t: number): V3 => { const p = probeXY(poseOf(t)); return at(p[0], p[1], .05); };
/** A PROBE: the plate travels with the probe, always on the side away from Earth */
const probeTag = (b: Clock, t: number, c: Cam) => {
  if (!has(b, 'pr')) return '';
  // away from Earth, leaning left (away from the caption); the centred plate moves continuously (no side switch)
  const q = P(c, probeNow(t)), e = P(c, at(earthX(poseOf(t)), 0)), l = Math.hypot(q[0] - e[0], q[1] - e[1]) || 1;
  const rx = (q[0] - e[0]) / l - .5, ry = (q[1] - e[1]) / l, m = Math.hypot(rx, ry) || 1, vx = rx / m, vy = ry / m, L = A(90, 80) + A(70, 135) * Math.abs(vx);
  return K.label(b, 'pr', t, q, [q[0] + vx * L, q[1] + vy * L], 'middle');
};
const pinEnd = (sun: number): V3 => { const p = BEHIND(0), d = dirAt(BEHIND, .02); return at(p[0] + sun * EARTH_RUN * -.5 + d[0] * LV * .6, p[1] + d[1] * LV * .6); };
/** the exit sum (seen from the Sun): a point a fraction f along Earth's leg, or along the total */
const exitLeg = (f: number): V3 => { const p = BEHIND(1), d = dirAt(BEHIND, .98); return at(p[0] + EARTH_RUN * .5 + d[0] * LV + LW * .62 * f, p[1] + d[1] * LV, .02); };
const exitTotal = (f: number): V3 => { const p = BEHIND(1), d = dirAt(BEHIND, .98); return at(p[0] + EARTH_RUN * .5 + (d[0] * LV + LW * .62) * f, p[1] + d[1] * LV * f, .02); };
const poutEnd = (sun: number): V3 => { const p = BEHIND(1), d = dirAt(BEHIND, .98); return at(p[0] + sun * EARTH_RUN * .5 + d[0] * LV * .6, p[1] + d[1] * LV * .6); };

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'signal',
    text: 'Two Mars probes just swung past Earth, firing their engines at the closest point. How does a flyby fling a spacecraft?',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'pr', text: 'A PROBE', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t) + probeTag(b, t, c), gridCap(c), undefined, { earthV: 1 }); },
  },
  twins: {
    acc: 'power',
    text: 'The twin probes made their passes two days apart, on 7 and 9 November, about 1,600 and 1,050 km above Earth.',
    shot: C.wide,
    items: [NTS, FRAME_E, { id: 't1', text: 'FIRST, 7 NOV', at: 1.2 }, { id: 't2', text: 'SECOND, 9 NOV', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t), p1 = BEHIND(.5), p2 = SECOND(.5); return view(b, t, c, tags(b, t) + labAt(b, 't1', t, c, at(p1[0] - .3, p1[1] + .6), 'L1') + labAt(b, 't2', t, c, at(p2[0] + .2, p2[1] - .5), 'B1'), gridCap(c), undefined, { twin: into(b, t) }); },
  },
  falls: {
    acc: 'signal',
    text: 'As a probe nears a planet, it falls towards it and speeds up, moving fastest at its closest point.',
    shot: C.wide,
    items: [NTS, FRAME_E, { id: 'cp', text: 'FASTEST HERE', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), p = BEHIND(.5); return view(b, t, c, tags(b, t) + labAt(b, 'cp', t, c, at(p[0], p[1]), 'L2'), gridCap(c)); },
  },
  same: {
    acc: 'signal',
    text: 'Seen from the planet, it climbs back out and slows to the speed it came in with. Only its direction changes.',
    shot: C.wide,
    items: [NTS, FRAME_E, { id: 'si', text: 'SPEED IN', at: 1.2 }, { id: 'so', text: 'SAME SPEED OUT', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t) + labAt(b, 'si', t, c, pinEnd(0), 'R1') + labAt(b, 'so', t, c, poutEnd(0), 'B2'), gridCap(c), undefined, { vin: into(b, t), vout: into(b, t) }); },
  },
  moving: {
    acc: 'power',
    text: 'But the planet itself is racing round the Sun. Earth moves at about 30 kilometres every second.',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'ev', text: 'ABOUT 30 KM/S', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t); return view(b, t, c, tags(b, t) + labAt(b, 'ev', t, c, at(earthX(ps) + R_E * 1.2 + LW * .6, 0, .02), 'B2'), gridCap(c), 'earth', { earthV: 1 }); },
  },
  adds: {
    acc: 'power',
    text: 'Seen from the Sun, the bend swings the probe to head the way the planet moves, so it leaves faster than it came.',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'ad', text: 'EARTH’S MOTION', at: 1.2 }, { id: 'fo', text: 'FASTER OUT', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t) + labAt(b, 'ad', t, c, exitLeg(.5), 'AD') + labAt(b, 'fo', t, c, exitTotal(.5), 'B2'), gridCap(c), undefined, { earthV: 1, sum: into(b, t), vin: 1, vout: 1 }); },
  },
  planet: {
    acc: 'water',
    text: 'The extra speed comes from the planet’s own motion round the Sun, but the planet’s loss is far too small to measure.',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'tl', text: 'TOO SMALL TO MEASURE', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t); return view(b, t, c, tags(b, t) + labAt(b, 'tl', t, c, at(earthX(ps) + R_E * 1.2 + LW * .5, 0, .02), 'B2'), gridCap(c), 'earth', { earthV: 1, shrink: into(b, t), sum: 1, vin: 1, vout: 1 }); },
  },
  brake: {
    acc: 'water',
    text: 'Pass ahead of the planet instead, and the same trick slows a probe down.',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'fr', text: 'PASSING AHEAD', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t), p = FRONT(.5); return view(b, t, c, tags(b, t) + labAt(b, 'fr', t, c, at(p[0] + earthX({ ...ps, k: .5 }), p[1]), 'R1'), gridCap(c), undefined, { earthV: 1, ghostF: 1 }); },
  },
  burn: {
    acc: 'power',
    text: 'These probes also fired their engines for about 9 minutes at the closest point, where they were moving fastest.',
    short: 'The two probes also fired their engines for about 9 minutes at the closest point, where they were fastest.',
    shot: C.near,
    items: [NTS, FRAME_E, { id: 'bn', text: 'ENGINE BURN', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t); const near = Math.abs(ps.k - .5) < .1 ? 1 : clamp(1 - (Math.abs(ps.k - .5) - .1) / .05); return view(b, t, c, tags(b, t) + labAt(b, 'bn', t, c, probeNow(t), 'L1'), nearCap(c), undefined, { burn: near }); },
  },
  oberth: {
    acc: 'power',
    text: 'A burn adds more energy when a craft is already fast, so firing at the closest point gets more from the fuel.',
    shot: C.near,
    items: [NTS, FRAME_E, { id: 'ea', text: 'ENERGY ADDED', at: .6 }, { id: 'fo1', text: 'BURN FAR OUT', at: 1.2 }, { id: 'fo2', text: 'BURN AT CLOSEST POINT', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t), x0 = A(1160, 640), y0 = A(416, 1420), w = A(60, 56), gap = A(170, 150), H = A(200, 150), ok = into(b, t);
      const bar = (i: number, id: string, plate: number[], anc: string) => (has(b, id) ? K.label(b, id, t, [x0 + i * gap + w / 2, y0 - H * (i ? .95 : .38) * ok], plate, anc as any) : '');
      return { level: 'L1', cam: c, ws: { burn: 1, future: 1 - ok }, over: tags(b, t) + barsSVG(t, ok) + (has(b, 'ea') ? K.tagItem(b, 'ea', t, x0 + (gap + w) / 2, y0 + A(36, 34), 'middle') : '') + bar(0, 'fo1', A([1130, 288], [600, 1335]), 'end') + bar(1, 'fo2', A([1250, 160], [945, 1205]), A('start', 'end') as string), cap: nearCap(c) };
    },
  },
  aim: {
    acc: 'signal',
    text: 'Gravity and the burn together bent and boosted each probe onto a course due to reach Mars in September 2027.',
    shot: C.wide,
    items: [NTS, FRAME_S, { id: 'ma', text: 'TOWARDS MARS', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), pout = BEHIND(1); return view(b, t, c, tags(b, t) + labAt(b, 'ma', t, c, at(pout[0] + EARTH_RUN * .5 + 1.5, pout[1] - 2.5), 'B2'), gridCap(c), undefined, { earthV: 1, mars: into(b, t) }); },
  },
  'r-same': {
    acc: 'signal',
    text: 'Seen from the planet, gravity alone just bends a probe’s path: it leaves at the speed it arrived.',
    shot: C.wide, push: 0, items: [NTS, FRAME_E],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t), gridCap(c), undefined, { vin: 1, vout: 1 }); },
  },
  'r-adds': {
    acc: 'power',
    text: 'Seen from the Sun, the bend swings it the way the planet moves, so it leaves faster.',
    shot: C.wide, push: 0, items: [NTS, FRAME_S],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t), gridCap(c), undefined, { earthV: 1, sum: 1, vin: 1, vout: 1 }); },
  },
  'r-burn': {
    acc: 'power',
    text: 'A burn at the closest point, where the probe is fastest, adds the most energy for the fuel.',
    shot: C.near, push: 0, items: [NTS, FRAME_E],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t), nearCap(c), undefined, { burn: 1 }); },
  },
  hold: {
    acc: 'signal', text: '', shot: C.wide, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: { earthV: 1, mars: 1 }, over: ntsTag(b, t) }; },
  },
};

const world: K.World = { slug: 'flyby-boost', title: 'How a flyby flings a *spacecraft*', beats, draw, setup };
export default world;
