/* The frame. A topic is ONE world with TWO cuts: the long cut is 16:9 (1920x1080, YouTube) and the short cut is 9:16
 * (1080x1920, Shorts / Reels / TikTok / X). This module holds the current aspect, its size, its platform text-safe
 * area, the text scale and the header / world regions that cameras, captions and cards lay out against. Both frames
 * have a 1080 px short side, so world strokes are identical in both.
 *
 * Text-safe areas (qa.mjs fails any text box outside them):
 *   16:9  a 5 % margin all round, and the bottom 12 % kept clear for YouTube's captions and player controls
 *         -> x 96..1824, y 54..950
 *   9:16  TikTok / Reels / Shorts put their UI over the top 12 %, the bottom 22 % and the right 12 %; the left keeps a
 *         5 % margin -> x 54..950, y 231..1497
 * Pictures may run under the platform UI; words may not. */
export type Aspect = '16x9' | '9x16';
export type Rect = { x0: number; y0: number; x1: number; y1: number };
type Spec = { W: number; H: number; TS: number; safe: Rect; minText: number };

export const ASPECTS: Record<Aspect, Spec> = {
  // caption body = 13 x TS px: 34 px on the 1080p frame (YouTube is watched on phones held sideways too: about 15 pt
  // there), 40 px on a phone-height 1920 frame; labels 11 x TS (29 px), tags and notes >= 24 px, nothing under 22 px
  '16x9': { W: 1920, H: 1080, TS: 34 / 13, safe: { x0: 96, y0: 54, x1: 1824, y1: 950 }, minText: 22 },
  '9x16': { W: 1080, H: 1920, TS: 40 / 13, safe: { x0: 54, y0: 231, x1: 950, y1: 1497 }, minText: 26 },
};

/** the current frame: aspect, W x H, safe area, text scale, vertical (true in 9:16); setAspect changes it when a cut loads, so read it at draw time */
export const FR = {
  aspect: '16x9' as Aspect,
  W: 1920, H: 1080,
  /** caption textScale (story-player geometry x TS): body = 13 x TS px */
  TS: 34 / 13,
  /** scale for fixed text sizes written against the grammar's 16:9 master (24/13): chips, tags, mono labels */
  U: (34 / 13) / (24 / 13),
  safe: ASPECTS['16x9'].safe,
  vertical: false,
  minText: 22,
  /** the header band and the world region below it (set by cards.ts once the title is measured) */
  header: { x0: 96, y0: 54, x1: 1824, y1: 126 } as Rect,
  world: { x0: 0, y0: 140, x1: 1920, y1: 1080 } as Rect,
};

export function setAspect(a: Aspect) {
  const s = ASPECTS[a];
  if (!s) throw new Error(`unknown aspect ${a} (use 16x9 or 9x16)`);
  Object.assign(FR, { aspect: a, W: s.W, H: s.H, TS: s.TS, U: s.TS / (24 / 13), safe: { ...s.safe }, vertical: a === '9x16', minText: s.minText });
}
/** pick a value by aspect: A(horizontal, vertical) */
export const A = <T>(h: T, v: T): T => (FR.vertical ? v : h);
/** a point given as fractions of the frame */
export const at = (fx: number, fy: number): [number, number] => [FR.W * fx, FR.H * fy];
/** the safe rectangle shrunk by m px */
export const inset = (r: Rect, m: number): Rect => ({ x0: r.x0 + m, y0: r.y0 + m, x1: r.x1 - m, y1: r.y1 - m });
export const centreX = () => (FR.safe.x0 + FR.safe.x1) / 2;
export const centreY = () => (FR.safe.y0 + FR.safe.y1) / 2;
