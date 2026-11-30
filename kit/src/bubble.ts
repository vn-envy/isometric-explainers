/* Scale jumps. Pictures live in circles, words live in rectangles. A magnifier bubble is an honest m x view of the same
 * world about a source circle on the hero, drawn in free sky, joined by its two external tangents (grammar 6.1).
 * A dive grows a bubble to cover the frame while the camera eases to the inner level; a surface is its reverse. */
import { clamp, inOut, seg, lerp } from './ease';
import { f1, path, uid, regLeader } from './svg';
import { FR } from './frame';
import { page, mixHex } from './palette';
import { chip } from './labels';
import { Cam, camLerp } from './cam';

export function tangents(c1: number[], ra: number, c2: number[], rb: number) {
  const dx = c2[0] - c1[0], dy = c2[1] - c1[1], d = Math.hypot(dx, dy), base = Math.atan2(dy, dx), a = Math.acos(clamp((ra - rb) / (d || 1), -1, 1));
  return [1, -1].map(sg => { const t = base + sg * a; return [[c1[0] + ra * Math.cos(t), c1[1] + ra * Math.sin(t)], [c2[0] + rb * Math.cos(t), c2[1] + rb * Math.sin(t)], t] as [number[], number[], number]; });
}
/** cone: 'apart' leaves the source circle and the tangents out of bubble(): the scene draws them with bubbleCone() in a
 *  layer UNDER its plates and labels, so a zoom line never strikes through a text (QA checks the lines either way) */
export type Bubble = { src: number[]; r1: number; c: number[]; r2: number; acc: string; chip?: string; chipA?: number; chipOp?: number; chipId?: string; inner: () => string; noTangents?: boolean; cone?: 'apart' };
const bubbleK = (tl: number, leaving: number) => ({
  s1: inOut(seg(tl, 0, .3)) * (1 - inOut(seg(leaving, .7, 1))), s2: inOut(seg(tl, .2, .5)) * (1 - inOut(seg(leaving, .5, .8))),
  s3: inOut(seg(tl, .35, .85)) * (1 - inOut(seg(leaving, .2, .6))), s4: seg(tl, .6, .9) * (1 - seg(leaving, 0, .35)),
});
/** the bubble's source circle and its two tangents (the zoom cone). Each tangent registers as a leader ('cone:' + the
 *  bubble's chip id), so QA's leader-crosses-text check keeps every label, plate and chip off the cone (the caption and
 *  the hand-off payload are drawn above every layer, so a cone may pass behind their plates) */
export function bubbleCone(b: Bubble, tl: number, leaving = 0) {
  const { s1, s2, s3 } = bubbleK(tl, leaving);
  if ((s1 <= 0 && s3 <= 0) || b.r1 <= 0) return '';
  const acc = b.acc, sw = f1(1.2 * FR.TS);
  let out = `<circle cx="${f1(b.src[0])}" cy="${f1(b.src[1])}" r="${f1(b.r1)}" fill="none" stroke="${acc}" stroke-width="${sw}" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${(1 - s1).toFixed(4)}" transform="rotate(-90 ${f1(b.src[0])} ${f1(b.src[1])})"/>`;
  if (!b.noTangents) tangents(b.src, b.r1, b.c, b.r2).forEach(([p, q]) => {
    const e = [p[0] + (q[0] - p[0]) * s2, p[1] + (q[1] - p[1]) * s2];
    if (s2 > 0) { out += `<path d="M${f1(p[0])} ${f1(p[1])}L${f1(e[0])} ${f1(e[1])}" stroke="${acc}" stroke-opacity=".55" stroke-width="${sw}" fill="none"/>`; regLeader('cone:' + (b.chipId || 'bubble'), p, e, s2); }
  });
  return out;
}
/** draw-on: source circle 0-.3 s, tangents .2-.5, rim traced from the tangent points .35-.85, content .6-.9; leaving 0..1 reverses */
export function bubble(b: Bubble, tl: number, leaving = 0) {
  const { s1, s3, s4 } = bubbleK(tl, leaving);
  if (s1 <= 0 && s3 <= 0) return '';
  const acc = b.acc, id = uid('bb'), PG = page();
  let out = b.cone === 'apart' ? '' : bubbleCone(b, tl, leaving);
  const tg = tangents(b.src, b.r1, b.c, b.r2);
  if (s3 > 0 || s4 > 0) {
    out += `<clipPath id="${id}"><circle cx="${f1(b.c[0])}" cy="${f1(b.c[1])}" r="${f1(b.r2)}"/></clipPath>`;
    out += `<circle cx="${f1(b.c[0])}" cy="${f1(b.c[1])}" r="${f1(b.r2)}" fill="${PG.surface}" opacity="${Math.max(s3, s4).toFixed(3)}"/>`;
    if (s4 > 0) out += `<g clip-path="url(#${id})" opacity="${s4.toFixed(3)}">${b.inner()}</g>`;
    const a0 = b.r1 > 0 ? tg[0][2] : -Math.PI / 2, a1 = b.r1 > 0 ? tg[1][2] : -Math.PI / 2;
    const span = ((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), far = 2 * Math.PI - span;
    const arc = (from: number, sweep: number) => Array.from({ length: 49 }, (_, i) => { const a = from + sweep * i / 48; return [b.c[0] + b.r2 * Math.cos(a), b.c[1] + b.r2 * Math.sin(a)]; });
    out += path(arc(a0, -far / 2 * s3), acc, 1.2 * FR.TS) + path(arc(a1, far / 2 * s3), acc, 1.2 * FR.TS);
    if (s3 > 0) out += path(arc(a0, span), acc, 1.2 * FR.TS, { op: s3 });
    if (b.chip) { const ca = b.chipA ?? -2.4, op = b.chipOp ?? s4; if (op > .003) out += chip(b.c[0] + b.r2 * Math.cos(ca), b.c[1] + b.r2 * Math.sin(ca), b.chip, acc, { color: acc, op, kind: 'tag', id: b.chipId }); }
  }
  return out;
}

export type Transit = {
  /** progress 0..1 (0 = only the outer world, 1 = only the inner world) */
  p: number;
  /** source point on the outer world's screen, and its circle radius */
  src: number[]; r1: number;
  /** where the bubble starts (screen) and its starting radius */
  c0: number[]; r0: number;
  /** inner camera at p = 0 (inside the small bubble) and at p = 1 (full frame) */
  inA: Cam; inB: Cam;
  acc: string; chip?: string;
  /** 0..1: fade the rim / tangents early (used by surfaces that start from a full frame) */
  undraw?: number;
  /** the outlines (source circle, tangents, the growing rim) are drawn only below this y: they never sweep across the
   *  header's words (the inner world still rises under the header's scrim, as it does outside a dive) */
  clipTop?: number;
};
/** draws a dive frame: outer world, source circle + tangents, then the growing circle showing the inner world */
export function transit(d: Transit, outer: () => string, inner: (c: Cam) => string) {
  const p = clamp(d.p), e = p, R = Math.hypot(FR.W, FR.H) / 2 + 40;
  const cc = [lerp(d.c0[0], d.inB.sx, e), lerp(d.c0[1], d.inB.sy, e)], rr = lerp(d.r0, R * 1.08, e);
  const ci = camLerp(d.inA, d.inB, e), PG = page(), sw = f1(1.2 * FR.TS), id = uid('dv');
  let s = p < .999 ? outer() : '';
  // the outlines live below clipTop (the header band keeps its words clean)
  const ct = d.clipTop ?? 0, cid = id + 'h';
  if (ct > 0) s += `<clipPath id="${cid}"><rect x="0" y="${f1(ct)}" width="${FR.W}" height="${f1(FR.H - ct)}"/></clipPath>`;
  const lines = (svg: string) => !svg ? '' : ct > 0 ? `<g clip-path="url(#${cid})">${svg}</g>` : svg;
  const rimOp = (1 - seg(p, .5, .85)) * (1 - (d.undraw ?? 0));
  if (rimOp > 0 && d.r1 > 0) {
    let o = `<circle cx="${f1(d.src[0])}" cy="${f1(d.src[1])}" r="${f1(d.r1)}" fill="none" stroke="${d.acc}" stroke-width="${sw}" opacity="${rimOp.toFixed(3)}"/>`;
    tangents(d.src, d.r1, cc, rr).forEach(([a, b]) => { o += `<path d="M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}" stroke="${d.acc}" stroke-opacity="${(.55 * rimOp).toFixed(3)}" stroke-width="${sw}"/>`; });
    s += lines(o);
  }
  const bo = 1 - (d.undraw ?? 0);
  if (bo > 0) {
    const fillC = mixHex(PG.surface, PG.bg, seg(p, .55, .95));
    s += `<clipPath id="${id}"><circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(rr)}"/></clipPath><circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(rr)}" fill="${fillC}" opacity="${bo.toFixed(3)}"/>`;
    s += `<g clip-path="url(#${id})" opacity="${bo.toFixed(3)}">${inner(ci)}</g>`;
    if (p < .98) s += lines(`<circle cx="${f1(cc[0])}" cy="${f1(cc[1])}" r="${f1(rr)}" fill="none" stroke="${d.acc}" stroke-width="${sw}" opacity="${(bo * (1 - seg(p, .6, .98))).toFixed(3)}"/>`);
  }
  return s;
}
