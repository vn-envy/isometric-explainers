/* How a monarch butterfly finds Mexico: ONE world, opened in place, and its beat library (SCHEMATIC: the butterfly is
 * drawn far larger than it is; the NOT TO SCALE tag stays up). Level L1: a slab of land seen from above at an angle,
 * north towards the top left, with a fir-forest MOUNTAIN to the south-west (the bottom of the picture) and a dashed
 * ROUTE to it from the north-east. The SUN, drawn high in a schematic sky, rises in the east (top right), passes the
 * south at noon and sets in the west (left). A MONARCH flies the route; a dashed line runs from it to the Sun, an arrow shows its heading,
 * and an arc the SUN ANGLE between them. Kept fixed all day, that angle would bend its path; a clock (in its antennae,
 * opened in a magnifier) shifts the angle as the Sun moves, so the heading stays south-west. Every number on screen is
 * an item's or a caption's text; script.md sources each. */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, live, accent, page, SW } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];
const D2R = Math.PI / 180;

/* ================= the world (schematic units) ================= */
const L = 9;                                   // the slab: -L..L in u and v
const FLY = 1.5;                               // the butterfly's height above the land
const START: V3 = [-6.2, -6.2, FLY], END: V3 = [5.2, 5.2, FLY];      // north-east (top) to south-west (bottom)
const MTN: V3 = [6.4, 6.4, 0], MR = 2.6, MH = 2.6;                   // the fir-forest mountain
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const lerp3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** a compass bearing (degrees clockwise from north) as a direction on the land: north is -u (up-left on screen), east -v (up-right) */
const dirB = (B: number): V3 => [-Math.cos(B * D2R), -Math.sin(B * D2R), 0];
const HEAD = 225;                              // south-west
const NARROW: V3 = [3, 8.5, 0];                   // the north arrow's foot (on the land's lower-left edge)
const TEST_O: V3 = [-1.4, -1.4, 1.5];             // where the two painted butterflies set off (side by side)
const testAt = (B: number, k: number): V3 => add(TEST_O, mul(dirB(B), 1.6 + 4.1 * k));
const CLEAR_B = HEAD, BLACK_B = 344;
/** the Sun through the day (f: 0 sunrise .. 1 sunset): its bearing (east, south, west) and its height */
const sunB = (f: number) => 90 + 180 * f;
const sunEl = (f: number) => 40 + 25 * Math.sin(Math.PI * clamp(f));     // kept high: a schematic sky above the land
/** the Sun stands off the land in its bearing and is lifted until it sits in the sky just above the land's far edges
 * (the camera looks north-east, so a true southern sky would fall in front of the land: schematic, as script.md says) */
const SUN_DH = 8, SKY_GAP = 3.2;
const sunAt = (f: number): V3 => {
  const d = dirB(sunB(f)), u = d[0] * SUN_DH, v = d[1] * SUN_DH, xk = .866 * (u - v), sky = 7.5 - .577 * Math.abs(xk) + SKY_GAP;
  return [u, v, (u + v) / 2 + 1.5 + sky];
};
const routeAt = (s: number): V3 => lerp3(START, END, clamp(s));
/** the path it would take keeping one Sun angle all day (a0 = the morning's angle): it bends round with the Sun */
const F0 = .32, F1 = .9, GH_LEN = 11;
function ghostAt(k: number, from: V3): V3 {
  let p: V3 = from; const n = 60, a0 = HEAD - sunB(F0);
  for (let i = 0; i < Math.round(n * clamp(k)); i++) { const f = lerp(F0, F1, (i + .5) / n); p = add(p, mul(dirB(sunB(f) + a0), GH_LEN / n)); }
  return p;
}

/* ================= what is on screen, per beat ================= */
type Pose = { s: number; f: number; op: number; ghost?: number; test?: number };
let TL: Timeline | null = null;
/** the beat's own action: after its label, over d seconds (read, then watch) */
const actT0 = (b: Clock, id: string) => (has(b, id) ? b.at(id) + 1.25 : b.settleEnd + 1);
const actD = (b: Clock, id: string, dMax: number) => (has(b, id) ? clamp(b.b - actT0(b, id) - .6, 3, dMax) : dMax);
const actK = (b: Clock, t: number, id: string, d: number) => inOut(clamp((t - actT0(b, id)) / d));
const lin = (b: Clock, t: number) => clamp((t - b.a) / Math.max(1, b.b - b.a));
/** from when the caption comes up to just before the beat ends (moving from the first moment) */
const sweep = (b: Clock, t: number) => { const k = clamp((t - b.textAt + .2) / Math.max(3, b.b - b.textAt - 1.2)); return 1 - Math.pow(1 - k, 2.5); };
/** the slow drift: on along the route, the Sun climbing through the morning (it stays right of the land's top corner, clear of the labels on the left) */
const day = (t: number) => { const a1 = TL && TL.beats.length ? TL.beats[0].a : 4, tt = t + 4 * Math.min(t, a1); return Math.min(.55, .06 + tt / 150); };
const drift = (t: number) => clamp(.05 + t / 520, 0, .55);
const POSE: Record<string, (b: Clock, t: number) => Omit<Pose, 'op'>> = {
  sun: (b, t) => ({ s: .42 + .04 * lin(b, t), f: lerp(.22, .3, lin(b, t)) }),
  moves: (b, t) => { const k = sweep(b, t); return { s: .46, f: lerp(F0, F1, k), ghost: k }; },
  clock: (b, t) => { const k = sweep(b, t); return { s: lerp(.4, .66, k), f: lerp(F0, F1, k) }; },
  eyes: (b, t) => ({ s: lerp(.46, .5, lin(b, t)), f: lerp(.3, .36, lin(b, t)) }),
  antenna: (b, t) => ({ s: lerp(.66, .84, lin(b, t)), f: lerp(.35, .45, lin(b, t)) }),
  test: (b, t) => ({ s: .3, f: .45, test: sweep(b, t) }),
  tags: (b, t) => ({ s: lerp(.15, .62, actK(b, t, 'tw', actD(b, 'tw', 8))), f: lerp(.3, .6, lin(b, t)) }),
  arrive: (b, t) => ({ s: lerp(.8, 1, actK(b, t, 'fr', actD(b, 'fr', 6))), f: lerp(.4, .6, lin(b, t)) }),
  'r-sun': (b, t) => ({ s: lerp(.2, .62, lin(b, t)), f: lerp(.2, .42, lin(b, t)) }),
  'r-clock': (b, t) => { const k = lin(b, t); return { s: lerp(.4, .68, k), f: lerp(F0, F1, k) }; },
  'r-arrive': (b, t) => ({ s: lerp(.62, 1, lin(b, t)), f: lerp(.45, .6, lin(b, t)) }),
};
const rawPose = (b: Clock, t: number): Omit<Pose, 'op'> => (POSE[b.id] ? POSE[b.id](b, t) : { s: drift(t), f: day(t) });
const same = (a: Omit<Pose, 'op'>, b: Omit<Pose, 'op'>) => Math.abs(a.s - b.s) < .01 && Math.abs(a.f - b.f) < .02 && (a.ghost ?? 0) < .01 && (b.ghost ?? 0) < .01 && (a.test === undefined) === (b.test === undefined);
function poseOf(t: number): Pose {
  if (!TL) return { s: drift(t), f: day(t), op: 1 };
  const bs = TL.beats;
  if (!bs.length || t < bs[0].a) return { s: drift(t), f: day(t), op: 1 };
  let b: Clock | null = null; try { b = TL.clockAt(t); } catch { b = null; }
  if (!b) return { s: drift(t), f: day(t), op: 1 };
  const self = b.id === 'hold' && b.prev ? b.prev : b, tt = b.id === 'hold' ? Math.min(t, self.b) : t, base = rawPose(self, tt);
  const idx = bs.findIndex(x => x.id === self.id), next = idx >= 0 ? bs[idx + 1] : undefined;
  let op = 1;
  if (b.id !== 'hold' && self.prev && !same(rawPose(self.prev, self.prev.b), rawPose(self, self.a))) op *= clamp((t - self.a - .2) / .8);
  if (b.id !== 'hold' && next && next.id !== 'hold' && !same(rawPose(self, self.b), rawPose(next, next.a))) op *= clamp((self.b - t - .2) / .8);
  return { ...base, op };
}
function setup(T: Timeline) { TL = T; }

/* ================= drawing ================= */
type WS = { sun?: number; lit?: string; litK?: number; ray?: number; angle?: number; clock?: number; route?: number; towers?: number; tag?: number; north?: number };
/** the monarch, seen from above: four wings flapping round a body along its heading */
function monarch(c: Cam, q: V3, B: number, t: number, op: number, sz = 1, o: { tag?: boolean; dark?: boolean } = {}) {
  if (op <= .003) return '';
  const p = scr(c, q), h = scr(c, add(q, dirB(B))), dx = h[0] - p[0], dy = h[1] - p[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  const R = A(32, 34) * sz, flap = .55 + .45 * Math.abs(Math.sin(t * 6.5 + sz * 3)), PG = page(), wf = accent('power'), ink = PG.ink;
  const P = (a: number, b: number) => [p[0] + ux * a * R + nx * b * R * flap, p[1] + uy * a * R + ny * b * R * flap];
  const wing = (sd: number) => {
    const fore = [P(.15, 0), P(.75, sd * .55), P(.55, sd * 1.25), P(.05, sd * 1.15)], hind = [P(-.05, 0), P(-.05, sd * 1.05), P(-.55, sd * .9), P(-.6, sd * .35)];
    return `<path d="${K.pth(fore, true)}" fill="${wf}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="${K.pth(hind, true)}" fill="${wf}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`;
  };
  let s = `<g${K.opAttr(op)}>` + wing(1) + wing(-1);
  s += pathEl([P(-.55, 0), P(.55, 0)], ink, 4.2 * sz, { cap: 'round' });
  s += pathEl([P(.5, 0), P(.95, .32)], ink, 1.6, {}) + pathEl([P(.5, 0), P(.95, -.32)], ink, 1.6, {});
  if (o.tag) s += `<rect x="${f1(P(-.2, 0)[0] - 4)}" y="${f1(P(-.2, 0)[1] - 4)}" width="8" height="8" fill="${live('signal')}" stroke="${ink}" stroke-width="1.4"/>`;
  s += '</g>';
  K.mark('monarch', wf, op, PG.bg);
  return s;
}
function sunSVG(c: Cam, q: V3, op: number) {
  if (op <= .003) return '';
  const p = scr(c, q), R = A(26, 30), sc = accent('power'), PG = page();
  let s = `<g${K.opAttr(op)}>`;
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; s += pathEl([[p[0] + Math.cos(a) * R * 1.3, p[1] + Math.sin(a) * R * 1.3], [p[0] + Math.cos(a) * R * 1.7, p[1] + Math.sin(a) * R * 1.7]], sc, 3, { cap: 'round' }); }
  s += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(R)}" fill="${sc}" stroke="${PG.bg}" stroke-width="2"/></g>`;
  K.mark('sun', sc, op, PG.bg);
  return s;
}
function mountain(c: Cam) {
  const PG = page(), base = K.ringPts(MTN, [0, 0, 1], MR, 36).map(q => scr(c, q)), apex = scr(c, add(MTN, [0, 0, MH]));
  const hullP = K.hull([...base, apex] as any);
  let s = `<path d="${K.pth(hullP as any, true)}" fill="${col('ground', 'face', 'lit')}" stroke="${col('ground', 'stroke')}" stroke-width="1.8"/>`;
  // the shaded side (towards +u)
  const sh = K.hull([apex, ...K.ringPts(MTN, [0, 0, 1], MR, 36).filter(q => q[0] - MTN[0] > .2).map(q => scr(c, q))] as any);
  s += `<path d="${K.pth(sh as any, true)}" fill="${col('ground', 'shade')}" opacity=".55"/>`;
  // fir trees up the slopes
  const trees: V3[] = [];
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = MR * (.25 + .7 * ((i * .37) % 1)), h = MH * (1 - r / MR) * .92; trees.push([MTN[0] + r * Math.cos(a), MTN[1] + r * Math.sin(a), h]); }
  trees.sort((a, b) => K.depth(a) - K.depth(b)).forEach(q => {
    const b0 = scr(c, q), top = scr(c, add(q, [0, 0, .8])), w = c.k * .22;
    s += `<path d="M${f1(top[0])} ${f1(top[1])}L${f1(b0[0] + w)} ${f1(b0[1])}L${f1(b0[0] - w)} ${f1(b0[1])}Z" fill="${col('ground', 'shade')}" stroke="${col('ground', 'stroke')}" stroke-width="1.2"/>`;
  });
  return s;
}
/** the butterflies roosting on the firs: small, packed, slowly fanning */
function roost(c: Cam, t: number, op: number) {
  if (op <= .003) return '';
  let s = '';
  for (let i = 0; i < 18; i++) { const a = i * 2.1 + .4, r = MR * (.3 + .55 * ((i * .61) % 1)), h = MH * (1 - r / MR) * .92 + .45; s += monarch(c, [MTN[0] + r * Math.cos(a), MTN[1] + r * Math.sin(a), h], 200 + i * 40, t * .25 + i, op, .55); }
  return s;
}
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page(), ps = poseOf(t), lk = (id: string) => (ws.lit === id ? ws.litK ?? 1 : 0);
  K.setLOD(c.k);
  let s = K.em(K.box(-L, -L, -.6, 2 * L, 2 * L, .6, { top: 'face' }), c, 'ground', 'lit');
  // under the title card the sunlight on the land breathes (the world is faint there, and something must keep moving)
  const a1 = TL && TL.beats.length ? TL.beats[0].a : 4;
  if (t < a1) { const tp = .6 * (.5 - .5 * Math.cos(2 * Math.PI * t / 2.6)) * clamp((a1 - t) / 1); const top = ([[-L, -L, 0], [L, -L, 0], [L, L, 0], [-L, L, 0]] as V3[]).map(q => scr(c, q)); s += `<path d="${K.pth(top, true)}" fill="${accent('power')}" fill-opacity="${tp.toFixed(3)}"/>`; }
  // the route (dashed, on the land)
  const ro = Math.max(.55, lk('route'));
  s += pathEl([scr(c, [START[0], START[1], 0]), scr(c, [END[0], END[1], 0])], live('signal'), 2.2 * SW, { dash: '10 8', op: ro });
  // north (an arrow on the land)
  const n0 = scr(c, NARROW), n1 = scr(c, add(NARROW, mul(dirB(0), 3)));
  s += pathEl([n0, n1], PG.ink, 4.2 * SW, { cap: 'round' }) + K.arrowHead(n1, n0, PG.ink, 18, 1);
  // receiver towers along the route (tags beat)
  const tw = ws.towers ?? 0, bq = routeAt(ps.s);
  if (tw > .01) [.2, .45, .7].forEach((k, i) => {
    const g = add(routeAt(k), [1.6, -1.6, -FLY]), g0 = scr(c, g), g1 = scr(c, add(g, [0, 0, 2.2])), tc = PG.ink;
    s += `<g${K.opAttr(tw)}>` + pathEl([g0, g1], tc, 3) + pathEl([[g0[0] - 9, g0[1]], g1, [g0[0] + 9, g0[1]]], tc, 1.6) + '</g>';
    const near = clamp(1 - Math.hypot(bq[0] - g[0], bq[1] - g[1]) / 3.2);
    if (near > .05 && tw > .9) { s += K.rings(c, add(g, [0, 0, 2.2]), t, { role: 'signal', op: near, r0: .2, r1: 1.4, period: 1.1, n: 3 }); K.mark('ping-' + i, live('signal'), near, PG.bg); }
  });
  s += mountain(c);
  if (lk('roost') > .01 || ps.s > .97) s += roost(c, t, Math.max(lk('roost'), ps.s > .97 ? 1 : 0));
  // the Sun, the line to it, the heading and the Sun angle
  const a0t = TL && TL.beats.length ? TL.beats[0].a : 4, sq = sunAt(ps.f), sunUp = (ws.sun ?? 1) * ps.op * clamp((t - a0t + .4) / .8) * clamp(sunEl(ps.f) / 6) * clamp((ps.f + .1) / .1) * clamp((1.1 - ps.f) / .1);
  const realOp = ps.ghost !== undefined || ps.test !== undefined ? 0 : ps.op;
  const ry = (ws.ray ?? 0) * sunUp * realOp;
  if (ry > .01) { s += pathEl([scr(c, sq), scr(c, bq)], accent('power'), 2 * SW, { dash: K.DASH, op: ry }); K.mark('sun-line', accent('power'), ry, PG.bg); }
  s += sunSVG(c, sq, sunUp);
  const ang = (ws.angle ?? 0) * realOp;
  if (ang > .01) {
    const hd = dirB(HEAD), hc = live('signal'), sB = sunB(ps.f), arc: number[][] = [];
    for (let i = 0; i <= 30; i++) arc.push(scr(c, add(bq, mul(dirB(lerp(sB, HEAD, i / 30)), 1.7))));
    s += pathEl(arc, accent('power'), 3 * SW, { op: ang });
    s += K.force(c, add(bq, mul(hd, .9)), hd, [-hd[1], hd[0], 0], 2.6, hc, 1, ang);
    K.mark('heading', hc, ang, PG.bg); K.mark('sun-angle', accent('power'), ang, PG.bg);
    K.keepClear('heading', [scr(c, add(bq, mul(hd, 3.5))), scr(c, add(bq, mul(hd, 2.9)))], ang, 6);
  }
  // the clock (a dial beside it, the hour hand turning through the day)
  const ck = ws.clock ?? 0;
  if (ck > .01) {
    const p = scr(c, bq), cc = [p[0] + A(-80, -70), p[1] - A(10, 20)], R = A(22, 24), a = -Math.PI / 2 + (ps.f * 12 / 12) * Math.PI * 2 * .9;
    s += `<g${K.opAttr(ck * realOp)}><circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(R)}" fill="${PG.surface}" stroke="${PG.ink}" stroke-width="2.4"/>` +
      pathEl([cc, [cc[0] + Math.cos(a) * R * .7, cc[1] + Math.sin(a) * R * .7]], PG.ink, 3, { cap: 'round' }) + '</g>';
  }
  // the butterfly: on the route, or the what-if path, or the paint test
  if (ps.ghost !== undefined) {
    const from = routeAt(.28), g = ghostAt(ps.ghost, from), pts: number[][] = [];
    for (let i = 0; i <= 40; i++) pts.push(scr(c, ghostAt(ps.ghost * i / 40, from)));
    s += pathEl([scr(c, from), scr(c, add(from, mul(dirB(HEAD), 11)))], live('signal'), 1.8 * SW, { dash: K.DASH, op: .7 * ps.op });
    s += pathEl(pts, accent('power'), 2.6 * SW, { op: ps.op });
    const gB = ps.ghost > 0 ? sunB(lerp(F0, F1, ps.ghost)) + (HEAD - sunB(F0)) : HEAD;
    s += monarch(c, g, gB, t, ps.op);
    K.mark('what-if', accent('power'), ps.op, PG.bg);
    if (ps.ghost > .01 && ps.ghost < .99) K.moving('monarch', c, [add(g, [1, 1, 0]), add(g, [-1, -1, 0])]);
    // the same angle to the Sun, all day: the line to the Sun and the arc at the what-if butterfly
    if (sunUp > .05) {
      s += pathEl([scr(c, sq), scr(c, g)], accent('power'), 2 * SW, { dash: K.DASH, op: sunUp * ps.op });
      const arc: number[][] = [], sB = sunB(ps.f); for (let i = 0; i <= 24; i++) arc.push(scr(c, add(g, mul(dirB(lerp(sB, gB, i / 24)), 1.6))));
      s += pathEl(arc, accent('power'), 3 * SW, { op: ps.op });
    }
  } else if (ps.test !== undefined) {
    const o: V3 = TEST_O, k = ps.test, good = testAt(CLEAR_B, k);
    const lost = (kk: number): V3 => testAt(BLACK_B, kk);
    const lp: number[][] = []; for (let i = 0; i <= 30; i++) lp.push(scr(c, lost(k * i / 30)));
    s += pathEl([scr(c, o), scr(c, good)], live('signal'), 2.2 * SW, { dash: '10 8', op: ps.op }) + pathEl(lp, accent('power'), 2.2 * SW, { dash: '10 8', op: ps.op });
    s += monarch(c, good, CLEAR_B, t, ps.op) + monarch(c, lost(k), BLACK_B, t + 1, ps.op, 1, { dark: true });
    if (k > .01 && k < .99) K.moving('test', c, [add(good, [1, 1, 0]), add(lost(k), [-1, -1, 0])]);
  } else s += monarch(c, bq, HEAD, t, ps.op, 1, { tag: (ws.tag ?? 0) > .5 });
  if (ps.ghost === undefined && ps.test === undefined && ps.op > .3) K.moving('monarch', c, [add(bq, [1.2, 1.2, 0]), add(bq, [-1.2, -1.2, 0])]);
  if (sunUp > .3) K.moving('sun', c, [add(sq, [1.4, 1.4, 1.4]), add(sq, [-1.4, -1.4, -1.4])]);
  return s;
}

/* ================= the magnifier: the head and the antennae ================= */
function headIn(C0: number[], Rb: number, t: number, mode: 'eyes' | 'clock' = 'clock') {
  const PG = page(), sc = Rb / 200, cx = C0[0], cy = C0[1] + 40 * sc, ink = PG.ink;
  let s = `<circle cx="${f1(cx)}" cy="${f1(C0[1])}" r="${f1(Rb + 2)}" fill="${PG.surface}"/>`;
  // the head and two big eyes
  s += `<ellipse cx="${f1(cx)}" cy="${f1(cy + 40 * sc)}" rx="${f1(46 * sc)}" ry="${f1(38 * sc)}" fill="${ink}"/>`;
  const eyeC = mode === 'eyes' ? accent('power') : col('structure', 'stroke');
  [-1, 1].forEach(sd => { s += `<ellipse cx="${f1(cx + sd * 34 * sc)}" cy="${f1(cy + 30 * sc)}" rx="${f1(18 * sc)}" ry="${f1(22 * sc)}" fill="${eyeC}" stroke="${ink}" stroke-width="2"/>`; });
  if (mode === 'eyes') {
    // the Sun, low and to one side, and its light reaching the eyes
    const sp = [cx + 128 * sc, cy - 58 * sc], sc2 = accent('power');
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; s += pathEl([[sp[0] + Math.cos(a) * 30 * sc, sp[1] + Math.sin(a) * 30 * sc], [sp[0] + Math.cos(a) * 40 * sc, sp[1] + Math.sin(a) * 40 * sc]], sc2, 2.6, { cap: 'round' }); }
    s += `<circle cx="${f1(sp[0])}" cy="${f1(sp[1])}" r="${f1(24 * sc)}" fill="${sc2}"/>`;
    [-1, 1].forEach(sd => { s += pathEl([sp, [cx + sd * 30 * sc, cy + 26 * sc]], sc2, 3, { dash: '7 6', op: .5 + .5 * Math.abs(Math.sin(t * 2)) }); });
    K.mark('sun-to-eyes', sc2, 1, PG.surface);
  }
  // the antennae: long, clubbed tips
  const ac = live('signal');
  [-1, 1].forEach(sd => {
    const tip = [cx + sd * (105 + 9 * Math.sin(t * 1.3)) * sc, cy - 120 * sc];
    if (mode === 'clock') { const pu = .5 - .5 * Math.cos(t * 2.4 + sd); s += `<circle cx="${f1(tip[0])}" cy="${f1(tip[1])}" r="${f1((22 + 40 * pu) * sc)}" fill="${ac}" fill-opacity="${(.08 + .42 * pu).toFixed(3)}"/>`; }
    s += pathEl([[cx + sd * 14 * sc, cy + 8 * sc], [cx + sd * 50 * sc, cy - 60 * sc], tip], ac, 5, { cap: 'round' });
    s += `<ellipse cx="${f1(tip[0])}" cy="${f1(tip[1])}" rx="${f1(10 * sc)}" ry="${f1(16 * sc)}" fill="${ac}" transform="rotate(${sd * 30} ${f1(tip[0])} ${f1(tip[1])})"/>`;
  });
  K.mark('antennae', ac, 1, PG.surface);
  if (mode === 'eyes') return s;
  // the clock in them
  const cc = [cx, cy - 92 * sc], R = 30 * sc, a = t * .9;
  s += `<circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(R)}" fill="${PG.surface}" stroke="${ink}" stroke-width="3"/>`;
  s += pathEl([cc, [cc[0] + Math.cos(a) * R * .75, cc[1] + Math.sin(a) * R * .75]], ink, 3.4, { cap: 'round' }) + pathEl([cc, [cc[0] + Math.cos(a / 12) * R * .5, cc[1] + Math.sin(a / 12) * R * .5]], ink, 4, { cap: 'round' });
  return s;
}
const BUB = () => A({ c: [1330, 380], r: 210 }, { c: [540, 900], r: 150 });
const magTag = (b: Clock, id: string, t: number) => { if (!has(b, id)) return ''; const B = BUB(); const p = A([B.c[0] + B.r * .45, B.c[1] - B.r - 26], [B.c[0] - B.r * .72, B.c[1] - B.r * .92]); return K.tagItem(b, id, t, p[0], p[1], A('start', 'end') as any); };
/** a magnifier label with a leader: to the right eye (eyes) or the glowing antenna tip (antenna) */
const magLab = (b: Clock, id: string, t: number) => {
  if (!has(b, id)) return '';
  const B = BUB(), sc = B.r / 200, cx = B.c[0], cy = B.c[1] + 40 * sc;
  if (id === 'ey') return K.label(b, id, t, [cx + 34 * sc, cy + 30 * sc], A([B.c[0] + B.r + 20, B.c[1] + .62 * B.r], [B.c[0] + B.r + 20, B.c[1] + .62 * B.r]), 'start' as any);
  const tip = A([cx + 105 * sc, cy - 120 * sc], [cx - 105 * sc, cy - 120 * sc]);
  return K.label(b, id, t, tip, A([B.c[0] + B.r + 40, B.c[1] - .4 * B.r], [B.c[0] - B.r - 20, B.c[1] - .25 * B.r]), A('start', 'end') as any);
};
function magnifier(b: Clock, t: number, c: Cam, src: V3, id: string) {
  const B = BUB(), leave = b.unreveal(t, .8), t0 = b.revealStart;
  const bb: K.Bubble = { src: scr(c, src), r1: A(26, 22), c: B.c, r2: B.r, acc: accent(b.acc), chipId: id, cone: 'apart', inner: () => headIn(B.c, B.r, t, b.id === 'eyes' ? 'eyes' : 'clock') };
  const inBeat = t >= b.a && t <= b.b;
  return (inBeat ? K.bubbleCone(bb, t - t0, leave) : '') + K.bubble(bb, t - t0, leave);
}

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  /** the land, the route and the Sun's arc; the caption on the right (16:9) or above (9:16) */
  wide: () => A(cam(30, [0, 0, 1.5], 565, 580), cam(25, [0, 0, 1.5], 520, 1130)),
  /** closer on the butterfly mid-route and the Sun */
  near: () => A(cam(42, [-.6, -.6, 2.5], 620, 560), cam(33, [-.6, -.6, 2.5], 520, 1110)),
  /** the land lower left, a magnifier upper right (16:9) or above (9:16) */
  bub: () => A(cam(26, [0, 0, 1.5], 520, 640), cam(18, [0, 0, 1.5], 520, 1225)),
  /** the mountain forest */
  mtn: () => A(cam(32, [3.5, 3.5, 1.6], 560, 600), cam(27, [5.4, 5.4, 1.6], 500, 1200)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on the land's far right corner (it never moves) in 16:9, on its top-right edge in 9:16 (the Sun crosses the sky above the top corner) */
const landCap = (c: Cam, q: V3 = [L, -L, 0]) => A(capH(P(c, q), 'right', { x: 1180 }), capV(P(c, [6.6, -L, 0]), 'top'));
const mtnCap = (c: Cam) => A(capH(P(c, add(MTN, [0, 0, MH])), 'right', { x: 1180 }), capV(P(c, [2, -L, 0]), 'top'));
const capBub = (): K.CapPlaceLike => { const B = BUB(); return A(capH([B.c[0], B.c[1] + B.r], 'down', { y: B.c[1] + B.r + 60 }), capV([B.c[0], B.c[1] - B.r], 'top')); };
const lab = (b: Clock, id: string, t: number, c: Cam, q: V3, h: number[], v: number[], ah: 'start' | 'end' = 'start', av: 'start' | 'end' = 'start') => {
  if (!has(b, id)) return '';
  const p = P(c, q);
  return K.label(b, id, t, p, A([p[0] + h[0], p[1] + h[1]], [p[0] + v[0], p[1] + v[1]]), A(ah, av) as any);
};
/** a label whose plate stays put while the thing it names moves */
const labFix = (b: Clock, id: string, t: number, c: Cam, q: V3, plate: number[], plateV: number[], ah: 'start' | 'end' = 'start', av: 'start' | 'end' = 'start') => {
  if (!has(b, id)) return '';
  return K.label(b, id, t, P(c, q), A(plate, plateV), A(ah, av) as any);
};
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };
const NORTH = { id: 'no', text: 'NORTH', at: 0, phase: 'reveal' as const, until: 'keep' as const };
const northTag = (b: Clock, t: number, c: Cam) => { if (!has(b, 'no')) return ''; const p = scr(c, add(NARROW, mul(dirB(0), 3.3))); return K.tagItem(b, 'no', t, p[0] - 10, p[1] - 10, 'end'); };

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
const into = (b: Clock, t: number) => clamp((t - b.settleEnd) / .8);
const outof = (b: Clock, t: number) => 1 - clamp((t - b.b + 1) / 1);
/** the scene's Sun fades out as a magnifier opens and back in as the beat ends */
const sunAside = (b: Clock, t: number) => Math.max(1 - clamp((t - b.a) / .6), clamp((t - b.b + .7) / .6));
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}
const flyNow = (t: number) => routeAt(poseOf(t).s);
const sunNow = (t: number) => sunAt(poseOf(t).f);
const tags = (b: Clock, t: number, c: Cam) => ntsTag(b, t) + northTag(b, t, c);

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'power',
    text: 'Monarch butterflies are arriving in Mexico’s mountain forests after flying up to about 3,000 miles. How do they keep their course?',
    short: 'Monarchs are arriving in Mexico’s mountain forests after flying up to about 3,000 miles. How do they keep their course?',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'mo', text: 'A MONARCH', at: 1.2 }, { id: 'fo', text: 'FIR FORESTS', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + labFix(b, 'mo', t, c, flyNow(t), [100, 300], [80, 900], 'start', 'start') + lab(b, 'fo', t, c, add(MTN, [0, 0, MH]), [70, -40], [70, 45], 'start', 'start');
      return view(b, t, c, over, landCap(c), 'route', {});
    },
  },
  newgen: {
    acc: 'signal',
    text: 'None of these butterflies has been to Mexico before. They emerged as adults up north in late summer, yet they find the way.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'ft', text: 'FIRST TRIP', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + labFix(b, 'ft', t, c, flyNow(t), [100, 300], [80, 900], 'start', 'start');
      return view(b, t, c, over, landCap(c), 'route');
    },
  },
  sun: {
    acc: 'power',
    text: 'They steer by the Sun. A monarch holds the Sun at an angle to its flight, and that angle points it south-west.',
    short: 'They steer by the Sun, holding it at an angle to their flight that points them south-west.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'sa', text: 'SUN ANGLE', at: 1.2 }, { id: 'sw', text: 'SOUTH-WEST', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t), q = flyNow(t);
      const over = tags(b, t, c) + labFix(b, 'sa', t, c, add(q, mul(dirB(lerp(sunB(poseOf(t).f), HEAD, .5)), 1.7)), [720, 600], [600, 1240], 'start', 'start') + lab(b, 'sw', t, c, add(q, mul(dirB(HEAD), 3.5)), [60, 50], [-46, 14], 'start', 'end');
      return view(b, t, c, over, landCap(c), undefined, { ray: 1, angle: into(b, t) * outof(b, t) });
    },
  },
  eyes: {
    acc: 'power',
    text: 'Its eyes find the Sun: the main part of each eye picks out where the Sun sits along the horizon.',
    short: 'Its eyes find the Sun, picking out where it sits along the horizon.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, NORTH, { id: 'cu', text: 'THE HEAD, CLOSE UP', phase: 'reveal', at: .5, until: 'read' }, { id: 'ey', text: 'THE EYES', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + magnifier(b, t, c, flyNow(t), 'cu') + magTag(b, 'cu', t) + magLab(b, 'ey', t);
      return view(b, t, c, over, capBub(), undefined, { sun: sunAside(b, t) });
    },
  },
  moves: {
    acc: 'power',
    text: 'But the Sun moves across the sky all day. Keep the same angle from morning to evening, and you would fly in a big curve.',
    short: 'But the Sun moves all day. Keep one angle from morning to evening, and you’d fly in a big curve.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'fx', text: 'SAME ANGLE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + labFix(b, 'fx', t, c, ghostAt(poseOf(t).ghost ?? 0, routeAt(.28)), [100, 300], [80, 800], 'start', 'start');
      return view(b, t, c, over, landCap(c));
    },
  },
  clock: {
    acc: 'signal',
    text: 'So a monarch also keeps track of the time, and shifts the angle as the Sun moves. Its heading stays south-west all day.',
    short: 'So it also keeps track of the time, shifting the angle as the Sun moves. Its heading stays south-west.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'hs', text: 'TIME OF DAY', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const p = P(c, flyNow(t)), dial = [p[0] + A(-80, -70) - A(15, 16), p[1] - A(10, 20)];
      const over = tags(b, t, c) + (has(b, 'hs') ? K.label(b, 'hs', t, dial, A([100, 470], [70, 1050]), 'start' as any) : '');
      return view(b, t, c, over, landCap(c), undefined, { ray: 1, angle: 1, clock: into(b, t) * outof(b, t) });
    },
  },
  antenna: {
    acc: 'signal',
    text: 'The clocks that do this sit in its antennae: light-sensitive body clocks that keep time with the day.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, NORTH, { id: 'cu', text: 'THE HEAD, CLOSE UP', phase: 'reveal', at: .5, until: 'read' }, { id: 'ac', text: 'ANTENNA CLOCKS', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + magnifier(b, t, c, flyNow(t), 'cu') + magTag(b, 'cu', t) + magLab(b, 'ac', t);
      return view(b, t, c, over, capBub(), undefined, { sun: sunAside(b, t) });
    },
  },
  test: {
    acc: 'power',
    text: 'In flight tests, monarchs with their antennae painted black flew north-west. Painted clear, they flew like untouched ones.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'cp', text: 'CLEAR PAINT', at: 1.2 }, { id: 'bp', text: 'PAINTED BLACK', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t), k = poseOf(t).test ?? 0;
      const over = tags(b, t, c) + labFix(b, 'cp', t, c, testAt(CLEAR_B, k), [800, 780], [700, 1250], 'start', 'start') + labFix(b, 'bp', t, c, testAt(BLACK_B, k), [100, 350], [80, 800], 'start', 'start');
      return view(b, t, c, over, landCap(c));
    },
  },
  tags: {
    acc: 'signal',
    text: 'This year scientists glued tiny solar-powered radio tags, about as light as a drop of water, to nearly 1,750 monarchs. Receivers pick up their signals.',
    short: 'This year scientists glued solar-powered radio tags, about as light as a drop of water, to nearly 1,750 monarchs.',
    shot: C.wide,
    items: [NTS, NORTH, { id: 'tg', text: 'RADIO TAG', at: 1.2 }, { id: 'tw', text: 'RECEIVERS', at: 2.6 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + labFix(b, 'tg', t, c, flyNow(t), [100, 300], [80, 900], 'start', 'start') + lab(b, 'tw', t, c, add(routeAt(.7), [1.6, -1.6, -FLY + 2.2]), [70, -30], [45, 95], 'start', 'start');
      return view(b, t, c, over, landCap(c), undefined, { towers: into(b, t), tag: 1 });
    },
  },
  arrive: {
    acc: 'ground',
    text: 'They end up in fir forests high in the mountains of central Mexico, gathering in huge clusters on the trees for the winter.',
    short: 'They end up in fir forests high in the mountains of central Mexico, in huge clusters on the trees for winter.',
    shot: C.mtn,
    items: [NTS, { id: 'fr', text: 'FIR FOREST', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = tags(b, t, c) + lab(b, 'fr', t, c, add(MTN, [-.6, .4, MH * .55]), [-70, -90], [-60, -110], 'end', 'end');
      return view(b, t, c, over, mtnCap(c), 'roost', { sun: 0 });
    },
  },
  'r-sun': {
    acc: 'power',
    text: 'A monarch steers by holding the Sun at an angle to its flight.',
    shot: C.wide, push: 0, items: [NTS, NORTH],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t, c), landCap(c), undefined, { ray: 1, angle: 1 }); },
  },
  'r-clock': {
    acc: 'signal',
    text: 'Clocks in its antennae shift that angle as the Sun moves, so it holds one heading all day.',
    shot: C.wide, push: 0, items: [NTS, NORTH],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t, c), landCap(c), undefined, { ray: 1, angle: 1, clock: 1 }); },
  },
  'r-arrive': {
    acc: 'ground',
    text: 'Day after day, that compass, with landforms that funnel it south, helps carry it to the fir forests of central Mexico.',
    shot: C.mtn, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, tags(b, t, c), mtnCap(c), 'roost', { sun: 0 }); },
  },
  hold: {
    acc: 'power', text: '', shot: C.wide, items: [NTS, NORTH],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: { lit: 'roost', litK: 1 }, over: tags(b, t, c) }; },
  },
};

const world: K.World = { slug: 'monarch-compass', title: 'How a monarch butterfly finds *Mexico*', beats, draw, setup };
export default world;
