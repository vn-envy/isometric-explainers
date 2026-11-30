/* How lasers chill atoms to near absolute zero: ONE world, opened in place, and its beat library (SCHEMATIC, NOT TO
 * SCALE). Level L1: a glass VACUUM CELL on its stand, a cloud of rubidium ATOMS (dots) inside, and SIX LASER BEAMS
 * that cross in the middle (up, down and four sides). The atoms buzz about fast when warm; the beams slow them into a
 * small cold ball; then the beams go off and a trap of focused light holds them. Two magnifiers open the physics: an
 * atom flying into a beam, photons kicking it back (then atoms slowed from every side), and the light trap drawn as a
 * BOWL whose rim is lowered so the fastest atoms escape, until the rest act as one (a Bose-Einstein condensate). Then
 * the comparison: on the ground the cloud sags and, released, falls to the floor of the cell; in orbit it floats and
 * spreads slowly while a stopwatch runs. Every motion is a pure function of the cut's timeline; every number on
 * screen is an item's or a caption's text (script.md sources each). */
import * as K from '../../kit/src';
import type { V3, Cam, Clock, View, BeatDef, Timeline } from '../../kit/src';
const { scr, A, clamp, inOut, lerp, f1, col, live, page } = K;
const pathEl = K.path;
const has = (b: Clock, id: string) => !!b.items[id];

/* ================= the world (units: schematic) ================= */
const CS = 1.25, CZ = 2.35;                  // the cell: half-size, centre height
const CC: V3 = [0, 0, CZ];
const BL = 3.3, BR = .2;                     // the beams: half-length, radius
const N = 46;                                // atoms drawn
type WS = { lit?: string; litK?: number; beam?: number; g?: number; watch?: number; ruler?: number };
const ATOMS = (() => { const r = K.rng(21), out: { f: number[]; p: number[]; keep: number; e: number }[] = []; for (let i = 0; i < N; i++) out.push({ f: [.7 + .6 * r(), .7 + .6 * r(), .7 + .6 * r()], p: [r() * 6.28, r() * 6.28, r() * 6.28], keep: r(), e: r() }); return out; })();

/* ================= the state, per beat (a beat starts from where the one before ended) ================= */
// T: how warm (1 hot, 0 coldest); beam: the six beams on; bec: merged into one; left: the fraction of atoms kept
type St = { T: number; beam: number; bec: number; left: number };
const S0: St = { T: 1, beam: 0, bec: 0, left: 1 };
const ST: Record<string, Partial<St>> = {
  hook: {}, gas: {}, beams: { beam: 1 }, kick: { beam: 1, T: .55 }, molasses: { beam: 1, T: .22 },
  trap: { beam: 0, T: .2 }, evap: { T: .07, left: .35 }, bec: { T: .03, left: .3, bec: 1 },
  sag: { T: .03, left: .3, bec: 1 }, float: { T: .03, left: .3, bec: 1 }, read: { T: .03, left: .3, bec: 1 },
  'r-light': { beam: 1, T: .22, bec: 0, left: 1 }, 'r-evap': { beam: 0, T: .03, left: .3, bec: 1 }, 'r-space': { beam: 0, T: .03, left: .3, bec: 1 },
};
const full = (id: string): St => { let s = { ...S0 }; for (const k of Object.keys(ST)) { s = { ...s, ...ST[k] }; if (k === id) return s; } return s; };
let TL: Timeline | null = null;
const beatOf = (t: number): Clock | null => { if (!TL) return null; try { return TL.clockAt(t); } catch { return null; } };
/** the beat's own change runs over its middle (the cooling happens while we watch); a reset blends over the move */
function stOf(t: number): St {
  const b = beatOf(t);
  if (!b) return S0;
  const id = b.id === 'hold' ? (b.prev ? b.prev.id : 'hook') : b.id, to = full(id), from = b.prev && b.id !== 'hold' ? full(b.prev.id) : to;
  const slow = ['kick', 'molasses', 'evap', 'bec', 'r-light', 'r-evap'].includes(id), ts0 = id === 'r-light' ? b.a + .3 : b.settleEnd;
  const k = slow ? inOut(clamp((t - ts0) / Math.max(1, (b.readEnd - ts0) * .8))) : inOut(clamp((t - b.a) / Math.max(.6, b.settleEnd - b.a)));
  return { T: lerp(from.T, to.T, k), beam: lerp(from.beam, to.beam, k), bec: lerp(from.bec, to.bec, k), left: lerp(from.left, to.left, k) };
}
let PH = (t: number) => t * 5;
function setup(T: Timeline) {
  TL = T;
  // the atoms' jitter runs at a speed set by how warm they are (an integral, so it never jumps)
  PH = K.integrator(t => .5 + 7.5 * Math.sqrt(stOf(t).T), T.DURATION + 2);
}

/* ================= drawing ================= */
const cyl = (c: Cam, a: V3, b: V3, r: number, role: string, state = 'normal', op?: number) => K.em(K.cylAxis(a, b, r), c, role, state, op === undefined ? {} : { op });
/** a screen arrow: shaft and head; registers its head with keepClear and its colour with mark */
function arrow(p0: number[], p1: number[], colr: string, w: number, op: number, kind: string, on?: string, keep = true) {
  if (op <= .01) return '';
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hl = Math.min(L * .5, 6 + w * 3), hw = hl * .62;
  const b = [p1[0] - ux * hl, p1[1] - uy * hl], head = [p1, [b[0] - uy * hw, b[1] + ux * hw], [b[0] + uy * hw, b[1] - ux * hw]];
  if (op > .99) K.mark(kind, colr, op, on);
  if (keep) K.keepClear(kind, head, op);
  return pathEl([p0, b], colr, w, { op, cap: 'butt' }) + pathEl(head, colr, 1, { close: true, fill: colr, op });
}
/** where atom i is at time t (world), with the cloud's spread, a fall (ground) and an escape (evaporation) */
function atomAt(i: number, t: number, spread: number, fall: number): V3 {
  const a = ATOMS[i], ph = PH(t);
  return [CC[0] + spread * Math.sin(a.f[0] * ph + a.p[0]), CC[1] + spread * Math.sin(a.f[1] * ph + a.p[1]), CC[2] + spread * Math.sin(a.f[2] * ph + a.p[2]) - fall];
}
const sprOf = (T: number) => lerp(.16, CS * .82, Math.pow(T, .6));
/** the released cloud: d seconds after release; on the ground it falls to the floor, in orbit it floats and spreads */
const FLOOR = CZ - CS + .08;
function draw(v: View, t: number) {
  const c = v.cam, ws: WS = v.ws || {}, PG = page();
  K.setLOD(c.k);
  const s0 = stOf(t), beam = ws.beam ?? s0.beam, lk = (id: string) => (ws.lit === id ? ws.litK ?? 1 : 0);
  let s = '';
  // the stand and the cell's back half
  s += K.em(K.box(-1.4, -1.4, 0, 2.8, 2.8, .16, { top: 'face' }), c, 'structure') + K.em(K.box(-.32, -.32, .16, .64, .64, CZ - CS - .16, { top: 'face' }), c, 'structure');
  s += K.em(K.box(-CS, -CS, CZ - CS, 2 * CS, 2 * CS, 2 * CS, { top: 'face' }), c, 'water', 'lit', { op: .2 + .12 * lk('cell') });
  // the six beams: three pairs crossing in the middle (each pair drawn as one bar, with an arrow at each end)
  if (beam > .01) {
    const ends: [V3, V3][] = [[[-BL, 0, CZ], [BL, 0, CZ]], [[0, -BL, CZ], [0, BL, CZ]], [[0, 0, CZ - CS * 1.02], [0, 0, CZ + BL * .82]]];
    const bo = beam * (.5 + .35 * lk('beams'));
    ends.forEach(([a, b]) => { s += cyl(c, a, b, BR, 'power', 'lit', bo); });
    const ac = K.markOn('power', PG.bg, 3);
    ends.forEach(([a, b]) => {
      const pa = scr(c, a), pb = scr(c, b), m = scr(c, CC);
      const ia = [pa[0] + (m[0] - pa[0]) * .2, pa[1] + (m[1] - pa[1]) * .2], ib = [pb[0] + (m[0] - pb[0]) * .2, pb[1] + (m[1] - pb[1]) * .2];
      s += arrow(pa, ia, ac, 3, beam, 'beam-in', undefined, false) + arrow(pb, ib, ac, 3, beam, 'beam-in', undefined, false);
    });
  }
  // the atoms (or the condensate), possibly released
  const b = beatOf(t), g = ws.g ?? 0, rel = relOf(b, t);
  const spread = sprOf(s0.T) * (1 + (rel.d > 0 && g < .5 ? .4 * rel.d : 0));
  const fall = rel.d > 0 && g > .5 ? Math.min(CZ - FLOOR - .05, 2.4 * rel.d * rel.d) : 0;
  const ac = live('signal');
  K.mark('atoms', ac, 1);
  let dots = '';
  for (let i = 0; i < N; i++) {
    const a = ATOMS[i];
    // evaporation: atoms beyond the kept fraction fly off outward and fade
    const orbitR = rel.d > 0 && g < .5, gone = orbitR ? 0 : a.keep > s0.left ? clamp((a.keep - s0.left) / .05) : 0;
    if (gone > .6) continue;
    if (gone >= 1) continue;
    const orbitRel = rel.d > 0 && g < .5, becV = orbitRel ? s0.bec * Math.max(0, 1 - rel.d / 1.5) : s0.bec;
    const sp2 = spread * (1 - .85 * becV);
    let q = atomAt(i, t, sp2, fall), q0 = atomAt(i, t - .05, sp2, fall);
    if (gone > 0) { const d = [q[0] - CC[0], q[1] - CC[1], q[2] - CC[2]], L = Math.hypot(...d) || 1; const m = Math.min(L + 1.6 * gone, CS * .9) / L; q = [CC[0] + d[0] * m, CC[1] + d[1] * m, CC[2] + d[2] * m]; q0 = q; }
    const p = scr(c, q), p0 = scr(c, q0), op = (1 - gone) * (1 - .8 * becV) * rel.cf;
    if (op > .02) dots += (s0.T > .3 ? pathEl([p0, p], ac, 7, { op: op * .6 * Math.min(1, (s0.T - .3) / .3) }) : '') + K.circle(p, orbitRel ? 6.5 : 5, ac, { op });
  }
  // the condensate: one glowing blob where the atoms merged
  const becShow = rel.d > 0 && g < .5 ? s0.bec * Math.max(0, 1 - rel.d / 1.5) : s0.bec;
  if (becShow > .01) {
    const ctr = scr(c, [CC[0], CC[1], CC[2] - fall]), rr = (18 + 30 * (spread / .16 - 1) * .25) * (c.k / 120), gid = K.uid('bec');
    s += `<defs><radialGradient id="${gid}" cx="${f1(ctr[0])}" cy="${f1(ctr[1])}" r="${f1(rr * 1.7)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${ac}" stop-opacity=".95"/><stop offset=".55" stop-color="${ac}" stop-opacity=".55"/><stop offset="1" stop-color="${ac}" stop-opacity="0"/></radialGradient></defs>`;
    s += `<circle cx="${f1(ctr[0])}" cy="${f1(ctr[1])}" r="${f1(rr * 1.7)}" fill="url(#${gid})"${K.opAttr(becShow * rel.cf)}/>`;
  }
  s += dots;
  if (rel.d > 0) K.moving('cloud', c, [[CC[0] - .6, CC[1] - .6, CC[2] - fall - .4], [CC[0] + .6, CC[1] + .6, CC[2] - fall + .4]]);
  // the cell's front edges over everything inside
  s += K.em(K.glass(K.box(-CS, -CS, CZ - CS, 2 * CS, 2 * CS, 2 * CS, { top: 'face' })), c, 'water', lk('cell') > .5 ? 'lit' : 'normal');
  // gravity (ground) and the stopwatch (orbit)
  if (g > .01) { const p0 = scr(c, [CS + .55, -CS - .2, CZ + .7]), p1 = scr(c, [CS + .55, -CS - .2, CZ - .7]); s += arrow(p0, p1, K.markOn('ground', PG.bg, 3), 4, g, 'gravity'); }
  if ((ws.watch ?? 0) > .01) s += stopwatch(c, t, b, ws.watch!);
  if ((ws.ruler ?? 0) > .01) {
    const ctr = scr(c, [CC[0], CC[1], CC[2] - fall]), half = Math.max(28, spread * c.k * 1.25 + 14), y = ctr[1] + half + 22, rc = K.markOn('structure', PG.bg, 3), o = ws.ruler!;
    K.mark('ruler', rc, o);
    s += pathEl([[ctr[0] - half, y], [ctr[0] + half, y]], rc, 2.4, { op: o }) + pathEl([[ctr[0] - half, y - 9], [ctr[0] - half, y + 9]], rc, 2.4, { op: o }) + pathEl([[ctr[0] + half, y - 9], [ctr[0] + half, y + 9]], rc, 2.4, { op: o });
  }
  return s;
}
/** a release: the trap goes off and the cloud is let go, again every few seconds (so the beat keeps moving) */
function relOf(b: Clock | null, t: number): { d: number; cf: number } {
  if (!b) return { d: 0, cf: 1 };
  const id = b.id === 'hold' ? (b.prev ? b.prev.id : '') : b.id;
  if (!['sag', 'float', 'read', 'r-space'].includes(id)) return { d: 0, cf: 1 };
  const per = id === 'sag' ? 3.2 : 7.5, t0 = (b.id === 'hold' ? b.prev!.settleEnd : b.settleEnd) + .6;
  if (t < t0) return { d: 0, cf: 1 };
  const d = (t - t0) % per;
  return d < per - .6 ? { d, cf: clamp((per - .6 - d) / .35) } : { d: 0, cf: clamp((d - (per - .6)) / .4) };
}
function stopwatch(c: Cam, t: number, b: Clock | null, op: number) {
  const PG = page(), p = scr(c, [CS + .9, -CS - .3, CZ + .9]), R = 48 * c.k / 120, rel = relOf(b, t), sc = K.markOn('signal', PG.bg, 3);
  const a = -Math.PI / 2 + rel.d / 7.5 * Math.PI * 2;
  K.mark('stopwatch', sc, op);
  const fr = rel.d / 7.5, a1 = -Math.PI / 2 + fr * Math.PI * 2, big = fr > .5 ? 1 : 0, pie = fr > .005 ? `<path d="M${f1(p[0])} ${f1(p[1])}L${f1(p[0])} ${f1(p[1] - R * .9)}A${f1(R * .9)} ${f1(R * .9)} 0 ${big} 1 ${f1(p[0] + Math.cos(a1) * R * .9)} ${f1(p[1] + Math.sin(a1) * R * .9)}Z" fill="${sc}" opacity=".55"/>` : '';
  return `<g${K.opAttr(op)}><circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${f1(R)}" fill="${PG.surface}" stroke="${col('structure', 'stroke')}" stroke-width="2.4"/>` + pie +
    `<rect x="${f1(p[0] - 5)}" y="${f1(p[1] - R - 9)}" width="10" height="7" fill="${col('structure', 'stroke')}"/>` +
    pathEl([p, [p[0] + Math.cos(a) * R * .8, p[1] + Math.sin(a) * R * .8]], sc, 3) + `</g>`;
}

/* ================= the magnifiers (screen space) ================= */
/** one atom flying to the right into a beam from the right: photons (little waves) meet it, each one kicks it back */
function kickIn(C0: number[], Rb: number, t: number, both: boolean) {
  const PG = page(), sc = Rb / 200, cx = C0[0], cy = C0[1], lc = K.markOn('power', PG.surface, 3), ac = K.markOn('signal', PG.surface, 3);
  let s = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Rb + 2)}" fill="${PG.surface}"/>`;
  // the beam(s): a pale band, photons as short waves running along it
  s += `<rect x="${f1(cx - Rb * 1.1)}" y="${f1(cy - 34 * sc)}" width="${f1(Rb * 2.2)}" height="${f1(68 * sc)}" fill="${lc}" opacity=".16"/>`;
  K.mark('photons', lc, 1, PG.surface);
  const wave = (x: number, y: number, dir: number, op: number) => { const pts: number[][] = []; for (let k = 0; k <= 12; k++) { const u = k / 12; pts.push([x + dir * u * 38 * sc, y + Math.sin(u * Math.PI * 4) * 9 * sc]); } return pathEl(pts, lc, 3.4, { op }); };
  const atoms = both ? [-.45, .05, .5].map((y, j) => ({ y: cy + y * Rb * .5 * 1.2, x0: cx + (j - 1) * 40 * sc })) : [{ y: cy, x0: cx }];
  atoms.forEach((A0, j) => {
    // the atom: drifting slowly (slowed), a velocity arrow showing how fast
    const per = both ? 4 : 6, k = ((t + j * 1.3) % per) / per, v = both ? .25 + .2 * Math.sin(t * 1.7 + j) : 1 - .8 * k;
    const x = both ? A0.x0 + Math.sin(t * .9 + j * 2) * 30 * sc : cx - Rb * .45 + Rb * .55 * (k * (2 - k)) * .9, y = A0.y;
    s += K.circle([x, y], 15 * sc, ac, { op: both ? 1 : clamp(k / .08) * clamp((1 - k) / .08) });
    const dir = both ? (Math.cos(t * .9 + j * 2) >= 0 ? 1 : -1) : 1;
    s += arrow([x + dir * 20 * sc, y - 26 * sc], [x + dir * (20 + 70 * v) * sc, y - 26 * sc], PG.muted, 2.4, 1, 'velocity', PG.surface);
    // photons coming at it from the right (and the left, in molasses); the ones that reach it are absorbed
    const sides = both ? [1, -1] : [1];
    sides.forEach(sd => {
      for (let n = 0; n < 4; n++) {
        const ph = ((t * 1.6 + n / 4 + j * .37) % 1), xs = sd > 0 ? cx + Rb * 1.05 - ph * (Rb * 1.05 + Math.abs(cx + Rb * 1.05 - x)) : cx - Rb * 1.05 + ph * (Rb * 1.05 + Math.abs(x - (cx - Rb * 1.05)));
        const reach = sd > 0 ? xs <= x + 18 * sc : xs >= x - 18 * sc;
        if (!reach) s += wave(xs, y, sd > 0 ? 1 : -1, .9);
      }
      // the light it gives back, in a random direction each time (so those kicks cancel out)
      const k2 = ((t * 1.6 + j * .37) % 1), ang = (Math.floor(t * 1.6 + j * .37) * 2.399) % (Math.PI * 2), rr = (20 + 70 * k2) * sc;
      s += K.circle([x + Math.cos(ang) * rr, y + Math.sin(ang) * rr], 4 * sc, lc, { op: (1 - k2) * .9 });
    });
  });
  return s;
}
/** the light trap drawn as a bowl: atoms roll in it, higher the more energy; the rim drops (depth D) so the fastest
 *  leave; tilt: gravity leans the bowl (ground); bec: the rest merge at the bottom */
function bowlIn(C0: number[], Rb: number, t: number, D: number, Tb: number, bec: number, tilt: number) {
  const PG = page(), sc = Rb / 200, cx = C0[0], cy = C0[1], H = 150 * sc, xr = 120 * sc, yb = cy + 70 * sc, bc = col('structure', 'stroke'), ac = K.markOn('signal', PG.surface, 3);
  let s = `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(Rb + 2)}" fill="${PG.surface}"/>`;
  const yAt = (x: number) => { const u = Math.min(1, Math.abs(x) / xr); return yb - D * H * u * u + tilt * x * .55; };
  const pts: number[][] = []; for (let k = -40; k <= 40; k++) { const x = k / 40 * xr; pts.push([cx + x, yAt(x)]); }
  pts.unshift([cx - xr - 60 * sc, yAt(-xr)]); pts.push([cx + xr + 60 * sc, yAt(xr)]);
  s += pathEl(pts, bc, 3.4) + pathEl(pts.concat([[cx + xr + 60 * sc, yb + 40 * sc], [cx - xr - 60 * sc, yb + 40 * sc]]), 'none', 0, { close: true, fill: col('power', 'face', 'lit'), fop: .18 + .16 * bec * (.5 + .5 * Math.sin(t * 2.2)) });
  K.mark('atoms-bowl', ac, 1, PG.surface);
  const rg = K.rng(9);
  for (let i = 0; i < 20; i++) {
    let eIn = (.12 + .88 * rg()) * .8; const w = 1.5 + 1.2 * rg(), p = rg() * 6.28;
    if (eIn > .3 && eIn < .46) eIn = eIn < .38 ? .3 : .46;
    const e0 = eIn / .8, e = e0 * Tb;
    if (eIn > D) {
      // over the rim: as the rim drops below its energy, it climbs out and flies off, fading
      const k = clamp((eIn - D) / .06), side = i % 2 ? 1 : -1;
      if (k >= 1) continue;
      const x = side * (xr * (.82 + .18 * Math.min(1, k * 3)) + Math.max(0, k * 3 - 1) * 150 * sc), y = yAt(side * xr) - 10 * sc - k * 110 * sc;
      s += K.circle([cx + x, y], 9 * sc, ac, { op: 1 - k * k * k });
      continue;
    }
    const xt = xr * Math.sqrt(e / Math.max(.05, D)), x = xt * Math.sin(w * t + p) * (1 - bec) + (tilt * -40 * sc) * bec * 0;
    const xx = x - tilt * 30 * sc * (1 - Math.abs(x) / (xr + 1)), y = yAt(xx) - 8 * sc;
    s += K.circle([cx + xx, y - 2 * sc], 9 * sc, ac, { op: 1 - .9 * bec });
  }
  if (bec > .01) { const gid = K.uid('bb'), sx = 50 * sc * Math.sin(t * 1.13), sy = yAt(sx) - 16 * sc, pu = .75 + .25 * Math.sin(t * 2.71); s += `<defs><radialGradient id="${gid}"><stop offset="0" stop-color="${ac}" stop-opacity=".95"/><stop offset="1" stop-color="${ac}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${f1(cx + sx)}" cy="${f1(sy)}" rx="${f1(58 * sc * (.85 + .3 * pu))}" ry="${f1(28 * sc * (.85 + .3 * pu))}" fill="url(#${gid})"${K.opAttr(bec)}/><ellipse cx="${f1(cx + sx)}" cy="${f1(sy)}" rx="${f1(36 * sc)}" ry="${f1(15 * sc)}" fill="${ac}"${K.opAttr(.9 * bec)}/>`; }
  return s;
}
const BUB = () => A({ c: [1330, 400], r: 215 }, { c: [430, 940], r: 185 });
const magTag = (b: Clock, id: string, t: number) => { if (!has(b, id)) return ''; const B = BUB(); const p = A([B.c[0] + B.r * .45, B.c[1] - B.r - 26], [B.c[0], B.c[1] - B.r * .66]); return K.tagItem(b, id, t, p[0], p[1], A('start', 'middle') as any); };
/** a tag just outside the magnifier on its right; ky the height (fraction of its radius) */
const sideTag = (b: Clock, id: string, t: number, ky: number) => {
  if (!has(b, id)) return '';
  const B = BUB(), y = B.c[1] + ky * B.r, p = A([B.c[0] + B.r + 16, y], [B.c[0] + B.r + 14, B.c[1] - B.r * .6]);
  return K.tagItem(b, id, t, p[0], p[1], 'start');
};
/** a tag inside the magnifier at (kx, ky) of its radius */
const inTag = (b: Clock, id: string, t: number, kx: number, ky: number) => { if (!has(b, id)) return ''; const B = BUB(); return K.tagItem(b, id, t, B.c[0] + kx * B.r, B.c[1] + ky * B.r, 'middle'); };
function magnifier(b: Clock, t: number, c: Cam, id: string, inner: (C0: number[], R: number) => string) {
  const B = BUB(), leave = b.unreveal(t, .8), t0 = b.revealStart, src = scr(c, CC);
  const bb: K.Bubble = { src, r1: A(34, 28), c: B.c, r2: B.r, acc: K.accent(b.acc), chipId: id, cone: 'apart', inner: () => inner(B.c, B.r) };
  const inBeat = t >= b.a && t <= b.b;
  return (inBeat ? K.bubbleCone(bb, t - t0, leave) : '') + K.bubble(bb, t - t0, leave);
}

/* ================= cameras (16:9 | 9:16) ================= */
const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
const C = {
  /** the cell, the caption on the right (16:9) or above (9:16) */
  wide: () => A(cam(120, [0, 0, 1.9], 640, 600), cam(92, [0, 0, 1.9], 560, 1080)),
  /** the cell lower left, a magnifier upper right (16:9); the cell low on the phone, the magnifier above it */
  bub: () => A(cam(95, [0, 0, 1.9], 560, 700), cam(66, [0, 0, 1.9], 700, 1360)),
};
const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): K.CapPlaceLike => ({ anchor, side, ...o });
const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): K.CapPlaceLike => ({ anchor, band, shift });
const P = (c: Cam, q: V3) => scr(c, q) as [number, number];
/** captions anchor on the stand (it never moves): its right corner (16:9), the cell's top back corner (9:16) */
const standCap = (c: Cam) => A(capH(P(c, [1.1, -1.1, .55]), 'right', { x: 1180 }), capV(P(c, [-CS, -CS, CZ + CS]), 'top'));
const capBub = (): K.CapPlaceLike => { const B = BUB(); return A(capH([B.c[0], B.c[1] + B.r], 'down', { y: B.c[1] + B.r + 60 }), capV([B.c[0], B.c[1] - B.r], 'top')); };
const lab = (b: Clock, id: string, t: number, c: Cam, q: V3, h: number[], v: number[], ah: 'start' | 'end' = 'start', av: 'start' | 'end' = 'start') => {
  if (!has(b, id)) return '';
  const p = P(c, q);
  return K.label(b, id, t, p, A([p[0] + h[0], p[1] + h[1]], [p[0] + v[0], p[1] + v[1]]), A(ah, av) as any);
};
/* the tag: ONE, carried from the first beat to the end */
const NTS = { id: 'nts', text: 'SCHEMATIC · NOT TO SCALE', phase: 'reveal' as const, at: .3, until: 'keep' as const };
const ntsTag = (b: Clock, t: number) => { if (!has(b, 'nts')) return ''; const p = A([K.FR.safe.x0 + 4, 165], [K.FR.safe.x0 + 4, 1468]); return K.tagItem(b, 'nts', t, p[0], p[1], 'start'); };

/* ================= per beat ================= */
const litK = (b: Clock, t: number) => clamp((t - b.textAt + .35) / .35) * (1 - clamp((t - b.readEnd) / .35));
function view(b: Clock, t: number, c: Cam, over: string, cap: K.CapPlaceLike, lit?: string, extra: Partial<WS> = {}): View {
  return { level: 'L1', cam: c, ws: { ...(lit ? { lit, litK: litK(b, t) } : {}), ...extra }, over, cap };
}
const into = (b: Clock, t: number) => inOut(clamp((t - b.a) / Math.max(.6, b.settleEnd - b.a)));
const outof = (b: Clock, t: number) => 1 - clamp((t - b.b + 1) / 1);
/** the release (sag, float) declared as the beat's action while the cloud moves */
function relAction(b: Clock, t: number, c: Cam) { if (relOf(b, t).d > 0) K.action('release', c, [[CC[0] - .7, CC[1] - .7, FLOOR], [CC[0] + .7, CC[1] + .7, CC[2] + .5]]); }

/* ================= the beat library (captions are sourced in script.md) ================= */
const beats: Record<string, BeatDef> = {
  hook: {
    acc: 'signal',
    text: 'Atoms chilled aboard China’s space station have set a cold record: about 10 trillionths of a degree above absolute zero. Here’s how.',
    short: 'Atoms chilled aboard China’s space station have set a cold record: about 10 trillionths of a degree above absolute zero. Here’s how.',
    shot: C.wide,
    items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), standCap(c)); },
  },
  gas: {
    acc: 'signal',
    text: 'It starts with a cloud of rubidium atoms in a glass cell emptied of air. Warm, they zip about at roughly 300 metres a second.',
    shot: C.wide,
    items: [NTS, { id: 'vc', text: 'VACUUM CELL', at: 1.2 }, { id: 'ra', text: 'RUBIDIUM ATOMS', at: 2.4 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + lab(b, 'vc', t, c, [-CS, CS * .4, CZ + CS], [-60, -90], [-40, -80], 'end', 'end') + lab(b, 'ra', t, c, [CS * .3, -CS, CZ - CS * .3], [-260, 90], [60, 140], 'end', 'start');
      return view(b, t, c, over, standCap(c), 'cell');
    },
  },
  beams: {
    acc: 'power',
    text: 'Six laser beams cross in the cell in three opposing pairs, each tuned just below the colour the atoms absorb best.',
    short: 'Six laser beams cross in the cell, each tuned just below the colour the atoms absorb best.',
    shot: C.wide,
    items: [NTS, { id: 'lb', text: 'SIX LASER BEAMS', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + lab(b, 'lb', t, c, A<V3>([-BL * .85, 0, CZ], [0, BL * .6, CZ]), [-30, -110], [-260, 160], 'end', 'start');
      return view(b, t, c, over, standCap(c), 'beams');
    },
  },
  kick: {
    acc: 'power',
    text: 'An atom flying into a beam sees its light shifted toward that colour. It absorbs photons, and each one kicks it back a little.',
    short: 'An atom flying into a beam sees its light shifted toward that colour, absorbs photons and gets kicked back.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'ONE ATOM', phase: 'reveal', at: .5, until: 'read' }, { id: 'ph', text: 'LASER LIGHT', at: 1.2 }, { id: 'sl', text: 'SLOWED', at: 2.4 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => kickIn(C0, R, t, false)) + magTag(b, 'cu', t) + sideTag(b, 'ph', t, .02) + inTag(b, 'sl', t, -.42, .42);
      return view(b, t, c, over, capBub());
    },
  },
  molasses: {
    acc: 'power',
    text: 'With beams on every side, an atom is slowed whichever way it moves, as if wading through thick syrup.',
    short: 'Hit from every side, the atoms slow down whichever way they move, as if wading through syrup.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'BOTH SIDES', phase: 'reveal', at: .5, until: 'read' }, { id: 'om', text: 'OPTICAL MOLASSES', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => kickIn(C0, R, t, true)) + magTag(b, 'cu', t) + sideTag(b, 'om', t, .02);
      return view(b, t, c, over, capBub());
    },
  },
  trap: {
    acc: 'structure',
    text: 'The cold atoms are then held by focused laser light, in a trap that works like a bowl they can’t climb out of.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'THE TRAP AS A BOWL', phase: 'reveal', at: .5, until: 'read' }, { id: 'rm', text: 'RIM', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      const over = ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => bowlIn(C0, R, t, 1, .8, 0, 0)) + magTag(b, 'cu', t) + sideTag(b, 'rm', t, -.05);
      return view(b, t, c, over, capBub());
    },
  },
  evap: {
    acc: 'structure',
    text: 'Then the bowl is made shallower. The fastest atoms escape over its rim, like steam from hot tea, and the rest settle colder.',
    short: 'In a bowl of light made shallower, the fastest atoms escape over the rim, like steam from tea; the rest get colder.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'THE TRAP AS A BOWL', phase: 'reveal', at: .5, until: 'read' }, { id: 'fe', text: 'FASTEST ESCAPE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t), k = inOut(clamp((t - b.settleEnd) / Math.max(1, (b.readEnd - b.settleEnd) * .8)));
      const over = ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => bowlIn(C0, R, t, lerp(1, .38, k), lerp(.8, .32, k), 0, 0)) + magTag(b, 'cu', t) + sideTag(b, 'fe', t, -.05);
      return view(b, t, c, over, capBub());
    },
  },
  bec: {
    acc: 'signal',
    text: 'The roughly 20,000 atoms left all fall into the same quantum state and act as one: a Bose–Einstein condensate.',
    short: 'The roughly 20,000 atoms left all share one quantum state, acting as one: a Bose–Einstein condensate.',
    shot: C.bub, reveal: .8, push: 0,
    items: [NTS, { id: 'cu', text: 'THE TRAP AS A BOWL', phase: 'reveal', at: .5, until: 'read' }, { id: 'oe', text: 'ACTING AS ONE', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t), k = inOut(clamp((t - b.settleEnd) / Math.max(1, (b.readEnd - b.settleEnd) * .8)));
      const over = ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => bowlIn(C0, R, t, .38, .32, k, 0)) + magTag(b, 'cu', t) + sideTag(b, 'oe', t, .2);
      return view(b, t, c, over, capBub());
    },
  },
  sag: {
    acc: 'ground',
    text: 'On the ground, gravity makes the cloud sag in its trap, and once let go it falls to the floor of the cell in a fraction of a second.',
    short: 'On the ground, gravity makes the cloud sag, and once let go it drops to the cell floor in a fraction of a second.',
    shot: C.wide,
    items: [NTS, { id: 'gr', text: 'GRAVITY', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      if (has(b, 'gr') && t > b.at('gr') + 1.2) relAction(b, t, c);
      const over = ntsTag(b, t) + lab(b, 'gr', t, c, [CS + .55, -CS - .2, CZ], [60, 0], [60, -100], 'start', 'start');
      return view(b, t, c, over, standCap(c), undefined, { g: into(b, t) * outof(b, t) });
    },
  },
  float: {
    acc: 'signal',
    text: 'In orbit, the trap can be loosened further, and the released cloud floats and spreads slowly, tracked for 7 seconds.',
    short: 'In orbit, the trap can be loosened further, and the released cloud floats and spreads slowly, tracked for 7 seconds.',
    shot: C.wide,
    items: [NTS, { id: 'io', text: 'FLOATING', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      if (has(b, 'io') && t > b.at('io') + 1.2) relAction(b, t, c);
      const over = ntsTag(b, t) + lab(b, 'io', t, c, CC, [-280, -60], [-220, -80], 'end', 'end');
      return view(b, t, c, over, standCap(c), undefined, { watch: into(b, t) * outof(b, t) });
    },
  },
  read: {
    acc: 'signal',
    text: 'How slowly it spreads gives an effective temperature: about 9.7 trillionths of a degree, four times colder than the old record.',
    short: 'Its slow spread gives an effective temperature: about 9.7 trillionths of a degree, four times colder than the old record.',
    shot: C.wide,
    items: [NTS, { id: 'pk', text: '9.7 PICOKELVIN', at: 1.2 }],
    view: (b, t) => {
      const c = b.cam(t);
      if (has(b, 'pk') && t > b.at('pk') + 1.2) relAction(b, t, c);
      const over = ntsTag(b, t) + lab(b, 'pk', t, c, CC, [-190, 60], [-240, 120], 'end', 'end');
      return view(b, t, c, over, standCap(c), undefined, { ruler: into(b, t) * outof(b, t), watch: into(b, t) * outof(b, t) });
    },
  },
  'r-light': {
    acc: 'power',
    text: 'Laser light tuned just below the atoms’ colour slows atoms flying into it, from every side.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return view(b, t, c, ntsTag(b, t), standCap(c), 'beams'); },
  },
  'r-evap': {
    acc: 'structure',
    text: 'Lowering the trap lets the fastest atoms escape and leaves the rest colder, until they act as one.',
    shot: C.bub, reveal: .8, push: 0, items: [NTS],
    view: (b, t) => {
      const c = b.cam(t), k = clamp((t - b.settleEnd) / Math.max(1, (b.b - b.settleEnd) * .6)), D = lerp(1, .38, inOut(clamp(k / .7))), Tb = lerp(.8, .32, inOut(clamp(k / .7))), bec = inOut(clamp((k - .6) / .4));
      return view(b, t, c, ntsTag(b, t) + magnifier(b, t, c, 'cu', (C0, R) => bowlIn(C0, R, t, D, Tb, bec, 0)), capBub());
    },
  },
  'r-space': {
    acc: 'signal',
    text: 'In orbit, almost nothing makes the cloud sag or fall, so it can be cooled further and watched for longer.',
    shot: C.wide, push: 0, items: [NTS],
    view: (b, t) => { const c = b.cam(t); relAction(b, t, c); return view(b, t, c, ntsTag(b, t), standCap(c), undefined, { watch: into(b, t) * outof(b, t) }); },
  },
  hold: {
    acc: 'signal', text: '', shot: C.wide, items: [NTS],
    view: (b, t) => { const c = b.cam(t); return { level: 'L1', cam: c, ws: {}, over: ntsTag(b, t) }; },
  },
};

const world: K.World = { slug: 'cold-atoms', title: 'How lasers chill atoms to near *absolute zero*', beats, draw, setup };
export default world;
