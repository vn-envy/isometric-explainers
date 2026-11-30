/* The camera is a world->screen affine applied when shapes are emitted (k px per world unit, a focus point f placed at
 * screen point sx, sy). Strokes never scale with zoom because the scene is rebuilt every frame at the current k.
 * Cameras glide (log-zoom, world-space focus), push (the <= 4.5 % story-player creep) and fit (frame a set of world
 * points inside a screen rectangle: the way one beat gets a good framing in both aspects). */
import { V3, proj, walk, Shape, lerp3 } from './iso';
import { lerp, clamp } from './ease';
import { FR, Rect } from './frame';

export type Cam = { k: number; f: V3; sx: number; sy: number };
/** a camera: zoom k (screen px per world unit) and the world point f that it draws at screen point (sx, sy) */
export const cam = (k: number, f: V3, sx: number, sy: number): Cam => ({ k, f, sx, sy });
/** a camera whose focus sits at a fraction of the frame: camAt(k, focus, .4, .55) */
export const camAt = (k: number, f: V3, fx: number, fy: number): Cam => ({ k, f, sx: FR.W * fx, sy: FR.H * fy });
/** the screen point of world point q seen by camera c (label anchors, leaders, caption anchors) */
export function scr(c: Cam, q: V3): [number, number] { const p = proj(q), pf = proj(c.f); return [c.sx + c.k * (p[0] - pf[0]), c.sy + c.k * (p[1] - pf[1])]; }
/** move isogen shapes (their points already projected: box, cyl, poly of proj points ...) to screen pixels at camera c, in place, scaling radii by k; em() calls it, so call it yourself only for shapes you emit another way (for one world point use scr) */
export function place(shapes: Shape[], c: Cam) {
  const pf = proj(c.f), k = c.k, ox = c.sx - k * pf[0], oy = c.sy - k * pf[1];
  const T = (p: number[]) => [Math.round((ox + k * p[0]) * 10) / 10, Math.round((oy + k * p[1]) * 10) / 10];
  walk(shapes, (o: any) => {
    if (o.pts) o.pts = o.pts.map(T);
    if (o.t === 'cyl') { o.top = T(o.top); o.bot = T(o.bot); o.rx *= k; o.ry *= k; }
    if (o.t === 'ring') { o.c = T(o.c); o.rx *= k; o.ry *= k; }
    if (o.t === 'circ') { o.c = T(o.c); if (!o.px) o.r *= k; }
  });
  return shapes;
}
/** glide: zoom interpolates in log space, the focus glides in world space, the screen anchor in screen space */
export function camLerp(a: Cam, b: Cam, s: number): Cam {
  if (s <= 0) return a; if (s >= 1) return b;
  return { k: Math.exp(lerp(Math.log(a.k), Math.log(b.k), s)), f: lerp3(a.f, b.f, s), sx: lerp(a.sx, b.sx, s), sy: lerp(a.sy, b.sy, s) };
}
/** micro push: zoom by (1 + z) about the world point q (keeps q fixed on screen) */
export function camPush(c: Cam, q: V3, z: number): Cam {
  if (z <= 0) return c;
  const p = scr(c, q), k = c.k * (1 + z);
  // new focus stays c.f; move the screen anchor so q stays put
  const pq = proj(q), pf = proj(c.f);
  return { k, f: c.f, sx: p[0] - k * (pq[0] - pf[0]), sy: p[1] - k * (pq[1] - pf[1]) };
}
/** the camera that frames world points `pts` inside screen rect `r` (fractions of the frame if <= 1.5) with padding;
 *  kMax caps the zoom. anchor .5/.5 centres the points' box in r; other values push it toward a side. */
export function fit(pts: V3[], r: Rect | [number, number, number, number], o: { pad?: number; kMax?: number; kMin?: number; ax?: number; ay?: number } = {}): Cam {
  const R = Array.isArray(r) ? { x0: r[0], y0: r[1], x1: r[2], y1: r[3] } : r;
  const fr = (v: number, n: number) => (Math.abs(v) <= 1.5 ? v * n : v);
  const x0 = fr(R.x0, FR.W), x1 = fr(R.x1, FR.W), y0 = fr(R.y0, FR.H), y1 = fr(R.y1, FR.H), pad = o.pad ?? 0;
  const P2 = pts.map(proj);
  const bx0 = Math.min(...P2.map(p => p[0])), bx1 = Math.max(...P2.map(p => p[0])), by0 = Math.min(...P2.map(p => p[1])), by1 = Math.max(...P2.map(p => p[1]));
  const k = clamp(Math.min((x1 - x0 - 2 * pad) / Math.max(1e-6, bx1 - bx0), (y1 - y0 - 2 * pad) / Math.max(1e-6, by1 - by0)), o.kMin ?? 0, o.kMax ?? 1e9);
  const ax = o.ax ?? .5, ay = o.ay ?? .5;
  // screen position of the box's anchor point, placed at the same fraction of the rect (after padding)
  const cxw = lerp(bx0, bx1, ax), cyw = lerp(by0, by1, ay);
  const sx = lerp(x0 + pad + (bx1 - bx0) * k * ax, x1 - pad - (bx1 - bx0) * k * (1 - ax), ax);
  const sy = lerp(y0 + pad + (by1 - by0) * k * ay, y1 - pad - (by1 - by0) * k * (1 - ay), ay);
  // express as a focus point: find the world point that projects to the box anchor (any point on that view ray works)
  const f = rayPoint(cxw, cyw);
  return { k, f, sx, sy };
}
/** a world point (w = 0 plane) whose projection is screen-iso point (x, y) */
export function rayPoint(x: number, y: number): V3 {
  // P(u,v,0) = ((u - v) c, (u + v)/2): solve
  const c = Math.cos(Math.PI / 6), d = x / c, s = 2 * y;
  return [(s + d) / 2, (s - d) / 2, 0];
}
/** screen bounding box of world points under a camera */
export function screenBox(c: Cam, pts: V3[]): Rect {
  const S = pts.map(q => scr(c, q));
  return { x0: Math.min(...S.map(p => p[0])), y0: Math.min(...S.map(p => p[1])), x1: Math.max(...S.map(p => p[0])), y1: Math.max(...S.map(p => p[1])) };
}
/** a shot that frames world points in a screen rectangle per aspect: h for 16:9, v for 9:16 (fractions of the frame) */
export function shotFit(pts: V3[], h: [number, number, number, number], v: [number, number, number, number], o: { pad?: number; kMax?: number; kMin?: number; ax?: number; ay?: number } = {}): Cam {
  return fit(pts, FR.vertical ? v : h, o);
}
/** the same camera with its focus placed at another screen point (fractions), and optionally zoomed */
export const camMove = (c: Cam, fx: number, fy: number, zoom = 1): Cam => ({ k: c.k * zoom, f: c.f, sx: FR.W * fx, sy: FR.H * fy });
