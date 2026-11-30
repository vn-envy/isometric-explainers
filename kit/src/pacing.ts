/* Pacing is enforced by the kit, not left to taste (the publisher's rule: the pace must be understandable).
 *
 * Each cut has a PACE PROFILE. The long cut (16:9, YouTube) is the slower one: the publisher asked for the horizontal
 * explainer to be slower, so it reads at 10 characters a second against the short cut's 12, holds every text longer,
 * breathes longer after each reveal and moves its camera more slowly. The short cut (9:16) is a tighter story, never
 * faster than the publisher's floor.
 *
 *   - Reading starts when a text is FULLY on screen: a caption's hold is its typing time plus its reading time,
 *     readTime(text) = max(minHold + perWord x words, characters / maxCps), counted from the moment the last letter is
 *     typed (typedAt). A label or chip appears whole, so its reading time counts from its appearance.
 *   - A beat's READING LOAD is bounded too: every character the beat puts on screen (caption, labels, chips, the
 *     chapter label) divided by the time from its first text to the end of its reading hold is at most maxCps.
 *   - Labels and chips that follow the caption wait until it is typed (+ itemDelay) and come one at a time
 *     (itemGap apart), so the eye never has two new things to read; across the cut, no two texts appear within
 *     textGap (the scheduler keeps schedGap so frame rounding never bites).
 *   - The camera settles (velocity near zero for `settle` s) before any text appears; a move that changes the scale
 *     by more than bigScale takes at least bigMove s; every move eases in and out.
 *   - A beat cannot start before the previous caption's hold (and its hand-off) has finished; after a reveal (a bubble
 *     opening, a cut, an explode) there is a breathing hold before the caption, and another after the caption leaves.
 * timeline.ts computes every beat's times from these numbers; qa.mjs checks the timeline and the rendered frames
 * against the same profile (reported in window.timeline().pace). */
export type Pace = {
  name: 'long' | 'short';
  /** reading: the floor, per word, and the characters-per-second ceiling (all counted from a text being fully shown) */
  minHold: number; perWord: number; maxCps: number;
  /** QA: minimum seconds between two text appearances; the scheduler keeps schedGap */
  textGap: number; schedGap: number;
  /** labels after the caption: no earlier than typedAt + itemDelay, and itemGap apart within a beat */
  itemDelay: number; itemGap: number;
  /** seconds the camera must have been at rest before text appears; px/s at the frame edge counted as at rest */
  settle: number; speedEps: number;
  /** caption leader + plate draw-on before its words appear; caption undraw */
  capDraw: number; capLeave: number;
  /** the typewriter: done within typeSecs, at no less than typeMin characters a second */
  typeSecs: number; typeMin: number;
  /** breathing hold after a reveal (before the caption) and after a caption leaves (before the next move) */
  breath: number; breathAfter: number;
  /** item fade in / out */
  fade: number;
  /** camera: glide and dive seconds; any scale change over bigScale x takes at least bigMove s; a glide that carries the
   *  frame far takes at least its distance / panSpeed (px at the frame edge per second, on average), up to panMax s */
  move: number; dive: number; bigScale: number; bigMove: number; panSpeed: number; panMax: number;
  /** hand-off travel seconds; micro push during a hold (fraction) */
  handTravel: number; push: number;
  /** the captionless final hold, s, after the camera has settled (the short keeps it brief: the end card follows, and a
   *  long silent tail costs a Short its viewers) */
  hold: number;
  /** the title card's hold before it glides into the header (null: its full reading time) */
  titleHold: number | null;
  /** QA: longest stretch with nothing changing on screen outside deliberate holds */
  freeze: number;
};
export const PACES: Record<'long' | 'short', Pace> = {
  long: {
    name: 'long', minHold: 3.0, perWord: .35, maxCps: 10, textGap: .6, schedGap: .7, itemDelay: 1.0, itemGap: 1.5,
    settle: .6, speedEps: 4, capDraw: .9, capLeave: .6, typeSecs: 1.8, typeMin: 45, breath: 1.2, breathAfter: 1.0, fade: .4,
    move: 2.0, dive: 2.5, bigScale: 1.5, bigMove: 2.5, panSpeed: 1000, panMax: 3.2, handTravel: 2.2, push: .03, hold: 4, titleHold: null, freeze: 6,
  },
  short: {
    name: 'short', minHold: 2.5, perWord: .3, maxCps: 12, textGap: .6, schedGap: .7, itemDelay: 1.0, itemGap: 1.2,
    settle: .35, speedEps: 4, capDraw: .9, capLeave: .5, typeSecs: 1.4, typeMin: 60, breath: .6, breathAfter: .5, fade: .35,
    move: 1.2, dive: 1.6, bigScale: 2.0, bigMove: 1.6, panSpeed: 1500, panMax: 2.0, handTravel: 1.4, push: .02, hold: 1.2, titleHold: 2.2, freeze: 6,
  },
};
/** THE length windows, stated once (tools/lib.mjs WINDOWS carries the same numbers for QA; selftest checks they
 *  match): long 4:40-5:20, short 2:00-2:50, the X trim at most 2:20 (X without Premium). A cut under its window gets
 *  breathing room from the kit; over it, QA fails. */
export const WINDOWS: Record<'long' | 'short' | 'x', [number, number]> = { long: [280, 320], short: [120, 170], x: [60, 140] };
/** the length windows PER LANGUAGE, stated once (tools/lib.mjs LANG_WINDOWS carries the same numbers; selftest checks
 *  they match). English is WINDOWS. A narrated cut cannot read faster than its voice speaks, so the Indic windows
 *  allow a little more: long 4:40-5:35 (still "about 5 minutes"), short 2:00-2:55 (Shorts and Reels stop at 3:00), and
 *  the X trim stays at most 2:20 (X's limit does not change with the language). A topic cannot widen its window
 *  (runtime.ts) except by a publisher decision recorded in its topic.json (windowOf below): a cut that runs long is
 *  trimmed (a beat dropped, words tightened), never sped up. */
export const LANG_WINDOWS: Record<string, Record<'long' | 'short' | 'x', [number, number]>> = {
  en: WINDOWS,
  hi: { long: [280, 335], short: [120, 175], x: [60, 140] },
  bn: { long: [280, 335], short: [120, 175], x: [60, 140] },
  te: { long: [280, 335], short: [120, 175], x: [60, 140] },
};
/** the window a cut must land in for THIS topic and language: the house window for the language (LANG_WINDOWS; English
 *  is WINDOWS), unless the publisher decided another one for this topic alone and it is recorded in its topic.json
 *  `windows` (tools/lib.mjs windowsFor validates the record and tools/build.mjs embeds the ranges as window.__WINDOWS;
 *  QA reads the same topic.json). A publisher's topic window is a decision about the topic's cut, so it holds for every
 *  language of that topic. Only the long and short cuts can be set; the X trim's 2:20 is X's limit, never a topic's. */
export function windowOf(name: string, lang?: string): [number, number] | null {
  const o = name === 'x' ? null : (globalThis as any).__WINDOWS?.[name];
  if (Array.isArray(o) && o.length === 2) return [o[0], o[1]];
  return (((lang && LANG_WINDOWS[lang]) || WINDOWS) as any)[name] || null;
}
/** narration timing per profile: the pause between two spoken sentences (onsets snap to the frame grid after it) and
 *  the tail pad after the voice ends before the caption may start to leave. A beat lasts the longest of its visual
 *  minimum, the caption's reading time and lead-in + measured narration + this pad (narration first). */
export const VOICE_PACE: Record<'long' | 'short', { gap: number; pad: number }> = { long: { gap: .45, pad: .8 }, short: { gap: .35, pad: .6 } };
/** the current cut's profile (set by buildTimeline from the cut; captions, cards and labels read it) */
export const PACE: Pace = { ...PACES.long };
export function setPace(name: 'long' | 'short') { Object.assign(PACE, PACES[name]); return PACE; }

export const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
/** text with combining marks, joiners or a non-Latin script: count user-perceived characters (grapheme clusters) */
const COMPLEX = /[\u0300-\u036f\u0900-\u0dff\u200c\u200d\ufe00-\ufe0f\ud800-\udfff]/;
const SEG: any = typeof Intl !== 'undefined' && (Intl as any).Segmenter ? new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' }) : null;
/** grapheme clusters (Intl.Segmenter): a Devanagari, Bengali or Telugu letter with its vowel signs and virama is ONE
 *  unit, so typing and counting never cut a letter apart. Plain Latin text splits exactly as [...s] does. */
export const graphemes = (s: string): string[] => (SEG && COMPLEX.test(s) ? Array.from(SEG.segment(s), (x: any) => x.segment as string) : [...s]);
/** characters for reading time and load: grapheme clusters (identical to code points for Latin text) */
export const charsOf = (s: string) => graphemes(s.replace(/\s+/g, ' ').trim()).length;
/** seconds of reading once a text is fully shown: max(minHold + perWord x words, chars / maxCps) */
export function readTime(text: string, P: Pace = PACE) {
  if (!text || !text.trim()) return 0;
  return Math.max(P.minHold + P.perWord * wordsOf(text), charsOf(text) / P.maxCps);
}
/** the caption types in quickly (done within typeSecs), so the reader, not the caret, sets the pace */
export function typeRate(text: string, P: Pace = PACE) { return Math.max(P.typeMin, charsOf(text) / P.typeSecs); }
export const typeDur = (text: string, P: Pace = PACE) => charsOf(text) / typeRate(text, P);
/** a hand-off payload types in left to right over the first 40 % of its trip */
export const payTypeK = .4;
/** how long a text of this kind must stay on screen from its appearance: typing (captions) + reading */
export function needTime(kind: string, text: string, P: Pace = PACE, travel = 0) {
  if (kind === 'caption') return typeDur(text, P) + readTime(text, P);
  if (kind === 'payload') return travel * payTypeK + readTime(text, P);
  return readTime(text, P);
}
