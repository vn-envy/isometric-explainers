/* How a warm lid traps smog: ONE world, opened in place, and its beat library (SCHEMATIC: a generic town on a flat plain,
 * heights about 100 m to a unit, the town not to scale; the NOT TO SCALE tag stays up). Level L1: a tile of land with
 * box buildings and three chimneys; above it the AIR, drawn as layers. By day the Sun warms the ground, WARM AIR RISES and
 * the smoke mixes high and blows away; a thermometer pole carries the TEMPERATURE PROFILE (a line: further right is
 * warmer), leaning left going up (cooler higher up). On a clear, calm night the ground loses heat to space, a COLD,
 * HEAVY LAYER forms on the ground with the day's WARMER AIR above it as a LID, and the profile leans right going up: the
 * INVERSION. A PUFF of smoke rises, cools, stops at the lid and spreads; HAZE builds under the lid. After sunrise rising
 * warm air eats into the lid from below until it breaks. Every number on screen is an item's or a caption's text;
 * script.md sources each. */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, live, accent, page, SW } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];

/* ================= the world (units: about 100 m up; the town is not to scale) ================= */
const L = 7;                                   // the tile: -L..L in u and v
const POOL = 2.4, LID = 3.8, TOPH = 7;         // the cold layer's top, the lid's top, the pole's top
const POLE: V3 = [-5, 5.6, 0];                 // the thermometer pole (left corner)
const CHIM: V3[] = [[-1.5, -1.2, 0], [1.6, -.4, 0], [.2, 2.2, 0]];
const CH_H = .55;                               // the chimneys' height
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const RIGHT: V3 = [.7071, -.7071, 0];          // along the screen to the right (warmer on the profile)
const SUNP: V3 = [-4, -9, 10.5];                // where the Sun (or the Moon) hangs
const rayG = (i: number): V3 => [-4.8 + i * 2.5, -5 + i * 1.7, .3];
const RAYD: V3 = [-3.2, 0, 7.4];
const SUNRAY: V3 = add(rayG(1), mul(RAYD, .62));
const heatG = (i: number): V3 => [-5 + i * 2.4, -1.5 + ((i * 3.7) % 5) - 2, .2];
const HEATPT: V3 = [-5 + 1 * 2.4, -1.5 + ((1 * 3.7) % 5) - 2, 3.6];
const BLD: [number, number, number, number, number][] = [[-3.6, -4.5, 1.4, 1.2, .7], [-.6, -5, 1.2, 1.6, .9], [2.8, -3.2, 1.6, 1.2, .6], [3.6, .8, 1.2, 1.4, .8], [-3.9, -.6, 1.3, 1.2, .5], [1.4, 3.8, 1.4, 1.2, .6], [-2.2, 3, 1.2, 1.3, .7], [4.4, 3.6, 1.1, 1.1, .5]];

/* ================= what is on screen, per beat ================= */
/** n: night (0 day .. 1 night); haze: smoke trapped under the lid; ero: the morning's mixing eating up through the lid;
 *  puff: the single puff (0 at the chimney .. 1 at the lid); flat: the puff spreading at the lid */
type Pose = { n: number; haze: number; ero: number; puff?: number; flat?: number; op: number };
let TL: Timeline | null = null;
const lin = (b: Clock, t: number) => clamp((t - b.a) / Math.max(1, b.b - b.a));
/** from when the caption comes up, moving from the first moment and easing to a stop */
const sweep = (b: Clock, t: number) => { const k = clamp((t - b.textAt + .2) / Math.max(3, b.b - b.textAt - 1.2)); return 1 - Math.pow(1 - k, 2.2); };
const POSE: Record<string, (b: Clock, t: number) => Omit<Pose, 'op'>> = {
  hook: (b, t) => ({ n: 1, haze: .85, ero: 0 }),
  day: (b, t) => ({ n: 0, haze: 0, ero: 0 }),
  lapse: (b, t) => ({ n: 0, haze: 0, ero: 0 }),
  night: (b, t) => { const k = sweep(b, t); return { n: k, haze: .12 * k, ero: 0 }; },
  pool: (b, t) => ({ n: 1, haze: lerp(.12, .3, lin(b, t)), ero: 0 }),
  flip: (b, t) => ({ n: 1, haze: lerp(.3, .4, lin(b, t)), ero: 0 }),
  parcel: (b, t) => ({ n: 1, haze: .4, ero: 0, puff: clamp((t - b.textAt + .2) / Math.max(4, b.b - b.textAt - 1.5)) }),
  stop: (b, t) => { const own = !(TL && TL.beats.some(x => x.id === 'parcel')), k = sweep(b, t); return own ? { n: 1, haze: lerp(.4, .55, lin(b, t)), ero: 0, puff: clamp(k / .45), flat: clamp((k - .45) / .55) } : { n: 1, haze: lerp(.4, .55, lin(b, t)), ero: 0, puff: 1, flat: k }; },
  build: (b, t) => ({ n: 1, haze: lerp(.55, 1, sweep(b, t)), ero: 0 }),
  lingers: (b, t) => ({ n: 1, haze: 1, ero: 0 }),
  sunrise: (b, t) => ({ n: 1, haze: 1, ero: lerp(0, .55, sweep(b, t)) }),
  break: (b, t) => { const own = !(TL && TL.beats.some(x => x.id === 'sunrise')); return { n: 1, haze: 1, ero: lerp(own ? 0 : .55, 1, sweep(b, t)) }; },
  'r-night': (b, t) => ({ n: 1, haze: .3, ero: 0 }),
  'r-trap': (b, t) => ({ n: 1, haze: lerp(.5, .9, lin(b, t)), ero: 0, puff: 1, flat: lin(b, t) }),
  'r-morning': (b, t) => ({ n: 1, haze: 1, ero: lerp(0, 1, lin(b, t)) }),
};
const rawPose = (b: Clock, t: number): Omit<Pose, 'op'> => (POSE[b.id] ? POSE[b.id](b, t) : { n: 0, haze: 0, ero: 0 });
const same = (a: Omit<Pose, 'op'>, b: Omit<Pose, 'op'>) => Math.abs(a.n - b.n) < .02 && Math.abs(a.haze - b.haze) < .05 && Math.abs(a.ero - b.ero) < .03 && (a.puff === undefined) === (b.puff === undefined);
function poseOf(t: number): Pose {
  if (!TL) return { n: 0, haze: 0, ero: 0, op: 1 };
  const bs = TL.beats;
  if (!bs.length || t < bs[0].a) return { n: 1, haze: .85, ero: 0, op: 1 };
  let b: Clock | null = null; try { b = TL.clockAt(t); } catch { b = null; }
  if (!b) return { n: 0, haze: 0, ero: 0, op: 1 };
  const self = b.id === 'hold' && b.prev ? b.prev : b, tt = b.id === 'hold' ? Math.min(t, self.b) : t, base = rawPose(self, tt);
  const idx = bs.findIndex(x => x.id === self.id), next = idx >= 0 ? bs[idx + 1] : undefined;
  let op = 1;
  if (b.id !== 'hold' && self.prev && !same(rawPose(self.prev, self.prev.b), rawPose(self, self.a))) op *= clamp((t - self.a - .2) / .8);
  if (b.id !== 'hold' && next && next.id !== 'hold' && !same(rawPose(self, self.b), rawPose(next, next.a))) op *= clamp((self.b - t - .2) / .8);
  return { ...base, op };
}
function setup(T: Timeline) { TL = T; }

/** the temperature (°C) at height h (units of 100 m): by day falling about 0.65 °C per 100 m; by night rising from the
 *  cold ground to the lid's top, then falling again; in the morning the mixed layer eats up from the ground */
function tempAt(h: number, ps: Pose) {
  const day = 18 - .65 * h;
  const night = h < LID ? lerp(8, 12, h / LID) : 12 - .65 * (h - LID);
  let T = lerp(day, night, ps.n);
  const mh = ps.ero * (LID + .6);
  if (ps.ero > 0 && h < mh) T = lerp(T, lerp(night, 12.5 - .65 * h, 1) + 0, clamp((mh - h) / .6 + .5));
  return T;
}
const profX = (T: number) => (T - 12) * .28;

/* ================= drawing ================= */
type WS = { lit?: string; litK?: number; prof?: number; wind?: number; rays?: number; heat?: number; eat?: number };
function hatchSlab(c: Cam, z0: number, z1: number, ink: string, op: number) {
  if (op <= .003 || z1 - z0 < .02) return '';
  const id = K.uid('hl'), cor = (z: number) => ([[-L, -L, z], [L, -L, z], [L, L, z], [-L, L, z]] as V3[]).map(q => scr(c, q)), b = cor(z0), tp = cor(z1);
  let s = `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="14" height="14" patternTransform="rotate(45)"><rect width="14" height="14" fill="${ink}" fill-opacity=".12"/><line x1="0" y1="0" x2="0" y2="14" stroke="${ink}" stroke-width="4"/></pattern></defs>`;
  s += `<g${K.opAttr(op)}><path d="${K.pth([b[1], b[2], tp[2], tp[1]] as any, true)}" fill="url(#${id})"/><path d="${K.pth([b[2], b[3], tp[3], tp[2]] as any, true)}" fill="url(#${id})"/>`;
  s += pathEl([b[1], b[2], b[3]], ink, 2.4 * SW, {}) + pathEl([tp[1], tp[2], tp[3]], ink, 2.4 * SW, {}) + pathEl([tp[3], tp[0], tp[1]], ink, 1.6 * SW, { dash: '8 7' }) + '</g>';
  return s;
}
function slab(c: Cam, z0: number, z1: number, fill: string, op: number, stroke?: string) {
  if (op <= .003 || z1 - z0 < .02) return '';
  const cor = (z: number) => ([[-L, -L, z], [L, -L, z], [L, L, z], [-L, L, z]] as V3[]).map(q => scr(c, q));
  const b = cor(z0), tp = cor(z1);
  // the two near faces and the top, as one translucent body
  let s = `<path d="${K.pth([b[1], b[2], tp[2], tp[1]] as any, true)}" fill="${fill}" fill-opacity="${(op * .75).toFixed(3)}" stroke="none"/>`;
  s += `<path d="${K.pth([b[2], b[3], tp[3], tp[2]] as any, true)}" fill="${fill}" fill-opacity="${(op * .9).toFixed(3)}" stroke="none"/>`;
  s += `<path d="${K.pth(tp as any, true)}" fill="${fill}" fill-opacity="${(op * .55).toFixed(3)}" stroke="${stroke ?? 'none'}" stroke-width="${f1(1.6 * SW)}"/>`;
  return s;
}
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page(), ps = poseOf(t), lk = (id: string) => (ws.lit === id ? ws.litK ?? 1 : 0);
  K.setLOD(c.k);
  let s = K.em(K.box(-L, -L, -.5, 2 * L, 2 * L, .5, { top: 'face' }), c, 'ground', 'normal');
  // under the title card the haze breathes (the world is faint there, and something must keep moving)
  const a1 = TL && TL.beats.length ? TL.beats[0].a : 4, tp = t < a1 ? .35 * (.5 - .5 * Math.cos(2 * Math.PI * t / 2.6)) * clamp((a1 - t) / 1) : 0;
  // the town: buildings, then the chimneys
  BLD.forEach(([u, vv, w, d, h]) => { s += K.em(K.box(u, vv, 0, w, d, h, { top: 'face' }), c, 'structure', 'normal'); });
  CHIM.forEach(q => { s += K.em(K.box(q[0] - .18, q[1] - .18, 0, .36, .36, CH_H, { top: 'face' }), c, 'structure', 'lit'); });
  // the air: the cold layer on the ground and the warm lid above it (night), eaten from below in the morning
  const mh = ps.ero * (LID + .6), cold = col('water', 'face', 'lit'), warm = accent('power');
  const nl = ps.n * (1 - clamp((ps.ero - .85) / .15));
  const cl = Math.max(lk('cold'), 0), ll = Math.max(lk('lid'), 0);
  const coldInk = K.markOn('water', PG.bg, 3), lidInk = K.markOn('power', PG.bg, 4);
  s += slab(c, Math.min(mh, POOL), POOL, cold, nl * (.36 + .2 * cl + .25 * clamp(ps.haze)) * clamp((POOL - mh) / .7), coldInk);
  s += hatchSlab(c, Math.max(mh, POOL), LID, lidInk, nl * (.6 + .4 * ll) * clamp((LID - Math.max(mh, POOL)) / .7));
  if (nl > .3) { K.mark('cold-layer', coldInk, 1, PG.bg); K.mark('warm-lid', lidInk, 1, PG.bg); }
  // the morning: the mixed layer growing up from the ground (pale)
  if (ps.ero > .01) s += slab(c, 0, Math.min(mh, LID + .6), PG.bg, .55 * clamp(ps.ero / .1) * (1 - clamp((ps.ero - .85) / .15)), K.markOn('air', PG.bg, 3));
  // the haze under the lid (rising and thinning out once the lid breaks)
  const freed = clamp((ps.ero - .75) / .25), hzTop = lerp(POOL + .3, 6, freed), hzc = K.markOn('ground', PG.bg, 3);
  if (tp > .005) s += slab(c, .05, POOL + .3, col('ground', 'stroke'), tp);
  { const nH = Math.round(320 * clamp(ps.haze)); for (let i = 0; i < nH; i++) { const u = ((i * 61) % 100) / 100 * 2 * L - L, vv = ((i * 37 + 13) % 100) / 100 * 2 * L - L, z = .15 + (((i * 29) % 100) / 100) * (hzTop - .15), p = scr(c, [u + .2 * Math.sin(t * .3 + i), vv, z]); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(Math.max(2, c.k * .07))}" fill="${hzc}"${K.opAttr(.7 * (1 - .7 * freed))}/>`; }
    if (nH > 10) K.mark('haze', hzc, 1, PG.bg); }
  // the smoke: puffs from each chimney, rising high and drifting off by day, stopping at the lid and spreading by night
  const sc = K.markOn('ground', PG.bg, 3), wind = (ws.wind ?? (1 - ps.n)) * (1 - nl), dimS = ps.puff !== undefined ? .3 : 1;
  CHIM.forEach((q, ci) => {
    for (let i = 0; i < 16; i++) {
      const p = (t * .12 + i / 16 + ci * .31) % 1, sd = ((i * 37 + ci * 11) % 100) / 100 - .5, sd2 = ((i * 53 + ci * 7) % 100) / 100 - .5;
      const dayQ: V3 = add(q, [p * 7 * wind + sd * 1.2 * p, sd2 * 1.2 * p - p * 2 * wind, CH_H + p * 7.5]);
      const top = nl > .5 ? POOL + .3 : lerp(TOPH - 1, POOL + .3, nl), riseP = clamp(p * 3), spreadP = clamp((p - .33) / .67);
      const nightQ: V3 = add(q, [sd * 5 * spreadP, sd2 * 5 * spreadP, CH_H + (top - CH_H) * riseP - .4 * spreadP * Math.abs(sd)]);
      const k = nl, qq: V3 = [lerp(dayQ[0], nightQ[0], k), lerp(dayQ[1], nightQ[1], k), lerp(dayQ[2], nightQ[2], k)];
      const pp = scr(c, qq), r = Math.max(3, c.k * (.16 + .22 * p));
      s += `<circle cx="${f1(pp[0])}" cy="${f1(pp[1])}" r="${f1(r)}" fill="${sc}"${K.opAttr(dimS * .8 * (1 - .6 * p * (1 - k)))}/>`;
    }
  });
  K.mark('smoke', sc, dimS, PG.bg);
  // the Sun's warming (day and morning) or the ground's heat going off to space (night)
  const rays = ws.rays ?? 0, heat = ws.heat ?? 0, PC = K.markOn('power', PG.bg, 3.2);
  if (rays > .01) {
    for (let i = 0; i < 5; i++) { const g = rayG(i), a = scr(c, add(g, RAYD)), bb = scr(c, g); s += pathEl([a, bb], PC, 2.8 * SW, { op: rays, dash: '14 10', off: -t * 30 }) + K.arrowHead(bb, a, PC, 14, rays); }
    K.mark('sunlight', PC, rays, PG.bg);
  }
  if (heat > .01) {
    const hc = K.markOn('water', PG.bg, 3);
    for (let i = 0; i < 6; i++) {
      const g = heatG(i), ph = (t * .5 + i * .23) % 1, pts: number[][] = [];
      for (let j = 0; j <= 16; j++) { const z = .2 + (j / 16) * 3.2 + ph * .8; const q = add(g, [.22 * Math.sin(j * 1.6 + t * 4), -.22 * Math.sin(j * 1.6 + t * 4), z]); pts.push(scr(c, q)); }
      s += pathEl(pts, hc, 3.4 * SW, { op: heat * (1 - .4 * ph) }) + K.arrowHead(pts[pts.length - 1], pts[pts.length - 3], hc, 14, heat * (1 - .4 * ph));
    }
    K.mark('heat-loss', hc, heat, PG.bg);
  }
  // the morning: warm bubbles rising into the cold layer
  const eat = (ws.eat ?? 0) * ps.op;
  if (eat > .01) {
    const bc = K.markOn('power', PG.bg, 3.2);
    for (let i = 0; i < 9; i++) { const ph = (t * .35 + i * .11) % 1, g: V3 = [-4 + (i * 1.1) % 8, -4 + ((i * 2.3) % 8), 0], z = ph * Math.max(.6, mh), p = scr(c, add(g, [0, 0, z])), r = c.k * .4; s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(r)}" fill="${PG.bg}" fill-opacity=".5" stroke="${bc}" stroke-width="3"${K.opAttr(eat * (1 - .6 * ph))}/>` + pathEl([[p[0], p[1] + r * .45], [p[0], p[1] - r * .45]], bc, 2.4, { op: eat * (1 - .6 * ph) }) + K.arrowHead([p[0], p[1] - r * .55], [p[0], p[1] + r * .4], bc, 8, eat * (1 - .6 * ph)); }
    K.mark('warm-bubbles', bc, eat, PG.bg);
  }
  // the wind (day): arrows carrying the smoke away
  if (wind > .05 && (ws.wind ?? 1) > .01) {
    const wc = col('air', 'stroke');
    [3.2, 5.2].forEach((z, i) => { const o = (t * .8 + i * .5) % 1, a = scr(c, [-6 + o * 2, -9.5, z]), bb = scr(c, [2 + o * 2, -9.5, z]); s += pathEl([a, bb], wc, 3 * SW, { op: wind * .9 }) + K.arrowHead(bb, a, wc, 14, wind * .9); });
    K.mark('wind', wc, wind, PG.bg);
  }
  // the single puff: warm as it leaves the chimney, cooler as it climbs, flattening at the lid
  if (ps.puff !== undefined) {
    const q0 = add(CHIM[1], [0, 0, CH_H + .25]), fl = ps.flat ?? 0, z = lerp(0, POOL - .05 - (CH_H + .25), 1 - Math.pow(1 - ps.puff, 1.6)) + .06 * Math.sin(t * 2.2) * fl;
    { const g = (du: number, dv: number) => scr(c, add(CHIM[1], [du, dv, POOL])), gc = K.markOn('power', PG.bg, 4); s += pathEl([g(-1.6, -1.6), g(1.6, -1.6), g(1.6, 1.6), g(-1.6, 1.6), g(-1.6, -1.6)], gc, 2.4 * SW, { dash: '9 7', op: ps.op }) + pathEl([scr(c, add(CHIM[1], [1.6, 1.6, 0])), g(1.6, 1.6)], gc, 1.8 * SW, { dash: '5 6', op: ps.op }); K.mark('lid-base', gc, ps.op, PG.bg); }
    const p = scr(c, add(q0, [0, 0, z])), R = c.k * .5, pc = K.markOn('power', PG.bg, 4.5), cool = clamp(ps.puff);
    s += `<ellipse cx="${f1(p[0])}" cy="${f1(p[1])}" rx="${f1(R * (1 + 1.8 * fl))}" ry="${f1(R * (1 - .55 * fl))}" fill="${PG.ink}" fill-opacity="${(.08 + .62 * cool).toFixed(3)}" stroke="${pc}" stroke-width="${f1(3.4 * SW)}"${K.opAttr(ps.op)}/>`;
    K.mark('puff', pc, ps.op, PG.bg);
    if (ps.puff > 0) K.moving('puff', c, [add(q0, [0, 0, z]), add(q0, [1, 1, z + .6]), add(q0, [-1, -1, z - .6])]);
  }
  // the thermometer pole and the temperature profile beside it (further right = warmer)
  const pr = ws.prof ?? 0;
  if (pr > .01) {
    const tc = PG.ink, pts: number[][] = [];
    s += pathEl([scr(c, POLE), scr(c, add(POLE, [0, 0, TOPH]))], col('structure', 'stroke'), 2.6 * SW, { op: pr });
    for (let i = 0; i <= 45; i++) { const h = TOPH * i / 45; pts.push(scr(c, add(add(POLE, mul(RIGHT, profX(tempAt(h, ps)))), [0, 0, h]))); }
    const lc = K.markOn('signal', PG.bg, 3.4);
    s += pathEl(pts, lc, 3.4 * SW, { op: pr, cap: 'round' });
    [0, 1.5, 3, 4.5, 6.5].forEach(h => { const p = scr(c, add(add(POLE, mul(RIGHT, profX(tempAt(h, ps)))), [0, 0, h])); s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="5.5" fill="${lc}"${K.opAttr(pr)}/>`; });
    K.mark('profile', lc, pr, PG.bg);
  }
  return s;
}

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const O: V3 = [0, 0, 0];
const C = {
  /** the town, the air above it and the pole; the caption on the right (16:9) or above (9:16) */
  wide: () => A(cam(33, [0, 0, 2.5], 560, 560), cam(30, [0, 0, 2.5], 520, 1130)),
  /** closer on a chimney and the layers */
  near: () => A(cam(38, [1.6, -.4, 1.5], 600, 640), cam(34, [1.6, -.4, 1.5], 540, 1120)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on the tile's right corner (16:9) or its top corner (9:16): they never move */
const tileCap = (c: Cam) => A(capH(P(c, [L, -L, 0]), 'right', { x: 1180 }), capV(P(c, [-L, -L, 0]), 'top'));
/** close up: on a building's roof corner (still) in 16:9 */
const nearCap = (c: Cam) => A(capH(P(c, [4.4, -3.2, .6]), 'right', { x: 1180 }), capV(P(c, [-L, -L, 0]), 'top'));
const lab = (b: Clock, id: string, t: number, c: Cam, q: V3, h: number[], v: number[], ah: 'start' | 'end' = 'start', av: 'start' | 'end' = 'start') => {
  if (!has(b, id)) return '';
  const p = P(c, q);
  return K.label(b, id, t, p, A([p[0] + h[0], p[1] + h[1]], [p[0] + v[0], p[1] + v[1]]), A(ah, av) as any);
};
const SPOT: Record<string, [number[], number[], 'start' | 'end']> = {
  R1: [[1000, 230], [560, 795], 'start'], R2: [[1000, 300], [560, 885], 'start'], R3: [[1000, 370], [560, 885], 'start'],
  L1: [[90, 250], [70, 820], 'start'], L2: [[90, 330], [70, 885], 'start'], L3: [[90, 420], [70, 885], 'start'], L4: [[80, 770], [70, 1300], 'start'], X1: [[70, 850], [60, 1385], 'start'],
};
/** a label with its plate at a fixed spot (its leader runs to the thing it names) */
const labAt = (b: Clock, id: string, t: number, c: Cam, q: V3, spot: keyof typeof SPOT) => {
  if (!has(b, id)) return '';
  const S = SPOT[spot];
  return K.label(b, id, t, P(c, q), A(S[0], S[1]), S[2] as any);
};
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };
const profAt = (h: number, t: number): V3 => add(add(POLE, mul(RIGHT, profX(tempAt(h, poseOf(t))))), [0, 0, h]);

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
const into = (b: Clock, t: number) => clamp((t - b.settleEnd) / .8);
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'ground',
    text: 'Thick smog settled over Delhi on 9 November, after Diwali. What keeps smog pinned so close to the ground?',
    shot: C.wide,
    items: [NTS, { id: 'hz', text: 'HAZE', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'hz', t, c, [L, -3, 1], 'R2'), tileCap(c)); },
  },
  day: {
    acc: 'power',
    text: 'On a normal day, sunlight warms the ground and warm air rises, carrying smoke high up, where it mixes and blows away.',
    short: 'By day, sunlight warms the ground and warm air rises, carrying smoke high up, where it mixes and blows away.',
    shot: C.wide,
    items: [NTS, { id: 'sl', text: 'SUNLIGHT', at: 1.2 }, { id: 'wd', text: 'WIND', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'sl', t, c, SUNRAY, 'L1') + labAt(b, 'wd', t, c, [3.2, -9.5, 5.2], 'R1'), tileCap(c), undefined, { rays: 1, prof: into(b, t) }); },
  },
  lapse: {
    acc: 'signal',
    text: 'Usually the air gets cooler the higher you go: on average about 6.5 °C colder for every kilometre.',
    shot: C.wide,
    items: [NTS, { id: 'pf', text: 'TEMPERATURE', at: 1.2 }, { id: 'co', text: 'COOLER HIGHER UP', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'pf', t, c, profAt(1, t), 'L4') + labAt(b, 'co', t, c, profAt(6.5, t), 'L1'), tileCap(c), undefined, { prof: into(b, t), rays: .6 }); },
  },
  night: {
    acc: 'water',
    text: 'On a clear, calm night, the ground radiates heat away and cools faster than the air above it.',
    shot: C.wide,
    items: [NTS, { id: 'hl', text: 'HEAT RADIATING', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'hl', t, c, HEATPT, 'L1'), tileCap(c), undefined, { heat: into(b, t), prof: 1 }); },
  },
  pool: {
    acc: 'water',
    text: 'Air touching the ground chills into a cold, heavy layer. Above it, warmer air left from the day sits like a lid.',
    shot: C.wide,
    items: [NTS, { id: 'cl', text: 'COLD, HEAVY AIR', at: 1.2 }, { id: 'ld', text: 'WARM LID', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'cl', t, c, [1, L, 1.1], 'X1') + labAt(b, 'ld', t, c, [L, -5.5, 3.1], 'R1'), tileCap(c), 'cold', { prof: 1, heat: .6 }); },
  },
  flip: {
    acc: 'signal',
    text: 'So near the ground, the air now gets warmer the higher you go. That upside-down layer is a temperature inversion.',
    shot: C.wide,
    items: [NTS, { id: 'iv', text: 'INVERSION', at: 1.2 }, { id: 'wu', text: 'WARMER HIGHER UP', at: 2.6 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'iv', t, c, profAt(1.4, t), 'L4') + labAt(b, 'wu', t, c, profAt(2.8, t), 'L2'), tileCap(c), 'lid', { prof: 1 }); },
  },
  parcel: {
    acc: 'power',
    text: 'A puff of warm smoke rises from a chimney, but it cools as it climbs, because rising air expands.',
    shot: C.near,
    items: [NTS, { id: 'pu', text: 'A PUFF OF SMOKE', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t), ps = poseOf(t), z = lerp(0, LID - .5 - CH_H, inOut(ps.puff ?? 0)); return view(b, t, c, ntsTag(b, t) + lab(b, 'pu', t, c, add(CHIM[1], [0, 0, CH_H + .25]), [-110, 90], [-90, 130], 'end', 'end'), nearCap(c)); },
  },
  stop: {
    acc: 'power',
    text: 'At the warm lid, the puff is cooler and heavier than the air around it, so it stops rising and is trapped.',
    short: 'The rising puff cools. At the lid it is cooler and heavier than the air around it, so it stops.',
    shot: C.near, push: 0,
    items: [NTS, { id: 'sp', text: 'STOPS RISING', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + lab(b, 'sp', t, c, add(CHIM[1], [0, 0, POOL + .25]), [-120, -90], [-100, -120], 'end', 'end'), nearCap(c), 'lid'); },
  },
  build: {
    acc: 'ground',
    text: 'With little wind to carry it away, smoke keeps collecting under the lid, and the haze near the ground thickens.',
    shot: C.wide,
    items: [NTS, { id: 'hb', text: 'HAZE BUILDS', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'hb', t, c, [L, -3, 1], 'R2'), tileCap(c), undefined, { prof: 1 }); },
  },
  lingers: {
    acc: 'ground',
    text: 'A lid like this often forms by early evening and lingers into the next morning, for a few hours after sunrise.',
    shot: C.wide,
    items: [NTS, { id: 'sd', text: 'STILL THERE AT DAWN', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'sd', t, c, [L, -5.5, 3.1], 'R1'), tileCap(c), 'lid', { prof: 1 }); },
  },
  sunrise: {
    acc: 'power',
    text: 'After sunrise, the Sun warms the ground again, and rising warm air eats into the cold layer and the lid.',
    shot: C.wide,
    items: [NTS, { id: 'wb', text: 'WARM AIR RISES', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'wb', t, c, [L, -2.5, .6], 'R3'), tileCap(c), undefined, { rays: into(b, t), eat: into(b, t), prof: 1 }); },
  },
  break: {
    acc: 'power',
    text: 'Often within a few hours of sunrise the lid breaks, and the trapped haze can mix upwards and drift away.',
    short: 'Often within hours of sunrise, rising warm air breaks the lid, and the trapped haze can mix upwards and drift away.',
    shot: C.wide,
    items: [NTS, { id: 'bk', text: 'THE LID BREAKS', at: 1.2 }],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t) + labAt(b, 'bk', t, c, [L, -4.5, LID], 'R1'), tileCap(c), undefined, { rays: 1, eat: 1, prof: 1 }); },
  },
  'r-night': {
    acc: 'water',
    text: 'On clear, calm nights the ground cools fast, leaving warmer air above colder air: an inversion, which acts as a lid.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), tileCap(c), 'lid', { prof: 1, heat: 1 }); },
  },
  'r-trap': {
    acc: 'ground',
    text: 'Smoke that rises into the lid is cooler and heavier than the air there, so it stops and builds up underneath.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), tileCap(c), undefined, { prof: 1 }); },
  },
  'r-morning': {
    acc: 'power',
    text: 'Sunshine warms the ground again, and usually within hours rising air breaks the lid and the haze can escape.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), tileCap(c), undefined, { rays: 1, eat: 1, prof: 1 }); },
  },
  hold: {
    acc: 'power', text: '', shot: C.wide, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: { rays: 1, prof: 1 }, over: ntsTag(b, t) }; },
  },
};

const world: K.World = { slug: 'smog-lid', title: 'How a warm *lid* traps smog', beats, draw, setup };
export default world;
