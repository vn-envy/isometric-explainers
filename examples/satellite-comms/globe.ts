/* World W0 (level L0): Earth to scale, axis along +w, unit = 1 000 km. The geostationary ring lies in the equatorial
 * plane at 42 164 km from the centre (6.6 Earth radii). Body sizes of satellites are NOT TO SCALE.
 * Handedness: positions are computed in right-handed ECEF (x toward the reference meridian, y 90 deg east, z north)
 * and mapped to isogen as (u, v, w) = (x, -y, z). isogen's P() mirrors a right-handed triple, so this one reflection
 * makes Earth turn the right way on screen: eastward, the near side of the ring moving left to right. */
import * as K from '../../kit/src';
import type { V3, Cam, Shape } from '../../kit/src';
const { add, mul, unit, dot3, cross, proj, VIEW, box, plate3, rectP, line, scr, clamp, SW, col, live, page, contrast, markOn } = K;
const path = K.path, DASH = K.DASH;

export const RE = 6.371, RG = 42.164;
export const LON_SAT = -105, LAT_ATL = 33.8, LON_ATL = -84.4, LAT_LA = 34.05, LON_LA = -118.24;
/** reference angle: chosen so Atlanta faces the viewer at spin 0 (its iso direction ~ (1,1,1)) */
export const A0 = -45 - (LON_ATL - LON_SAT);
const rad = (d: number) => d * Math.PI / 180;
const iso = (x: number, y: number, z: number): V3 => [x, -y, z];
/** world point of (lat, lon) when Earth has turned by `spin` degrees (eastward) */
export function geo(lat: number, lon: number, spin: number, r = RE): V3 {
  const a = rad(A0 + (lon - LON_SAT) + spin), p = rad(lat);
  return iso(r * Math.cos(p) * Math.cos(a), r * Math.cos(p) * Math.sin(a), r * Math.sin(p));
}
export const eqPt = (aDeg: number, r: number): V3 => iso(r * Math.cos(rad(aDeg)), r * Math.sin(rad(aDeg)), 0);
export const satPos = (aDeg: number): V3 => eqPt(aDeg, RG);
export const SAT_A = (spin: number) => A0 + spin;
const VU = unit(VIEW);
export const facing = (q: V3) => dot3(unit(q), VU) > 0.02;
/** a curve on the sphere drawn only where it faces the viewer (split into runs) */
export function sphereCurve(cam: Cam, pts: V3[], colr: string, w: number, o: { op?: number; dash?: string; close?: boolean } = {}) {
  let out = '', run: number[][] = [];
  const all = pts.every(facing);
  if (all && o.close) return path(pts.map(q => scr(cam, q)), colr, w, { ...o, close: true });
  for (const q of pts) { if (facing(q)) run.push(scr(cam, q)); else { if (run.length > 1) out += path(run, colr, w, o); run = []; } }
  if (run.length > 1) out += path(run, colr, w, o);
  return out;
}
/** the planet's body colour (what the footprint and the receivers are drawn on) */
export const bodyCol = () => col('ground', 'body');
/** Earth as the library planet: a solid sphere in the ground role's body tone (light on a light page, like the slab),
 * a soft highlight (a radial gradient, never a flat ellipse), the equator and the satellite's meridian (105 W),
 * turning with Earth */
export function earth(cam: Cam, spin: number, o: { meridian?: number; equator?: number } = {}) {
  const c = scr(cam, [0, 0, 0]), r = 1.2247 * RE * cam.k, gD = bodyCol(), gS = col('ground', 'stroke'), gF = col('ground', 'face');
  const id = K.uid('glint'), hc = [c[0] - r * .38, c[1] - r * .42];
  let s = `<defs><radialGradient id="${id}" cx="${hc[0].toFixed(1)}" cy="${hc[1].toFixed(1)}" r="${(r * .62).toFixed(1)}" gradientUnits="userSpaceOnUse">` +
    `<stop offset="0" stop-color="${col('ground', 'glint')}" stop-opacity=".42"/><stop offset="1" stop-color="${col('ground', 'glint')}" stop-opacity="0"/></radialGradient></defs>`;
  s += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${r.toFixed(1)}" fill="${gD}"/>`;
  s += `<circle cx="${c[0].toFixed(1)}" cy="${c[1].toFixed(1)}" r="${r.toFixed(1)}" fill="url(#${id})" stroke="${gS}" stroke-width="${(1.7 * SW).toFixed(2)}"/>`;
  // reference lines: the face tone on a dark body, the stroke tone (faint) on a light one
  const ref = contrast(gF, gD) >= 1.6 ? gF : gS, rop = ref === gF ? .9 : .4;
  s += sphereCurve(cam, Array.from({ length: 145 }, (_, i) => geo(0, -180 + i * 2.5, spin)), ref, 1.4 * SW, { op: (o.equator ?? 1) * rop });
  if ((o.meridian ?? 1) > 0) s += sphereCurve(cam, Array.from({ length: 49 }, (_, i) => geo(-90 + i * 3.75, LON_SAT, spin)), ref, 2.2 * SW, { op: (o.meridian ?? 1) * (ref === gF ? 1 : .5) });
  return s;
}
/** ring in the equatorial plane, dashed; back half / front half (wrap rule) */
export function eqRing(cam: Cam, r: number, colr: string, op: number, half: 'back' | 'front' | 'all', w = 1.4) {
  const runs: number[][][] = [[]];
  for (let i = 0; i <= 180; i++) {
    const q = eqPt(i * 2, r), front = q[0] + q[1] > 0;
    if (half === 'all' || (half === 'front') === front) runs[runs.length - 1].push(scr(cam, q)); else if (runs[runs.length - 1].length) runs.push([]);
  }
  return runs.map(rn => path(rn, colr, w * SW, { dash: DASH, op })).join('');
}
/** geostationary satellite glyph (NOT TO SCALE): a box bus and two wings along the N-S axis (w) */
export function geoSat(cam: Cam, angleDeg: number, o: { lit?: boolean; size?: number; op?: number } = {}) {
  const c = satPos(angleDeg), b = (o.size ?? 1) * 12 / cam.k, sh: Shape[] = [];
  const sun = unit([1, 1, 0]), wd = unit(cross([0, 0, 1], sun));
  const wing = (sg: number) => {
    const ow: V3 = add(c, [0, 0, sg * b * 2.2]);
    sh.push(...plate3(rectP(b * 2.6, b * 3.0), ow, wd, [0, 0, 1], .02, 'ink'));
    sh.push(line([proj(add(ow, mul(wd, -b * 1.3))), proj(add(ow, mul(wd, b * 1.3)))], 'mid', 1.1), line([proj(add(ow, [0, 0, -b * 1.5])), proj(add(ow, [0, 0, b * 1.5]))], 'mid', 1.1));
  };
  wing(-1);
  sh.push(...box(c[0] - b * .6, c[1] - b * .6, c[2] - b * .6, b * 1.2, b * 1.2, b * 1.2, { top: 'face' }));
  wing(1);
  return K.em(sh, cam, 'structure', o.lit ? 'lit' : 'normal', { op: o.op ?? 1 });
}
/** pin on the equator directly below the satellite (moves with Earth) */
export function pin(cam: Cam, spin: number, op = 1) {
  const base = geo(0, LON_SAT, spin), tip = geo(0, LON_SAT, spin, RE * 1.1);
  if (!facing(base) || op <= 0) return '';
  const a = scr(cam, base), b = scr(cam, tip), ink = col('structure', 'ink'), face = col('structure', 'face');
  return `<g opacity="${op.toFixed(3)}"><path d="M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}" stroke="${ink}" stroke-width="${(1.7 * SW).toFixed(2)}" stroke-linecap="round"/><circle cx="${b[0].toFixed(1)}" cy="${b[1].toFixed(1)}" r="5.5" fill="${face}" stroke="${ink}" stroke-width="1.8"/></g>`;
}
/** great-circle "small circle" of radius `km` around (lat, lon) on the sphere */
export function capCircle(lat: number, lon: number, km: number, spin: number, n = 96): V3[] {
  const c = geo(lat, lon, spin, 1), al = km / (RE * 1000);
  const ref: V3 = Math.abs(c[2]) < .9 ? [0, 0, 1] : [1, 0, 0], e1 = unit(cross(c, ref)), e2 = unit(cross(c, e1));
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n * Math.PI * 2; return mul(add(mul(c, Math.cos(al)), add(mul(e1, Math.sin(al) * Math.cos(t)), mul(e2, Math.sin(al) * Math.sin(t)))), RE); });
}
export const gcKm = (a: number[], b: number[]) => { const r = Math.PI / 180, s = Math.sin(a[0] * r) * Math.sin(b[0] * r) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.cos((a[1] - b[1]) * r); return 6371 * Math.acos(clamp(s, -1, 1)); };
/* the footprint: three contours of received power on the sphere (900, 1 600, 2 300 km from its centre), each drawn on
 * in turn, solid, in the signal colour that keeps 3:1 on the planet's body in every palette, with a signal tint that
 * stacks so the centre (the strongest signal) is the most filled. Each ring registers its mark for QA. */
export const FOOT = { lat: 38, lon: -97, r: [900, 1600, 2300] };
export const CITIES: [string, number, number][] = [['Wichita', 37.69, -97.34], ['Atlanta', 33.75, -84.39], ['Denver', 39.74, -104.99], ['Chicago', 41.88, -87.63], ['Dallas', 32.78, -96.8], ['Seattle', 47.61, -122.33],
  ['Miami', 25.76, -80.19], ['New York', 40.71, -74.0], ['Los Angeles', 34.05, -118.24], ['Minneapolis', 44.98, -93.27], ['Phoenix', 33.45, -112.07], ['Boston', 42.36, -71.06]];
/** the footprint ring colour on the body: the signal stroke where it keeps 3:1, else the nearest signal tone that does */
export const ringCol = () => { const b = bodyCol(), st = col('signal', 'stroke'); return contrast(st, b) >= 3 ? st : markOn('signal', b); };
export function footprint(cam: Cam, spin: number, k: number, op: number) {
  let s = '';
  const b = bodyCol(), rc = ringCol(), tint = col('signal', 'detail');
  // fills first, outer to inner, so the tint stacks toward the centre
  [...FOOT.r].reverse().forEach((km, j) => {
    const i = FOOT.r.length - 1 - j, f = clamp((k * 3 - i - .7) / .3, 0, 1); if (f <= 0) return;
    const pts = capCircle(FOOT.lat, FOOT.lon, km, spin, 120);
    // 10 % a layer: about 27 % at the centre, 19 % in the middle band, 10 % at the edge
    if (pts.every(facing)) s += path(pts.map(q => scr(cam, q)), 'none', 0, { close: true, fill: tint, fop: .1 * op * f });
  });
  FOOT.r.forEach((km, i) => {
    const kk = clamp(k * 3 - i, 0, 1); if (kk <= 0) return;
    const pts = capCircle(FOOT.lat, FOOT.lon, km, spin, 120);
    s += sphereCurve(cam, pts.slice(0, Math.max(2, Math.round(pts.length * kk))), rc, (i === 0 ? 2.2 : 1.8) * SW, { op });
    K.mark('footprint-ring', rc, op, b);
  });
  return s;
}
/** a point on a footprint contour, the one furthest toward screen direction dir (for the edge-of-footprint dish) */
export function ringPoint(cam: Cam, spin: number, km: number, dir: [number, number]): V3 {
  const pts = capCircle(FOOT.lat, FOOT.lon, km, spin, 120).filter(facing);
  let best = pts[0], bd = -1e9;
  for (const q of pts) { const p = scr(cam, q), d = p[0] * dir[0] + p[1] * dir[1]; if (d > bd) { bd = d; best = q; } }
  return best;
}
export function receivers(cam: Cam, spin: number, lit: (km: number) => number) {
  let s = '';
  // the dots keep 3:1 on the body: their outline (unlit) and their fill (lit, receiving) in tones picked for it
  const body = bodyCol(), GO = K.contrast(col('structure', 'go'), body) >= 3 ? col('structure', 'go') : markOn('power', body), gF = col('ground', 'face'), gS = markOn('ground', body), surf = page().surface;
  K.mark('receiver', gS, 1, body); K.mark('receiver-lit', GO, 1, body);
  for (const [, la, lo] of CITIES) {
    const q = geo(la, lo, spin); if (!facing(q)) continue;
    const p = scr(cam, q), km = gcKm([la, lo], [FOOT.lat, FOOT.lon]), k = lit(km);
    s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="6.2" fill="${k > .5 ? GO : gF}" stroke="${k > .5 ? surf : gS}" stroke-width="2"/>`;
    if (k > 0 && k < 1) s += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(6 + 16 * k).toFixed(1)}" fill="none" stroke="${GO}" stroke-width="2.6" opacity="${(1 - k).toFixed(3)}"/>`;
  }
  return s;
}
const faceK = (q: V3) => { const u = unit(q); return clamp(((u[0] + u[1] + u[2]) / Math.sqrt(3) - .2) / .3, 0, 1); };
/** downlink on the globe: dashed envelope from the satellite to the outer footprint ring + wavefront arcs */
export function globeDown(cam: Cam, t: number, spin: number, liveK: number, rest: number) {
  const fk = faceK(geo(FOOT.lat, FOOT.lon, spin)); liveK *= fk; rest *= fk; if (fk <= 0) return '';
  const sp = scr(cam, satPos(SAT_A(spin))), ring = capCircle(FOOT.lat, FOOT.lon, FOOT.r[2], spin, 90).filter(facing).map(q => scr(cam, q));
  if (!ring.length) return '';
  const ang = (p: number[]) => Math.atan2(p[1] - sp[1], p[0] - sp[0]), c = scr(cam, geo(FOOT.lat, FOOT.lon, spin)), ac = ang(c);
  let lo = 0, hi = 0;
  for (const p of ring) { const d = ((ang(p) - ac + 3 * Math.PI) % (2 * Math.PI)) - Math.PI; lo = Math.min(lo, d); hi = Math.max(hi, d); }
  const dc = Math.hypot(c[0] - sp[0], c[1] - sp[1]), op = Math.max(liveK, rest);
  let s = '';
  for (const a of [ac + lo, ac + hi]) s += path([[sp[0] + 14 * Math.cos(a), sp[1] + 14 * Math.sin(a)], [sp[0] + dc * Math.cos(a), sp[1] + dc * Math.sin(a)]], col('signal', 'shade'), 1.4 * SW, { dash: DASH, op });
  const sp2 = 34, ph = (t * 90) % sp2;
  for (let r = 22 + ph; r < dc - 18; r += sp2) {
    const fade = K.seg(r, 22, 50) * (1 - K.seg(r, dc - 70, dc - 18));
    s += path(K.arcPts(sp[0], sp[1], r, ac + lo * .92, ac + hi * .92, 24), live('signal'), 2.2 * SW, { op: op * fade });
  }
  return s;
}
/** uplink at rest on the globe: a thin column of short arcs from a city to the satellite */
export function globeUp(cam: Cam, t: number, spin: number, op: number, lat = LAT_ATL, lon = LON_ATL) {
  op *= faceK(geo(lat, lon, spin)); if (op <= 0) return '';
  const a = scr(cam, geo(lat, lon, spin)), b = scr(cam, satPos(SAT_A(spin))), L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const d = [(b[0] - a[0]) / L2, (b[1] - a[1]) / L2], n = [-d[1], d[0]];
  let s = '';
  const sp2 = 28, ph = (t * 80) % sp2;
  for (let r = 14 + ph; r < L2 - 18; r += sp2) {
    const c = [a[0] + d[0] * r, a[1] + d[1] * r];
    s += path([[c[0] - n[0] * 7 - d[0] * 1.5, c[1] - n[1] * 7 - d[1] * 1.5], [c[0], c[1]], [c[0] + n[0] * 7 - d[0] * 1.5, c[1] + n[1] * 7 - d[1] * 1.5]], live('signal'), 2.2 * SW, { op });
  }
  return s;
}
export type GO_ = { meridian?: number; spin: number; satLit?: boolean; dim?: number; dimLabel?: string; dimOp?: number; geoOp?: number; foot?: number; footOp?: number; recv?: (km: number) => number; dnLive?: number; dnRest?: number; upRest?: number; pinOp?: number; others?: number; extra?: (c: Cam) => string };
/** the globe scene: ring back half, Earth, footprint, receivers, ring front half, beams, satellite, dimension */
export function globeScene(cam: Cam, t: number, o: GO_) {
  let s = '';
  const sa = SAT_A(o.spin), gop = o.geoOp ?? 1, sh = col('structure', 'shade');
  s += eqRing(cam, RG, sh, gop, 'back', 1.4);
  if ((o.others ?? 0) > 0) for (let i = 1; i <= 7; i++) { const a = sa + [-150, -105, -62, -28, 30, 75, 128][i - 1]; if (satPos(a)[0] + satPos(a)[1] < 0) s += geoSat(cam, a, { op: o.others, size: .8 }); }
  s += earth(cam, o.spin, { meridian: o.meridian ?? 1 });
  if ((o.foot ?? 0) * (o.footOp ?? 1) > 0) s += footprint(cam, o.spin, o.foot ?? 0, o.footOp ?? 1);
  if (o.recv) s += receivers(cam, o.spin, o.recv);
  s += pin(cam, o.spin, (o.pinOp ?? 1) * gop);
  s += eqRing(cam, RG, sh, gop, 'front', 1.4);
  if ((o.others ?? 0) > 0) for (let i = 1; i <= 7; i++) { const a = sa + [-150, -105, -62, -28, 30, 75, 128][i - 1]; if (satPos(a)[0] + satPos(a)[1] >= 0) s += geoSat(cam, a, { op: o.others, size: .8 }); }
  const sp = scr(cam, satPos(sa)), pp = scr(cam, geo(0, LON_SAT, o.spin, RE * 1.1));
  if (facing(geo(0, LON_SAT, o.spin)) && (o.pinOp ?? 1) > 0) s += path([sp, pp], page().muted, 1.3, { dash: '0.1 6', op: .8 * gop * (o.pinOp ?? 1) });
  if (o.upRest && o.upRest > 0) s += globeUp(cam, t, o.spin, o.upRest);
  if ((o.dnLive ?? 0) > 0 || (o.dnRest ?? 0) > 0) s += globeDown(cam, t, o.spin, o.dnLive ?? 0, o.dnRest ?? 0);
  s += geoSat(cam, sa, { lit: o.satLit, op: gop });
  if (o.extra) s += o.extra(cam);
  K.moving('satellite', cam, [add(satPos(sa), [-1.2, -1.2, -1.2]), add(satPos(sa), [1.2, 1.2, 1.2])]);
  return s;
}
/** dimension from the surface to the ring along a radius in the equatorial plane */
export function geoDim(cam: Cam, angleDeg: number, draw: number, label: string, labOp: number, id: string) {
  if (draw <= 0) return '';
  const d = eqPt(angleDeg, 1);
  return K.dimLine(mul(d, RE), mul(d, RG), [0, 0, 1], label, cam, draw, { ly: -16, id, labelOp: labOp });
}
