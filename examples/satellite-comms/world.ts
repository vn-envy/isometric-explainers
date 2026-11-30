/* How satellites send and receive signals from Earth: ONE world, opened in place, and its beat library.
 * Levels: L1 a 110 m tile at Atlanta (the uplink station, five houses with dishes) with the satellite drawn x3 beyond
 * one scale break (NOT TO SCALE); L2 the same coordinates through a x7 magnifier, the bus opened by a section sweep
 * (the transponder chain); L0 Earth to scale with the geostationary ring; L3 the true-shape section of a rooftop dish.
 * Every number is in script.md. long.ts and short.ts pick beats from this library; the kit times them. */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
import * as W from './ground';
import * as E from './globe';
const { add, sub, mul, unit, scr, clamp, seg, inOut, lerp, f1, col, live, accent, page, A, camLerp } = K;
const path = K.path, DASH = K.DASH;
const REST = .35, frac = (t: number, a: number, d: number) => clamp((t - a) / d);

/* ================= shared states ================= */
const restUp = (t: number, op = REST): W.Beam => ({ op, phase: (t * 14) % W.SP_UP });
const restDn = (t: number, op = REST): W.Beam => ({ op, phase: (t * 14) % W.SP_DN });
const lockAll = () => 1;
const lockFrom = (t: number, t0: number) => (h: W.House) => clamp((t - t0 - Math.hypot(h.u - W.FC[0], h.v - W.FC[1]) / 45) / .35);
const sigD = () => live('signal'), sigS = () => accent('signal');

/* ================= cameras: one shot per subject, framed per aspect (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  wide: () => A(cam(5.0, [0, 0, 20], 960, 600), cam(5.6, [0, 0, 20], 560, 1260)),
  /** 16:9 'why': the globe sits left of centre so the caption has the right side */
  station: () => A(cam(14, W.DISH_C, 760, 680), cam(12, W.DISH_C, 640, 1220)),
  sat: () => A(cam(9.5, add(W.SAT, [0, 0, 3]), 430, 700), cam(6.2, add(W.SAT, [0, 0, 3]), 300, 860)),
  spread: () => A(cam(7, add(W.SAT, [0, 0, -14]), 700, 520), cam(6.2, add(W.SAT, [0, 0, -16]), 560, 1000)),
  roof: () => A(cam(9, [W.HERO.u - 1, W.HERO.v + 2, 8], 600, 640), cam(8.4, [W.HERO.u - 1, W.HERO.v + 2, 8], 470, 1200)),
  globe: () => A(cam(14.2, [0, 0, 0], 1000, 580), cam(8.6, [0, 0, 0], 540, 1110)),   // 9:16: the whole ring fits the width
  ring: () => A(cam(11.5, [0, 0, 0], 960, 560), cam(10.4, [0, 0, 0], 540, 1150)),
  why: () => A(cam(17, [0, 0, 0], 780, 500), cam(13, [0, 0, 0], 600, 1060)),
  // 9:16: the satellite would sit under the platform UI (bottom 22 %), so it stays just off the frame's bottom-left
  // and its downlink comes in from the corner; the footprint sits in the middle of the phone
  foot: () => A(cam(32, E.geo(E.FOOT.lat, E.FOOT.lon, 0), 1090, 640), cam(30, E.geo(E.FOOT.lat, E.FOOT.lon, 0), 600, 1200)),
  /** closer on the footprint, so its centre and its edge are far apart on screen */
  edge: () => A(cam(52, E.geo(E.FOOT.lat, E.FOOT.lon, 0), 1260, 600), cam(40, E.geo(E.FOOT.lat, E.FOOT.lon, 0), 560, 900)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const atl = (c: Cam, spin = 0) => scr(c, E.geo(E.LAT_ATL, E.LON_ATL, spin));

/* ================= the magnifier into the bus (beats catch / shift / power) ================= */
const BUB = () => A({ c: [1310, 560], r: 320 }, { c: [610, 1190], r: 300 });
const R1 = 46;
const SRC_C = W.L([0.5, 0, 1.4]);
const innerCam = (outer: Cam): Cam => { const B = BUB(); return { k: outer.k * B.r / R1, f: SRC_C, sx: B.c[0], sy: B.c[1] }; };
function satL2(c: Cam, t: number, st: W.ChainState, acc: string, o: { rxIn?: number; wings?: boolean; current?: number } = {}) {
  return W.drawW1(c, { t, noTile: true, sat: { lod: 'L2', st, acc }, satGhostExt: true, wingsLit: o.wings, rxIn: o.rxIn ? { op: o.rxIn, phase: (t * 9) % (W.SP_UP * .5) } : undefined }) + ((o.current ?? 0) > 0 ? current(c, t, o.current!, false) : '');
}
/** current from the +v wing along the yoke into the bus and down the cable to the TWT (power dashes, source -> load) */
function current(c: Cam, t: number, op: number, outer: boolean) {
  if (op <= 0) return '';
  const pc: V3[] = outer ? [W.L([0, W.SB + 12, 7.4]), W.L([0, W.SB, 7.4])] : [W.L([0, W.SB + 2.4, 7.4]), W.L([0, W.SB - .3, 7.4]), W.L([0, W.SB - .6, 5.0]), W.L([0, W.SB - .6, 1.0]), W.L([.3, 2.75, .85])];
  return K.current(pc.map(q => scr(c, q)), t * 2.7, { op, role: 'power' });
}
function sunRays(c: Cam, op: number, t: number) {
  if (op <= 0) return '';
  const dir: V3 = unit([-0.35, 0.1, -1]), segs: V3[][] = [];
  for (const sign of [-1, 1]) for (let i = 0; i < 3; i++) { const hit = W.L([0, sign * (W.SB + 4.8 + i * 5.3), 7.6]); segs.push([sub(hit, mul(dir, 10)), hit]); }
  return K.rays(c, segs, t, { op });
}
const satOuter = (c: Cam, t: number, o: Partial<W.W1O> = {}) => W.drawW1(c, { t, up: restUp(t), dn: restDn(t), lock: lockAll, ...o });
/** the bubble: draw-on from `t0`, leaving 0..1. Its ZOOM chip sits clear of the zoom cone's lines (QA holds the cone
 *  off the bubble's own chip too): 16:9 upper right of the rim, 9:16 upper left inside the cone, between the filter's
 *  and the mixer's plates */
function satBubble(b: Clock, t: number, outer: Cam, inner: (c: Cam) => string, t0: number, leaving: number, acc: string) {
  const B = BUB();
  return K.bubble({ src: scr(outer, SRC_C), r1: R1, c: B.c, r2: B.r, acc, chip: b.txt('zoom'), chipA: A(-1.2, -2.3), chipOp: b.op('zoom', t), chipId: 'zoom', inner: () => inner(innerCam(outer)) }, t - t0, leaving);
}
const tagV = (b: Clock, id: string, t: number, part: number[], y: number, anchor: 'start' | 'middle' | 'end' = 'middle', x0 = 0) =>
  K.label(b, id, t, part, [part[0] + x0, y], anchor);

/* ================= the beat library ================= */
const beats: Record<string, BeatDef> = {
  /* 01 the whole loop, once: up to the satellite, back down to the town */
  loop: {
    acc: 'signal', text: 'A dish sends a signal up to a satellite, which sends it back down to a whole region.',
    shot: C.wide,
    items: [{ id: 'nts', text: 'NOT TO SCALE', phase: 'reveal', at: .2, until: 'beat' },
      { id: 'up', text: 'UPLINK · 14.0 GHz', at: 1.6 }, { id: 'brk', text: '~37 400 km', at: 2.6, until: 'beat' }, { id: 'dn', text: 'DOWNLINK · 11.7 GHz', at: 3.6 }],
    view: (b, t) => {
      const c = b.cam(t), ul = W.upLen() + 8, dl = W.dnLen() + 6;
      const uA = b.at('up') - .6, dA = b.at('dn') - .6;
      const upHead = lerp(0, ul + 26, frac(t, uA, 1.6)), dnHead = lerp(0, dl + 30, frac(t, dA, 1.4));
      const upLive = t > uA && t < uA + 1.6, dnLive = t > dA && t < dA + 1.4;
      const paint = (c: Cam) => W.drawW1(c, { t, brk: b.op('brk', t), brkLabel: b.txt('brk'), brkId: 'brk', satLit: t > uA + 1.4 && t < dA + .3, lock: lockFrom(t, dA + 1.1),
        up: upLive ? { op: 1, phase: upHead, packet: [upHead - 26, upHead] } : restUp(t), dn: dnLive ? { op: 1, phase: dnHead, packet: [dnHead - 30, dnHead] } : restDn(t),
        upCone: REST, dnCone: REST });
      let over = '';
      const sp = scr(c, W.SAT);
      over += K.tagItem(b, 'nts', t, sp[0] - A(200, 60), sp[1] + A(110, 120), 'middle');
      const pu = scr(c, add(W.upSrc(), mul(W.AIM, Math.min(Math.max(upHead - 6, 20), W.upLen() - 4))));
      over += K.payload(b.txt('up'), pu, frac(t, uA, 1.6), sigS(), t, { id: 'up', alpha: b.op('up', t), anchor: 'left', dx: 30 });
      const pd = scr(c, add(W.dnSrc(), mul(W.dnAxis(), Math.min(Math.max(dnHead - 10, 24), dl - 40))));
      over += K.payload(b.txt('dn'), pd, frac(t, dA, 1.4), sigS(), t, { id: 'dn', alpha: b.op('dn', t), anchor: 'right', dx: -30 });
      const satC = scr(c, add(W.SAT, [W.SB, -W.SB, W.SH * .6])), town = scr(c, add(W.FC, [6, -6, 6]));
      return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH(town, 'right', { x: 1290 }), capV(satC, 'top')) } as any;
    },
  },
  /* 02 why a satellite: Earth's curve hides one dish from another; a satellite high above sees both */
  why: {
    acc: 'signal', text: 'Earth is curved, so two dishes far apart cannot see each other. A satellite high above can see both.',
    shot: C.why, enter: { surface: { src: E.geo(E.LAT_ATL, E.LON_ATL, 0), r1: 40, m: 1, c0px: () => atl(C.why()), inA: () => { const p = atl(C.why()), w = C.wide(); return { k: w.k * .1, f: w.f, sx: p[0], sy: p[1] }; } } as any },
    items: [{ id: 'atl', text: 'ATLANTA', at: 1.2 }, { id: 'la', text: 'LOS ANGELES', at: 2.0 }, { id: 'hz', text: 'STRAIGHT ON: INTO SPACE', at: 3.4 }],
    view: (b, t) => {
      const c = b.cam(t), a = E.geo(E.LAT_ATL, E.LON_ATL, 0), l = E.geo(E.LAT_LA, E.LON_LA, 0), sat = E.satPos(E.SAT_A(0));
      // the straight line of sight from Atlanta toward Los Angeles: tangent to the surface, it leaves Earth
      const toward = unit(sub(l, mul(unit(a), K.dot3(l, unit(a))))), far = add(a, mul(toward, 12));
      const k1 = inOut(seg(t, b.at('hz') - .9, b.at('hz') - .1));
      let extra = (cc: Cam) => {
        let s = path([scr(cc, a), scr(cc, K.lerp3(a, far, k1))], page().muted, 2, { dash: '7 6', op: k1 > 0 ? 1 : 0 });
        const aimK = b.live(t, .6, .4);
        s += path([scr(cc, a), scr(cc, K.lerp3(a, sat, aimK))], sigD(), 2, { dash: '0.1 6', op: aimK > 0 ? 1 : 0 }) + path([scr(cc, l), scr(cc, K.lerp3(l, sat, aimK))], sigD(), 2, { dash: '0.1 6', op: aimK > 0 ? 1 : 0 });
        [a, l].forEach(q => { const p = scr(cc, q); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="7" fill="${col('structure', 'face')}" stroke="${col('structure', 'ink')}" stroke-width="2"/>`; });
        return s;
      };
      const paint = (c: Cam) => E.globeScene(c, t, { spin: 0, satLit: b.settled(t) && t < b.readEnd, upRest: REST, dnRest: REST, extra });
      const pa = scr(c, a), pl = scr(c, l), ph = scr(c, far);
      let over = K.label(b, 'atl', t, pa, [pa[0] + 70, pa[1] + 50], 'start') + K.label(b, 'la', t, pl, [pl[0] - 60, pl[1] + 60], 'end');
      // the line passes high over Los Angeles and on into space: its name sits at the far end, off the globe
      over += K.noteItem(b, 'hz', t, ph[0] - 14, ph[1] - 14, 'end');
      const sp = scr(c, sat);
      return { level: 'L0', cam: c, ws: { paint }, over, cap: A(capH(pa, 'right', { x: 1240 }), capV(sp, 'bottom')) } as any;
    },
  },
  /* 03 the orbit: 35 786 km up, once a day, so it seems to stand still (sidereal-day time-lapse) */
  orbit: {
    acc: 'structure', text: 'At 35 786 km above the equator it circles once a day, as fast as Earth turns, so it seems to stand still.',
    short: '35 786 km above the equator, it circles once a day, so it seems to stand still.',
    shot: C.globe,
    items: [{ id: 'nts0', text: 'NOT TO SCALE', phase: 'reveal', at: .3, until: 'beat' }, { id: 'dim', text: '35 786 km', at: 1.4 }, { id: 'tl', text: 'TIME-LAPSE · 23 h 56 min', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t), spin = spinOf(t), hours = spin / 360 * (23 + 56 / 60);
      const paint = (c: Cam) => E.globeScene(c, t, { spin, satLit: b.settled(t) && t < b.at('tl'), upRest: REST, dnRest: REST, foot: 0 });
      let over = E.geoDim(c, E.SAT_A(0) + 112, clamp((t - (b.at('dim') - .6)) / .5), b.txt('dim'), b.op('dim', t), 'dim');
      const hh = Math.floor(hours + 1e-6), mm = Math.floor((hours - hh) * 60 + 1e-6);
      // 16:9: both chips top right; 9:16: the clock below the ring (clear of the satellite at its lowest point) and
      // NOT TO SCALE top right, both clear of the caption's leader (x = 540)
      const tp = A([1640, 200], [540, 1462]), np = A([1640, 200 + 54 * K.FR.U], [K.FR.safe.x1, 800]);
      over += K.chip(tp[0], tp[1], `TIME-LAPSE · ${String(hh).padStart(2, '0')} h ${String(mm).padStart(2, '0')} min`, accent(b.acc), { anchor: 'middle', op: b.op('tl', t), kind: 'tag', id: 'tl', color: accent(b.acc) });
      over += K.tagItem(b, 'nts0', t, np[0], np[1], K.FR.vertical ? 'end' : 'middle');
      // 16:9: the caption points at the satellite from above-left (a plate beside it would be pushed onto it by the frame
      // edge); 9:16: at the top of the globe (the satellite circles the whole frame)
      const sp = scr(c, E.satPos(E.SAT_A(0))), ec = scr(c, [0, 0, 0]), top: [number, number] = [ec[0], ec[1] - 1.2247 * E.RE * c.k];
      return { level: 'L0', cam: c, ws: { paint }, over, cap: A(capH([sp[0], sp[1] - 48], 'up', { gap: 110, shift: -250 }), capV(top, 'top')) } as any;
    },
  },
  /* 04 the ring: every geostationary satellite shares it, each in its slot */
  ring: {
    acc: 'structure', text: 'Every geostationary satellite shares this one ring above the equator, each parked in its own slot.',
    shot: C.ring, reveal: 1.0,
    items: [{ id: 'slot', text: 'OURS: 105° W', at: 1.6 }],
    view: (b, t) => {
      const c = b.cam(t);
      const paint = (c: Cam) => E.globeScene(c, t, { spin: spinOf(t), satLit: b.capUp(t), upRest: REST, dnRest: REST, others: b.reveal(t) * (1 - .4 * seg(t, b.readEnd, b.b)) });
      const sp = scr(c, E.satPos(E.SAT_A(0)));
      const over = K.qtyItem(b, 'slot', t, sp[0] + 40, sp[1] + 64, 'start');
      return { level: 'L0', cam: c, ws: { paint }, over, cap: A(capH([sp[0] - 34, sp[1] + 20], 'left', { gap: 170 }), capV(sp, 'top')) } as any;
    },
  },
  /* 05 the ground station: a big dish squeezes the signal into a narrow beam */
  uplink: {
    acc: 'signal', text: 'A big dish squeezes the signal into a narrow beam, so most of its power reaches the satellite.',
    short: 'A big dish squeezes the signal into a narrow beam, so most of it reaches the satellite.',
    shot: C.station, enter: { dive: { src: E.geo(E.LAT_ATL, E.LON_ATL, 0), r1: 40, m: 1, c0px: () => atl(C.globe()), inA: () => { const p = atl(C.globe()), s = C.station(); return { k: s.k * .1, f: s.f, sx: p[0], sy: p[1] }; } } as any },
    items: [{ id: 'beam', text: 'beam 0.17°', at: 1.6 }],
    hand: { text: 'UPLINK · 14.0 GHz', travel: 2.0 },
    view: (b, t) => {
      const c = b.cam(t), liveK = b.live(t);
      const paint = (c: Cam) => W.drawW1(c, { t, cabLit: b.settled(t) && t < b.capOut, lock: lockAll, dn: restDn(t), brk: 0,
        up: { op: REST + (1 - REST) * liveK, phase: (t * 16) % W.SP_UP }, upCone: REST + (1 - REST) * liveK });
      const src = W.upSrc(), p1 = scr(c, add(src, mul(W.AIM, 20)));
      // 9:16: the caption's leader drops straight to the dish, so the beam's name sits on the other side of the beam
      const over = K.FR.vertical ? K.label(b, 'beam', t, [p1[0] - 4 * c.k * .55, p1[1] + 2], [p1[0] - 60, p1[1] + 90], 'end')
        : K.label(b, 'beam', t, [p1[0] + 4 * c.k * .55, p1[1] + 2], [p1[0] + 110, p1[1] + 40], 'start');
      const pts = [22, 40, 60].map(d => scr(c, add(src, mul(W.AIM, d))));
      const dl = scr(c, W.DISH_C);
      return { level: 'L1', cam: c, ws: { paint }, over, pay: { pts, anchor: 'left', dx: 40 }, cap: A(capH([dl[0] + 80, dl[1] - 30], 'right', { gap: 170 }), capV(dl, 'top')) } as any;
    },
  },
  /* 06 the beam spreads: ~100 km wide by the time it reaches orbit */
  spread: {
    acc: 'signal', text: 'Even a beam this narrow spreads out. By the time it reaches orbit it is about 100 km wide.',
    shot: C.spread,
    items: [{ id: 'nts1', text: 'NOT TO SCALE', phase: 'reveal', at: .2, until: 'beat' }, { id: 'brk1', text: '~37 400 km', phase: 'reveal', at: .9, until: 'beat' }, { id: 'w100', text: '~100 km wide here', at: 1.6 }],
    view: (b, t) => {
      const c = b.cam(t);
      const paint = (c: Cam) => W.drawW1(c, { t, lock: lockAll, dn: restDn(t), brk: b.op('brk1', t), brkLabel: b.txt('brk1'), brkId: 'brk1', up: { op: REST + (1 - REST) * b.live(t), phase: (t * 16) % W.SP_UP }, upCone: REST + (1 - REST) * b.live(t), satLit: b.capUp(t) });
      const d = W.D_UP - 12, cc = add(W.upSrc(), mul(W.AIM, d)), across = unit(sub([1, 1, 1], mul(W.AIM, 1.7))), wd = W.upWidth(d) / 2;
      const e1 = scr(c, add(cc, mul(across, wd))), e2 = scr(c, add(cc, mul(across, -wd))), op = b.op('w100', t);
      let over = `<g opacity="${op.toFixed(3)}">${path([e1, e2], page().muted, 1.3)}<circle cx="${f1(e1[0])}" cy="${f1(e1[1])}" r="3" fill="${page().muted}"/><circle cx="${f1(e2[0])}" cy="${f1(e2[1])}" r="3" fill="${page().muted}"/></g>`;
      over += K.qtyItem(b, 'w100', t, Math.min(e1[0], e2[0]) - 30, Math.max(e1[1], e2[1]) + 40, 'end');
      const sp = scr(c, W.SAT);
      over += K.tagItem(b, 'nts1', t, sp[0] + A(-250, 0), sp[1] + A(-130, 170), 'middle');
      const pb = scr(c, add(W.upSrc(), mul(W.AIM, W.BREAK_D)));
      return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH([pb[0] + 10, pb[1]], 'right', { gap: 260 }), capV(sp, 'top')) } as any;
    },
  },
  /* 07 inside the satellite (x7 bubble, section sweep): a filter keeps the uplink band, a low-noise amplifier lifts it */
  catch: {
    acc: 'signal', text: 'On board, a filter keeps only the uplink band, and a low-noise amplifier lifts the faint signal.',
    short: 'On board, a filter keeps only the uplink signal, and an amplifier lifts it.',
    shot: C.sat, reveal: 1.8,
    items: [{ id: 'zoom', text: 'ZOOM ×7.0', phase: 'reveal', at: 1.0, until: 'keep' }, { id: 'filter', text: 'FILTER', at: 1.4 }, { id: 'lna', text: 'LOW-NOISE AMP', at: 2.4 }, { id: 'f14', text: '14.0 GHz', at: 3.4 }],
    view: (b, t) => {
      const c = b.cam(t), ic = innerCam(c), r0 = b.revealStart;
      const lid = K.EASE(frac(t, r0 + .6, .7)), open = K.EASE(frac(t, r0 + .7, 1.0));
      const st = W.chainState({ lid, open, ifl: t > b.at('filter') - .2 && t < b.at('lna') ? 'lit' : open > .5 ? 'normal' : 'ghost', lna: t > b.at('lna') - .2 ? 'lit' : open > .5 ? 'normal' : 'ghost' });
      if (open < .5) { st.ifl = 'normal'; st.lna = 'normal'; st.mix = 'normal'; st.lo = 'normal'; st.of = 'normal'; st.twt = 'normal'; }
      const paint = (c: Cam) => satOuter(c, t, { rxIn: { op: REST, phase: (t * 9) % 3.25 } }) + satBubble(b, t, c, cc => satL2(cc, t, st, sigD(), { rxIn: frac(t, r0 + 1.3, .4) }), r0, 0, sigS());
      let over = '';
      const pf = scr(ic, W.L([W.CH.ifC[0], W.CH.ifC[1], 1.35])), pl = scr(ic, W.L([W.CH.lna[0], W.CH.lna[1], 1.35])), B = BUB();
      over += K.FR.vertical ? tagV(b, 'filter', t, pf, B.c[1] - B.r + 95) + tagV(b, 'lna', t, pl, B.c[1] + B.r - 70, 'middle') : tagV(b, 'filter', t, pf, B.c[1] - B.r + 80) + tagV(b, 'lna', t, pl, B.c[1] - B.r + 145, 'end', 60);
      const f = lerp(W.SIGP.IN, W.SIGP.LNA + .03, K.EASE(frac(t, b.at('filter') - .4, 2.2)));
      const q = scr(ic, W.sigAt(f)), gain = frac(t, b.at('lna'), .4);
      if (t > b.at('filter') - .5) over += K.packet(q[0], q[1], gain > 0 ? sigD() : col('structure', 'shade'), lerp(3.4, 7, gain), 1);
      // the frequency rides beside the packet, left of it: above it, it sat on the LNA's and the filter's leaders
      // (QA leader-crosses-text)
      over += K.qtyItem(b, 'f14', t, q[0] - 26, q[1], 'end');
      const satTop = scr(c, W.L([0, 0, W.SH + 1]));
      return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH(satTop, 'up', { gap: 70 }), capV([B.c[0], B.c[1] - B.r], 'top')) } as any;
    },
  },
  /* 08 the frequency shift: mixer + local oscillator, so the loud output cannot drown the faint input */
  shift: {
    acc: 'signal', text: 'It shifts the signal to a new frequency, so its loud output cannot drown out the faint input.',
    shot: C.sat,
    items: [{ id: 'zoom', text: 'ZOOM ×7.0', until: 'keep' }, { id: 'mixer', text: 'MIXER', at: 1.2 }, { id: 'osc', text: 'OSCILLATOR', at: 2.0 }, { id: 'ghz', text: '14.0 − 2.3 = 11.7 GHz', at: 3.0 }, { id: 'ofl', text: 'OUTPUT FILTER', at: 4.6 }],
    view: (b, t) => {
      const c = b.cam(t), ic = innerCam(c), pulse = (t * 1.1) % 1;
      const st = W.chainState({ ifl: 'normal', lna: 'normal', mix: t > b.at('mixer') - .3 && t < b.at('ofl') ? 'lit' : 'normal', lo: 'normal', loPulse: pulse, of: t > b.at('ofl') - .3 ? 'lit' : 'normal' });
      const paint = (c: Cam) => satOuter(c, t, { rxIn: { op: REST, phase: (t * 9) % 3.25 } }) + satBubble(b, t, c, cc => satL2(cc, t, st, sigD(), { rxIn: REST }), -99, 0, sigS());
      const pm = scr(ic, W.L([W.CH.mix[0], W.CH.mix[1], 1.2])), po = scr(ic, W.L([W.CH.lo[0], W.CH.lo[1], 1.45])), pq = scr(ic, W.L([W.CH.of[0], W.CH.of[1] + .5, .35])), B = BUB();
      let over = K.FR.vertical ? tagV(b, 'mixer', t, pm, B.c[1] - B.r + 95) + tagV(b, 'osc', t, po, B.c[1] + B.r - 70, 'middle') + tagV(b, 'ofl', t, pq, pq[1] + 90, 'end', 60)
        : tagV(b, 'mixer', t, pm, B.c[1] - B.r + 80) + tagV(b, 'osc', t, po, B.c[1] - B.r + 145, 'end', 40) + tagV(b, 'ofl', t, pq, pq[1] + 110, 'start', -30);
      const mk = K.EASE(frac(t, b.at('ghz') - .2, 1.2)), f = t < b.at('ofl') - 1 ? lerp(W.SIGP.MIX - .02, W.SIGP.MIX + .04, mk) : lerp(W.SIGP.MIX + .04, W.SIGP.OF + .02, K.EASE(frac(t, b.at('ofl') - 1, 1)));
      const q = scr(ic, W.sigAt(f));
      over += K.packet(q[0], q[1], sigD(), 7);
      // the sum: 16:9 rides right of the packet (under it, it sat on the oscillator's and the output filter's leaders);
      // 9:16 has no room beside it, so it sits over the bubble, left of the caption's leader and just under the caption,
      // above the zoom cone's upper line (QA leader-crosses-text holds the cone to the leaders' rule)
      over += K.FR.vertical ? K.qtyItem(b, 'ghz', t, K.FR.safe.x0 + 6, B.c[1] - B.r - 98, 'start') : K.qtyItem(b, 'ghz', t, q[0] + 60, q[1] + 22, 'start');
      const satTop = scr(c, W.L([0, 0, W.SH + 1]));
      return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH(satTop, 'up', { gap: 70 }), capV([B.c[0], B.c[1] - B.r], 'top')) } as any;
    },
  },
  /* 09 power: sunlight on the solar wings makes electricity for the amplifier, a travelling-wave tube */
  power: {
    acc: 'power', text: 'Sunlight on the solar wings makes electricity, which powers the final amplifier: a travelling-wave tube.',
    short: 'Sunlight on the solar wings powers the final amplifier, a travelling-wave tube.',
    shot: C.sat,
    items: [{ id: 'zoom', text: 'ZOOM ×7.0', until: 'read' }, { id: 'wing', text: 'SOLAR WING', at: 1.2 }, { id: 'twt', text: 'TRAVELLING-WAVE TUBE', at: 2.2 }, { id: 'w150', text: '~150 W · 11.7 GHz', at: 3.4 }],
    hand: { text: 'DOWNLINK · 11.7 GHz', travel: 1.6 },
    view: (b, t) => {
      const c = b.cam(t), ic = innerCam(c);
      const rays = b.live(t) * (1 - .65 * frac(t, b.settleEnd + .8, .4)), cur = frac(t, b.settleEnd + .6, .4);
      const twtLit = t > b.at('twt') - .3 && t < b.readEnd;
      const st = W.chainState({ ifl: 'normal', lna: 'normal', mix: 'normal', lo: 'normal', loPulse: (t * 1.1) % 1, of: 'normal', twt: twtLit ? 'lit' : 'normal', power: true });
      const leave = b.unreveal(t, .9);
      const paint = (c: Cam) => satOuter(c, t, { wingsLit: b.settled(t) && t < b.readEnd, rxIn: { op: REST, phase: (t * 9) % 3.25 }, txOut: t > b.capOut ? { op: 1, phase: (t * 9) % 3.9 } : undefined })
        + sunRays(c, rays, t) + current(c, t, cur * (1 - .65 * leave), true) + satBubble(b, t, c, cc => satL2(cc, t, st, accent('power'), { rxIn: REST, current: cur }), -99, leave, accent('power'));
      const pw = scr(c, W.L([0, W.SB + 9.5, 7.6])), pt2 = scr(ic, W.L([0, 2.2, 1.25])), B = BUB();
      let over = K.label(b, 'wing', t, pw, [pw[0] - 40, pw[1] - 90], 'end');
      // 16:9: the tube's plate under the zoom cone's lower line, not across it
      over += K.label(b, 'twt', t, pt2, A([B.c[0] - 150, B.c[1] + B.r + 30], [B.c[0] - 120, B.c[1] + B.r + 20]), 'end');
      const f = lerp(W.SIGP.TWTA, W.SIGP.TWTB, K.EASE(frac(t, b.at('twt'), 1.4))), q = scr(ic, W.sigAt(f)), boost = frac(t, b.at('w150') - .6, .6);
      if (leave < .2) { over += K.packet(q[0], q[1], sigD(), lerp(7, 11, boost), 1); // the power rides beside the packet, clear of the tube's leader: 16:9 right of it, 9:16 high above it
      over += K.FR.vertical ? K.qtyItem(b, 'w150', t, q[0], q[1] - 100, 'middle') : K.qtyItem(b, 'w150', t, q[0] + 30, q[1], 'start'); }
      const dn = W.dnSrc(), pts = [0, 10, 24].map(d => scr(c, add(dn, mul(W.dnAxis(), d))));
      const satTop = scr(c, W.L([0, 0, W.SH + 1]));
      return { level: 'L1', cam: c, ws: { paint }, over, pay: { pts, anchor: 'left', dx: 20 }, cap: A(capH(satTop, 'up', { gap: 70 }), capV([B.c[0], B.c[1] - B.r], 'top')) } as any;
    },
  },
  /* 10 the footprint: the downlink spreads over a whole country, receivers light in order of distance */
  footprint: {
    acc: 'signal', text: 'The downlink spreads over a whole country. Every dish inside this footprint can pick it up.',
    shot: C.foot, enter: { surface: { src: E.satPos(E.SAT_A(0)), r1: 44, m: 1, c0px: () => { const p = scr(C.foot(), E.satPos(E.SAT_A(0))); return [Math.max(70, p[0]), Math.min(K.FR.H - 70, p[1])] as [number, number]; }, inA: () => { const p = scr(C.foot(), E.satPos(E.SAT_A(0))), s = C.sat(); return { k: s.k * .1, f: s.f, sx: p[0], sy: p[1] }; } } as any },
    items: [{ id: 'nts2', text: 'NOT TO SCALE', phase: 'reveal', at: .3, until: 'keep' }],
    view: (b, t) => {
      const c = b.cam(t), foot = b.live(t, 1.0), recv = (km: number) => clamp((t - b.settleEnd - .8 - km / 1500) / .35);
      const paint = (c: Cam) => E.globeScene(c, t, { spin: 0, foot, recv, dnLive: 1 - (1 - REST) * seg(t, b.readEnd, b.b), pinOp: 0, meridian: .3 });
      // 9:16: the scale chip sits to the right of the globe, off the beam
      const tp = A([1680, 190], [K.FR.safe.x1 - 4, 960]);
      const over = K.tagItem(b, 'nts2', t, tp[0], tp[1], A('middle', 'end') as any);
      const fc = C.foot(), wst = scr(fc, E.geo(E.FOOT.lat, E.FOOT.lon - 22, 0)), gL = scr(fc, [0, 0, 0])[0] - 1.2247 * E.RE * fc.k;
      return { level: 'L0', cam: c, ws: { paint }, over, cap: A(capH([wst[0] - 6, wst[1]], 'left', { gap: wst[0] - gL + 50 }), capV(wst, 'top')) } as any;
    },
  },
  /* 11 the edge: the camera eases in on the footprint; a small dish at the centre, a big one on the outer contour */
  edge: {
    acc: 'signal', text: 'The signal is weaker toward the edge of the footprint, so dishes there need to be bigger.',
    shot: C.edge,
    items: [{ id: 'nts2', text: 'NOT TO SCALE', until: 'beat' }, { id: 'e50', text: '50 dBW · 50 cm dish' }, { id: 'e44', text: '44 dBW · 1.1 m dish' }],
    view: (b, t) => {
      const c = b.cam(t);
      const paint = (c: Cam) => E.globeScene(c, t, { spin: 0, foot: 1, recv: () => 1, dnLive: REST + (1 - REST) * b.live(t) * (1 - seg(t, b.readEnd, b.b)), pinOp: 0, meridian: .3 });
      // the centre of the footprint (strongest) and the outer contour's far-east point (weakest): Boston sits on it
      const c0 = scr(c, E.geo(E.FOOT.lat, E.FOOT.lon, 0)), cE = scr(c, E.ringPoint(c, 0, E.FOOT.r[2], A([1, .25], [1, .35])));
      const ring = E.ringCol(), sig = (p: number[], r: number, id: string) => { const o = b.op(id, t); return o > .003 ? `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(r)}" fill="none" stroke="${ring}" stroke-width="3" opacity="${o.toFixed(3)}"/>` : ''; };
      let over = sig(c0, 13, 'e50') + sig(cE, 18, 'e44');
      const l50 = A([c0[0] + 40, c0[1] - 190], [c0[0] - 30, c0[1] - 230]), l44 = A([cE[0] + 30, cE[1] + 150], [Math.min(cE[0], K.FR.safe.x1 - 40), cE[1] + 190]);
      over += K.hair(c0, [l50[0], l50[1] + 22], b.op('e50', t)) + K.qtyItem(b, 'e50', t, l50[0], l50[1], A('start', 'middle') as any);
      over += K.hair(cE, [l44[0], l44[1] - 22], b.op('e44', t)) + K.qtyItem(b, 'e44', t, l44[0], l44[1], A('start', 'end') as any);
      const tp = A([1680, 190], [540, K.FR.safe.y1 - 40]);
      over += K.tagItem(b, 'nts2', t, tp[0], tp[1], 'middle');
      const ec = C.edge(), gL = scr(ec, [0, 0, 0])[0] - 1.2247 * E.RE * ec.k, wst = scr(ec, E.ringPoint(ec, 0, E.FOOT.r[2], [-1, 0]));
      return { level: 'L0', cam: c, ws: { paint }, over, cap: A(capH([wst[0] - 6, wst[1]], 'left', { gap: wst[0] - gL + 40 }), capV(scr(ec, E.geo(E.FOOT.lat + 14, E.FOOT.lon, 0)), 'top')) } as any;
    },
  },
  /* 12 the rooftops: every dish aims at the same still point */
  aim: {
    acc: 'signal', text: 'Every dish aims at the same still point in the sky, so none of them ever has to move.',
    shot: C.roof, enter: { dive: { src: E.geo(E.LAT_ATL, E.LON_ATL, 0), r1: 40, m: 1, c0px: () => atl(C.foot()), inA: () => { const p = atl(C.foot()), s = C.roof(); return { k: s.k * .1, f: s.f, sx: p[0], sy: p[1] }; } } as any },
    items: [{ id: 'azel', text: 'az 214° · el 45°', at: 1.6 }],
    view: (b, t) => {
      const c = b.cam(t), aimK = b.live(t, .6) * (1 - seg(t, b.readEnd, b.b));
      const paint = (c: Cam) => W.drawW1(c, { t, up: restUp(t), dn: restDn(t), lock: lockAll, heroLit: b.settled(t) && t < b.readEnd,
        extraGround: cc => compass(cc, aimK), extraFront: cc => W.HOUSES.map(h => W.aimLine(cc, h, h.hero ? 26 : 12, aimK, h.hero ? page().ink : undefined)).join('') });
      const hd = W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k), ae = scr(c, add(hd.centre, mul(W.AIM, 22)));
      const over = K.qtyItem(b, 'azel', t, ae[0] - 20, ae[1], 'end');
      const hp = scr(c, hd.centre);
      return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH([hp[0] + 30, hp[1] - 10], 'right', { gap: 260 }), capV(hp, 'top')) } as any;
    },
  },
  /* 13 the focus: SECTION A-A, the dish's curve gathers the faint signal into the LNB at its focus */
  focus: {
    acc: 'signal', text: 'Its curve gathers the faint signal and reflects it into the receiver at its focus, the LNB.',
    shot: C.roof, reveal: 1.6,
    items: [{ id: 'secA', text: 'SECTION A–A · SIDE VIEW', phase: 'reveal', at: 1.0 }, { id: 'lnb', text: 'LNB', at: 1.4 }, { id: 'deg', text: '22°', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t);
      const paint = (c: Cam) => W.drawW1(c, { t, up: restUp(t), dn: restDn(t), lock: lockAll, heroLit: b.settled(t) && t < b.readEnd, extraFront: cc => cutLine(cc, b.reveal(t) * (1 - seg(t, b.readEnd, b.readEnd + .4))) });
      const hd = W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k), src = scr(c, hd.centre);
      const SC = A([1500, 640], [600, 1190]), SR = A(240, 260);
      const tb = t - b.revealStart, leave = b.unreveal(t, .9);
      const overTop = K.bubble({ src, r1: 34, c: SC, r2: SR, acc: sigS(), chip: b.txt('secA'), chipA: A(-2.4, -2.5), chipOp: b.op('secA', t), chipId: 'secA', inner: () => sectionDish(SC, t, b) }, tb, leave);
      return { level: 'L1', cam: c, ws: { paint }, overTop, cap: A(capH([SC[0], SC[1] - SR], 'up', { gap: 30 }), capV([SC[0], SC[1] - SR], 'top')) } as any;
    },
  },
  /* 14 the delay: even at the speed of light, up and back down takes about a quarter of a second (SLOWED x10) */
  delay: {
    acc: 'signal', text: 'Even at the speed of light, the trip up and back down takes about a quarter of a second.',
    shot: C.wide,
    items: [{ id: 'nts3', text: 'NOT TO SCALE', phase: 'reveal', at: .2, until: 'beat' }, { id: 'brk3', text: '~37 400 km', phase: 'reveal', at: .9, until: 'beat' }, { id: 'slow10', text: 'SLOWED ×10', at: 1.2, until: 'beat' }, { id: 'ms', text: '250 ms', at: 2.2, until: 'beat' }],
    view: (b, t) => delayView(b, t),
  },
  /* recap (long cut): each line reopens its part, the camera easing slowly to it (>= 2.5 s for a change of scale) */
  'r-up': recap('A big dish beams the signal up to a satellite 35 786 km high.', 'signal', c => scr(c, W.DISH_C), { up: true }, C.station),
  'r-chain': recap('On board it is filtered, shifted to a new frequency and amplified.', 'signal', c => scr(c, W.L([0, 0, W.SH])), { sat: true }, C.sat),
  'r-down': recap('Then it comes back down, and every dish in the footprint can pick it up.', 'signal', c => scr(c, W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k).centre), { dn: true, hero: true }, C.roof),
  'r-orbit': recap('The satellite seems to hang still, 35 786 km up.', 'structure', c => scr(c, W.SAT), { sat: true }),
  'r-dish': recap('Each home dish focuses it into its receiver.', 'signal', c => scr(c, W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k).centre), { hero: true }),
  'r-delay': recap('The round trip takes about a quarter of a second.', 'signal', c => scr(c, add(W.upSrc(), mul(W.AIM, 30))), { up: true, dn: true }),
  hold: { acc: 'signal', text: '', shot: C.wide, view: (b, t) => ({ level: 'L1', cam: b.cam(t), ws: { paint: (c: Cam) => W.drawW1(c, { t, brk: 1, brkLabelOp: 0, brkLabel: '~37 400 km', brkId: 'brkh', lock: lockAll, up: restUp(t), dn: restDn(t), upCone: REST, dnCone: REST }) } }) as any },
};
const FRy = (y: number) => (K.FR.vertical ? K.FR.world.y0 + 40 : y);
function recap(text: string, acc: any, anchor: (c: Cam) => [number, number], o: { up?: boolean; dn?: boolean; sat?: boolean; hero?: boolean } = {}, shot: () => Cam = C.wide): BeatDef {
  return {
    acc, text, shot, push: 0,
    view: (b, t) => {
      const c = b.cam(t), on = b.live(t) * (1 - seg(t, b.readEnd, b.b));
      const paint = (c: Cam) => W.drawW1(c, { t, lock: lockAll, satLit: o.sat && b.capUp(t), heroLit: o.hero && b.capUp(t), up: restUp(t, o.up ? REST + (1 - REST) * on : REST), dn: restDn(t, o.dn ? REST + (1 - REST) * on : REST), upCone: REST, dnCone: REST });
      const a = anchor(c);
      return { level: 'L1', cam: c, ws: { paint }, cap: A(capH(a, a[0] < 960 ? 'right' : 'left', { gap: 200 }), capV(a, 'top')) } as any;
    },
  };
}
/* the sidereal-day time-lapse in the orbit beat: 8 steps of 45 deg, the satellite in lockstep over its pin */
let spinOf = (_t: number) => 0;
function setup(T: Timeline) {
  const ob = T.beats.find(b => b.id === 'orbit');
  if (!ob) { spinOf = () => 0; return; }
  const s0 = ob.at('tl') + .4, step = (ob.readEnd - .6 - s0) / 8;
  spinOf = t => { let spin = 0; for (let i = 0; i < 8; i++) spin += 45 * K.ease(frac(t, s0 + i * step, Math.min(.5, step * .7))); return spin % 360; };
}
/** compass on the ground: N arrow only (north = -v, screen upper right), below the hero's caption leader */
function compass(c: Cam, op: number) {
  if (op <= 0) return '';
  const h = W.HERO, q0: V3 = [h.u + 14, h.v - 2, 0], z = W.wTop(q0[0], q0[1]) + .05, r = 5, ink = page().ink, m = page().muted;
  const N = scr(c, add([q0[0], q0[1], z], mul(W.NORTH, r))), S = scr(c, add([q0[0], q0[1], z], mul(W.NORTH, -r)));
  const Ea = scr(c, add([q0[0], q0[1], z], mul(W.EAST, r * .6))), Wp = scr(c, add([q0[0], q0[1], z], mul(W.EAST, -r * .6)));
  return `<g opacity="${op.toFixed(3)}">${path([N, S], m, 1.6)}${path([Ea, Wp], m, 1.2)}${K.arrowHead(N, S, ink, 13)}` + K.monoText(N[0] + 10, N[1] - 4, 'N', 18, ink, { noReg: true }) + `</g>`;
}
/** cutting line A-A through the hero dish along the aim azimuth (dash-dot, accent) */
function cutLine(c: Cam, op: number) {
  if (op <= 0) return '';
  const d = W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k);
  const a = scr(c, add(d.centre, mul(W.HAZ, -2.6))), b = scr(c, add(d.centre, mul(W.HAZ, 2.6))), s = sigS();
  return `<g opacity="${op.toFixed(3)}">${path([a, b], s, 2, { dash: '15.6 5.2 2.6 5.2', cap: 'butt' })}` + K.monoText(a[0] + 8, a[1] + 20, 'A', 18, s, { noReg: true }) + K.monoText(b[0] - 22, b[1] - 6, 'A', 18, s, { noReg: true }) + `</g>`;
}
/** true-shape section of the offset dish (the one flat drawing): parallel rays from the satellite reflect and converge
 * on the LNB at the focus; the face's own normal sits ~22 deg below the aim. Labels LNB and 22 deg are items. */
function sectionDish(c0: number[], t: number, b: Clock) {
  const f = 95, Ax = [-Math.SQRT1_2, -Math.SQRT1_2], M = [Math.SQRT1_2, -Math.SQRT1_2], PG = page(), bS = col('structure', 'stroke'), bF = col('structure', 'face'), bM = col('structure', 'mid');
  const F = [c0[0] - 60, c0[1] + 62];
  const P2 = (s: number) => { const x = s * s / (4 * f) - f; return [F[0] + Ax[0] * x + M[0] * s, F[1] + Ax[1] * x + M[1] * s]; };
  const s0 = .25 * f, s1 = 1.65 * f, sm = (s0 + s1) / 2, n = 24;
  const prof: number[][] = [], back: number[][] = [];
  for (let i = 0; i <= n; i++) { const p = P2(lerp(s0, s1, i / n)); prof.push(p); back.push([p[0] - Ax[0] * 12, p[1] - Ax[1] * 12]); }
  const gy = c0[1] + 175, pm = P2(sm), pmB = [pm[0] - Ax[0] * 9, pm[1] - Ax[1] * 9];
  let s = path([[c0[0] - 240, gy], [c0[0] + 240, gy]], PG.muted, 1.3);
  s += path([[pmB[0] + 14, gy], [pmB[0] + 14, pmB[1] + 4], [pmB[0], pmB[1]]], bS, 5, { cap: 'butt' });
  s += `<path d="M${prof.map(K.pt).join('L')}L${back.slice().reverse().map(K.pt).join('L')}Z" fill="${bF}" stroke="${bS}" stroke-width="2.2" stroke-linejoin="round"/>`;
  s += path([prof[0], F], bS, 3);
  const box2 = [[-11, -8], [11, -8], [11, 8], [-11, 8]].map(([x, y]) => [F[0] + x * M[0] + y * Ax[0], F[1] + x * M[1] + y * Ax[1]]);
  s += path(box2, bS, 1.6, { close: true, fill: bM });
  const k = clamp((t - (b.at('lnb') - 1.0)) / .9);
  [.15, .5, .85].forEach(r => {
    const hit = P2(lerp(s0, s1, r)), from = [hit[0] + Ax[0] * 300, hit[1] + Ax[1] * 300];
    const l1 = 300, l2 = Math.hypot(F[0] - hit[0], F[1] - hit[1]), dd = k * (l1 + l2), pts: number[][] = [from];
    if (dd <= l1) pts.push([lerp(from[0], hit[0], dd / l1), lerp(from[1], hit[1], dd / l1)]);
    else { pts.push(hit); pts.push([lerp(hit[0], F[0], (dd - l1) / l2), lerp(hit[1], F[1], (dd - l1) / l2)]); }
    if (k > 0) s += path(pts, sigD(), 2.6, { dash: DASH, off: -((t * 40) % 11.7) });
  });
  if (k >= 1) s += K.pulse(F, clamp((t - b.at('lnb') + .1) / .6), sigD());
  const ka = clamp((t - (b.at('deg') - .5)) / .5);
  if (ka > 0) {
    const ang = (deg: number) => [-Math.cos(deg * Math.PI / 180), -Math.sin(deg * Math.PI / 180)], nrm = ang(23);
    s += path([pm, [pm[0] + nrm[0] * 170, pm[1] + nrm[1] * 170]], PG.muted, 1.4, { dash: '6 5', op: ka });
    s += path(Array.from({ length: 17 }, (_, i) => { const a = ang(23 + 22 * i / 16); return [pm[0] + a[0] * 140, pm[1] + a[1] * 140]; }), sigS(), 2.2, { op: ka });
    const lp = ang(34);
    s += K.monoText(pm[0] + lp[0] * 152 - 4, pm[1] + lp[1] * 152 + 2, b.txt('deg'), Math.max(K.FR.minText, 18 * K.FR.U), K.textOn(sigS(), PG.surface), { op: b.op('deg', t), anchor: 'end', id: 'deg', kind: 'note', bg: PG.surface });
  }
  s += K.label(b, 'lnb', t, F, [F[0] + 40, F[1] + 60], 'start');
  return s;
}
function delayView(b: Clock, t: number): View {
  const c = b.cam(t), slow = 10, hop = .2496 * slow, h0 = b.at('slow10') + .4;
  const ul = W.upLen() + 8, dl = W.dnLen() + 6;
  const upK = clamp((t - h0) / (hop / 2)), dnK = clamp((t - h0 - hop / 2) / (hop / 2)), upHead = lerp(0, ul + 26, upK), dnHead = lerp(0, dl + 30, dnK);
  const done = t > h0 + hop;
  const paint = (c: Cam) => W.drawW1(c, { t, brk: b.op('brk3', t), brkLabel: b.txt('brk3'), brkId: 'brk3', lock: done ? (h: W.House) => (h.hero ? clamp((t - h0 - hop) / .5) : 1) : lockAll,
    up: upK > 0 && upK < 1 ? { op: 1, phase: upHead, packet: [upHead - 26, upHead] } : restUp(t), dn: dnK > 0 && dnK < 1 ? { op: 1, phase: dnHead, packet: [dnHead - 30, dnHead] } : restDn(t), upCone: REST, dnCone: REST });
  const sp = scr(c, W.SAT);
  let over = K.tagItem(b, 'nts3', t, sp[0] - A(200, 60), sp[1] + A(110, 120), 'middle') + K.tagItem(b, 'slow10', t, sp[0] - A(200, 60), sp[1] + A(110, 120) + 54 * K.FR.U, 'middle');
  // the counter rides the signal; its words are the item's ("250 ms") once it lands, a running count before
  const ms = Math.round(clamp((t - h0) / slow, 0, .2496) * 1000);
  if (upK > 0 && upK < 1) { const p = scr(c, add(W.upSrc(), mul(W.AIM, Math.min(upHead - 6, W.upLen() - 4)))); over += K.packet(p[0], p[1], sigD(), 6); }
  if (dnK > 0 && dnK < 1) { const p = scr(c, add(W.dnSrc(), mul(W.dnAxis(), Math.min(dnHead - 10, dl - 40)))); over += K.packet(p[0], p[1], sigD(), 6); }
  // the counter sits on clear ground in front of the hero house (16:9: right of the town, with a hairline from the
  // dish; 9:16 above it), never on a house or under the caption
  const hp = scr(c, W.homeDish(W.roofMount(W.HERO), W.HERO.d, c.k).centre), mp = A([hp[0] + 120, hp[1] + 70], [hp[0] + 24, hp[1] - 50]);
  if (!K.FR.vertical) over += K.hair(hp, [mp[0] - 4, mp[1]], b.op('ms', t));
  over += K.chip(mp[0], mp[1], done ? b.txt('ms') : `${ms} ms`, accent(b.acc), { anchor: 'start', op: b.op('ms', t), size: 11 * K.FR.TS, ls: 0, rimOp: .45, rimW: K.FR.TS, h: 22 * K.FR.TS, padX: 9 * K.FR.TS, kind: 'qty', id: 'ms' });
  const satC = scr(c, add(W.SAT, [W.SB, -W.SB, W.SH * .6])), town = scr(c, [W.HOUSES[0].u - 4, W.HOUSES[0].v + 2, 3]);
  // 16:9: the caption sits on the tile's empty west ground, its leader running left from the town; the station and
  // both beams stay clear
  return { level: 'L1', cam: c, ws: { paint }, over, cap: A(capH(town, 'left', { x: 780 }), capV(satC, 'top')) } as any;
}
/* every view carries a painter for its world (two worlds: the tile and the globe) at any camera, so a dive can paint
 * the inner and the outer world at the transit's cameras */
function draw(v: View, _t: number) { return v.ws?.paint ? v.ws.paint(v.cam) : ''; }

const world: K.World = { slug: 'satellite-comms', title: 'How satellites send and receive *signals* from Earth', number: '02', beats, draw, setup };
export default world;
