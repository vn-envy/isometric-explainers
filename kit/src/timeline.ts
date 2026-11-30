/* The timeline: one world, two cuts. A topic's world.ts holds a LIBRARY of beats (reusable building blocks: a shot, a
 * caption, a live phenomenon, its labels and its hand-off). long.ts and short.ts are CUTS: an ordered list of chapters,
 * each a list of beat ids, plus a few cut-wide settings. The kit turns a cut into absolute times, and it does so from
 * the cut's pace profile (pacing.ts: the long cut is the slower one), so no beat can be shorter than its words need:
 *
 *   a ......... the beat starts (the previous beat, its hand-off and its breath are over)
 *   moveEnd ... the camera has glided (or dived / surfaced) to this beat's shot   [P.move / P.dive; >= P.bigMove when
 *               the scale changes by more than P.bigScale]
 *   settleEnd . + P.settle at rest: the live phenomenon may start; text may now appear
 *   revealEnd . a reveal (bubble, cut, explode) has run, plus a breath (P.breath)   [def.reveal]; reveal-phase labels
 *               come in this stretch, P.itemGap apart, as the phenomenon draws
 *   textAt .... the caption's words appear (its plate drew on for P.capDraw before)  [>= schedGap after any text]
 *   typedAt ... the last letter is typed (within P.typeSecs)
 *   items ..... labels / chips: no earlier than typedAt + P.itemDelay, one at a time, P.itemGap apart
 *   readEnd ... reading is over: the caption's readTime() counted from typedAt; every label's from its appearance; and
 *               the beat's reading load (all its characters / time since its first text) at most P.maxCps
 *   capOut .... the caption has undrawn (P.capLeave)
 *   handA ..... the hand-off quantity appears and rides its real path to the next subject [def.hand]
 *   b ......... the beat ends (+ P.breathAfter when there is no hand-off): the next one may start
 *
 * Every text appearance in the cut (title, chapter label, chapter cards, captions, items, payloads, end card) goes
 * through one scheduler that keeps P.schedGap between appearances. The scene asks its Clock for these times
 * (b.textAt, b.at('label')) and keys its animation to them. */
import { Aspect, FR } from './frame';
import { PACE, Pace, setPace, readTime, typeDur, charsOf, payTypeK, VOICE_PACE } from './pacing';
import { Role } from './palette';
import { Cam, camLerp, camPush, scr } from './cam';
import { V3 } from './iso';
import { clamp, inOut, seg, EASE } from './ease';
import { plainTitle } from './text';
import { BRAND } from './brand';

export type ItemDef = {
  /** a stable id; the same id in consecutive beats with until 'keep' is one continuous item */
  id: string;
  /** what it says: drives its reading time and is what the helpers draw */
  text: string;
  /** 'reveal': before the caption (scheduled from the beat's settle); 'caption' (default): after the caption's words */
  phase?: 'reveal' | 'caption';
  /** earliest offset from its phase anchor, s (reveal: settleEnd, default .6; caption: textAt, default 0). A caption-phase
   *  item never comes before typedAt + P.itemDelay, nor within P.itemGap of the beat's previous item */
  at?: number;
  /** 'read' (default): fades with the caption; 'beat': stays to the end of the beat; 'keep': carries on into the
   *  next beat that lists the same id */
  until?: 'read' | 'beat' | 'keep';
};
export type HandDef = { text: string; travel?: number };
export type DiveDef = {
  /** the world point magnified (in the outer world), the source circle radius (px) and the magnification */
  src: V3; r1: number; m?: number;
  /** where the bubble starts, as fractions of the frame (default: free sky) */
  c0?: [number, number];
  /** or in px, computed (a point on the outer world's screen, e.g. a city on the globe) */
  c0px?: () => [number, number];
  /** the inner world's camera at the start of a dive / end of a surface (default: the outer camera x m about src) */
  inA?: () => Cam;
};
export type Enter = 'glide' | { dive: DiveDef } | { surface: DiveDef };
export type CapPlaceLike = { anchor: [number, number]; side?: 'left' | 'right' | 'up' | 'down'; band?: 'top' | 'bottom'; gap?: number; x?: number; y?: number; shift?: number; lead?: number };
/** a caption beside its anchor (16:9): side 'right' puts the plate to the anchor's right; x / y pin the plate's corner */
export const capH = (anchor: [number, number], side: 'left' | 'right' | 'up' | 'down', o: { gap?: number; x?: number; y?: number; shift?: number } = {}): CapPlaceLike => ({ anchor, side, ...o });
/** a caption as a band at the top or bottom of the frame (9:16), its leader dropping to the anchor */
export const capV = (anchor: [number, number], band: 'top' | 'bottom', shift = 0): CapPlaceLike => ({ anchor, band, shift });
export type Pay = { pts: number[][]; dx?: number; dy?: number; anchor?: 'above' | 'below' | 'left' | 'right' | 'center' };
export type View = {
  /** which level of the world draw() paints */
  level: string;
  cam: Cam;
  /** the world state draw() needs (lit parts, phenomenon strengths, cuts) */
  ws?: any;
  /** overlay svg (labels, chips, arcs, dimension lines); hidden while a dive or surface runs */
  over?: string;
  /** a second overlay, drawn after over (a magnifier bubble); like over, hidden while a dive or surface runs */
  overTop?: string;
  /** the hand-off path (screen points at the current camera); the kit draws the payload on it */
  pay?: Pay | null;
  /** where the caption goes (anchor on the lit subject, side or band) */
  cap?: CapPlaceLike;
};
export type CuePush = (cue: string, at: number, n?: number, gain?: number, pan?: number) => void;
export type BeatDef = {
  /** the beat's accent role: caption rim, leader, plates, progress, the live phenomenon */
  acc: Role;
  /** the caption: what happens and why (the long cut's words; <= 22 words) */
  text: string;
  /** a tighter caption for the short cut (default: text) */
  short?: string;
  /** what the narrator says. v1: the caption itself (the default), so the voice reads what is on screen and each
   *  spoken sentence is a caption sentence; a separate, richer script is v2 (a voiced cut refuses a say that differs) */
  say?: string;
  /** the camera for this beat; evaluated after the aspect is set, so it can frame differently in 9:16 (FR.vertical) */
  shot: () => Cam;
  /** how the camera arrives (default glide) */
  enter?: Enter;
  /** camera move seconds (default: the cut's move or dive time; 0 cuts to the shot without a glide) */
  move?: number;
  /** keep the camera where the previous beat's ended (its shot is ignored, no move, the micro push carries on): a closing
   *  line, a notice or the final hold that stays on the last picture instead of gliding back to a wide shot */
  holdCam?: boolean;
  /** seconds of reveal after the camera settles (bubble draw-on, a cut opening, an explode) */
  reveal?: number;
  items?: ItemDef[];
  hand?: HandDef;
  /** extra seconds of reading hold (the long cut can afford it) */
  extra?: number;
  /** micro push toward the shot's focus during the hold, as a fraction (default: the cut's) */
  push?: number;
  /** draw the beat: return the view (world state + overlays) at absolute time t; t may lie outside [b.a, b.b] */
  view: (b: Clock, t: number) => View;
  /** physics sound moments (the timeline's own cues are added by the kit) */
  cues?: (push: CuePush, b: Clock) => void;
};
export type BeatRef = string | { id: string; text?: string; say?: string; extra?: number; hand?: HandDef | false; items?: string[] | false; push?: number; reveal?: number; move?: number };
export type ChapterSpec = { title: string; beats: BeatRef[] };
export type CutSpec = {
  name: string;
  aspect: Aspect;
  chapters: ChapterSpec[];
  /** full chapter cards between chapters (default: long cut yes, short cut no) */
  chapterCards?: boolean;
  /** the captionless final hold: a beat id of the world (default 'hold') and its seconds */
  holdId?: string; hold?: number;
  end?: number;
  /** camera move / dive seconds, micro push, hand-off travel */
  move?: number; dive?: number; push?: number; handTravel?: number;
  /** deprecated: the window is the house window for the cut name (pacing.ts WINDOWS: long 280-320 s, short 120-170 s,
   *  x 60-140 s); below it the kit adds breathing room (<= 2 s a beat), over it QA fails */
  target?: [number, number];
  /** the short cut: beats dropped for the X trim (X allows 2:20 to accounts without Premium) */
  xDrop?: string[];
  /** use the short captions (def.short) */
  shortText?: boolean;
  /** the title card's eyebrow (default HOW IT WORKS · NN) */
  eyebrow?: string;
  /** a headline for this cut's title card in place of the world's title (the short cut's hook line, with one *payoff*
   *  word, e.g. "It hung upside down. Here's the *physics.*"). It is held for its full reading time (it leaves the
   *  screen, so it is read there), then it fades as the world's title fades into the header: different words, so no
   *  glide, and the header's question counts as a text of its own. Default: none (the world's title glides up). */
  headline?: string;
};
export type TextEvent = { id: string; kind: string; text: string; at: number; until: number; beat?: string };
/** one spoken sentence: its words on screen (the target language) and the measured length of its stored clip */
export type VoiceSentence = { text: string; dur: number; hash?: string };
export type VoiceBeat = { text: string; sentences: VoiceSentence[] };
/** a cut's narration in one language, built by tools/voice.mjs from the stored clips (never from a live call): per
 *  beat, the caption in the target language and its sentences with their durations. captionsOnly: the translated
 *  captions with no voice (they type, grapheme by grapheme). title: the world's headline in the target language;
 *  headline: this cut's own title-card headline (CutSpec.headline) in the target language, required when the cut has one */
export type VoiceSpec = { lang: string; title?: string; headline?: string; beats: Record<string, VoiceBeat>; gap?: number; pad?: number; captionsOnly?: boolean };

const D = (x: number) => Math.round(x * 1000) / 1000;

/** one beat's resolved times plus the helpers a scene draws with */
export class Clock {
  def: BeatDef; id: string; n = 0; of = 0; chapter = ''; chapterIdx = 0; acc: Role; text: string; cut: CutSpec;
  a = 0; moveEnd = 0; settleEnd = 0; revealStart = 0; revealEnd = 0; capIn = 0; textAt = 0; typedAt = 0; readEnd = 0; capOut = 0;
  handA = 0; handLand = 0; handEnd = 0; handOut = 0; travel = 0; b = 0; M = 0;
  hold = false; hand: HandDef | null = null; enter: Enter = 'glide';
  /** the narration of this beat (voiced cuts only): sentence onsets (frame-aligned), ends, durations, texts, clips */
  voice: { on: number[]; end: number[]; dur: number[]; text: string[]; hash: (string | undefined)[] } | null = null;
  /** the camera's scale change over this beat's move (max(k1/k2, k2/k1)); 1 for a still camera */
  kRatio = 1;
  /** how far the glide carries the frame (px at the frame edge) */
  camDist = 0;
  items: Record<string, { def: ItemDef; at: number; out: number; carried: boolean }> = {};
  shot!: Cam; from!: Cam; pushAmt = 0; pushA = 0; pushB = 0;
  /** the establishing drift under the title card (first beat only): a slow push-in that ends before the morph */
  drift: { a: number; b: number; amt: number } | null = null;
  prev: Clock | null = null; next: Clock | null = null;
  constructor(def: BeatDef, id: string, cut: CutSpec, text: string) { this.def = def; this.id = id; this.cut = cut; this.acc = def.acc; this.text = text; }
  /** seconds into the beat */
  lt(t: number) { return t - this.a; }
  /** camera move progress 0..1 (eased) */
  moveK(t: number) { return this.M > 0 ? inOut(seg(t, this.a, this.moveEnd)) : 1; }
  /** the camera at rest (text may appear) */
  settled(t: number) { return t >= this.settleEnd; }
  /** the beat's live phenomenon: 0 before the camera settles, ramping to 1 over `ramp` s, then on until the beat ends */
  live(t: number, ramp = .4, delay = 0) { return seg(t, this.settleEnd + delay, this.settleEnd + delay + ramp); }
  /** live strength that relaxes to rest strength (REST) once the beat is over */
  liveRest(t: number, rest = .35, ramp = .4) { const on = this.live(t, ramp); return rest + (1 - rest) * on * (1 - seg(t, this.b, this.b + .6)); }
  /** reveal progress 0..1 over [settleEnd, settleEnd + reveal] (house ease) */
  reveal(t: number) { const R = this.revealEnd - this.revealStart - (this.revealEnd > this.revealStart ? PACE.breath : 0); return R > 0 ? EASE(seg(t, this.revealStart, this.revealStart + R)) : 1; }
  /** 0..1 the reveal leaving again (during the hand-off, or at the beat's end) */
  unreveal(t: number, d = .8) { const s = this.hand ? this.capOut : this.readEnd; return EASE(seg(t, s, s + d)); }
  /** the caption is up (its words visible) */
  capUp(t: number) { return t >= this.textAt && t < this.readEnd; }
  /** scheduled appearance time of an item */
  at(id: string) { const it = this.items[id]; if (!it) throw new Error(`beat ${this.id}: no item "${id}"`); return it.at; }
  /** the text of an item */
  txt(id: string) { const it = this.items[id]; if (!it) throw new Error(`beat ${this.id}: no item "${id}"`); return it.def.text; }
  /** opacity of an item at t: fades in centred on its time (so it reads as "appeared" exactly then), out at its end */
  op(id: string, t: number) {
    const it = this.items[id]; if (!it) return 0;
    const f = PACE.fade / 2, inK = it.carried ? 1 : seg(t, it.at - f, it.at + f);
    return inK * (1 - seg(t, it.out - PACE.fade, it.out));
  }
  /** hand-off travel progress 0..1 (lands at .92 of it) */
  handK(t: number) { return this.hand ? seg(t, this.handA, this.handA + this.travel) : 0; }
  /** the camera at t: the glide from the previous shot, then the shot with its micro push */
  cam(t: number): Cam {
    if (this.drift && t < this.drift.b) return { ...this.shot, k: this.shot.k * (1 - this.drift.amt * (1 - inOut(seg(t, this.drift.a, this.drift.b)))) };
    if (typeof this.enter === 'string' && this.M > 0 && t < this.moveEnd) return camLerp(this.from, this.shot, inOut(seg(t, this.a, this.moveEnd)));
    if (this.pushAmt > 0 && t > this.pushA) return camPush(this.shot, this.shot.f, inOut(seg(t, this.pushA, this.pushB)) * this.pushAmt);
    return this.shot;
  }
  /** the camera at the end of the beat (where the next beat glides from) */
  camEnd(): Cam { return this.cam(this.b + 1); }
  /** is a dive or surface running at t */
  transiting(t: number) { return typeof this.enter !== 'string' && t >= this.a && t < this.moveEnd; }
  /** a world point on screen at the beat's camera */
  s(q: V3, t: number) { return scr(this.cam(t), q); }
}

export type Chapter = { title: string; at: number; end: number; card?: { a: number; textAt: number; out: number; b: number; text: string; n: number } };
export type Timeline = {
  cut: CutSpec; aspect: Aspect; beats: Clock[]; story: Clock[]; hold: Clock; chapters: Chapter[];
  title: { at: number; read: number; morphA: number; morphB: number; text: string; eyebrow: string; headline?: string };
  labelEvents: { at: number; title: string }[];
  events: TextEvent[]; DURATION: number; STORY_END: number; END: { a: number; nameAt: number; soonAt: number };
  byId: (id: string) => Clock; clockAt: (t: number) => Clock; chapterAt: (t: number) => number;
  warnings: string[];
  /** the narration this timeline was built with (null: no voice) */
  voice?: VoiceSpec | null;
};
export type WorldLike = { slug: string; title: string; number?: string; beats: Record<string, BeatDef> };

/** build a cut's timeline. extraEach: breathing room added to every beat (used to reach the cut's target length).
 *  voice: the narration (narration first: a voiced beat lasts the longest of its visual minimum, the caption's reading
 *  time and lead-in + measured narration + tail pad; extraEach is added AFTER that maximum, as a tail pad on every
 *  beat, so a voice-bound beat grows like every other one). Without voice every number is exactly as before. */
export function buildTimeline(world: WorldLike, cut: CutSpec, extraEach = 0, voice: VoiceSpec | null = null): Timeline {
  const long = cut.aspect === '16x9', cards = cut.chapterCards ?? long;
  const P: Pace = setPace(long ? 'long' : 'short');
  const MOVE = cut.move ?? P.move, DIVE = cut.dive ?? P.dive, PUSH = cut.push ?? P.push, TRAVEL = cut.handTravel ?? P.handTravel;
  const events: TextEvent[] = [], warnings: string[] = [];
  let last = -9;
  const ev = (id: string, kind: string, text: string, earliest: number, beat?: string, need?: number) => {
    const at = D(Math.max(earliest, last + P.schedGap)); last = at;
    const e: TextEvent = { id, kind, text, at, until: at + (need ?? readTime(text)), beat }; events.push(e); return e;
  };
  // narration: a voice onset sits exactly on a frame (frame = round(t x 30)), so the caption's frame and the clip's
  // first sample coincide; a time already on a frame (to the ms) stays on it
  const VP = VOICE_PACE[P.name], speak = voice && !voice.captionsOnly ? voice : null;
  const fr = (x: number) => D(Math.ceil(x * 30 - .02) / 30);
  const evAt = (id: string, kind: string, text: string, at: number, beat?: string, need?: number) => {
    last = at; const e: TextEvent = { id, kind, text, at, until: at + (need ?? readTime(text)), beat }; events.push(e); return e;
  };
  // --- title card: the headline (and its eyebrow) is ONE item; it then glides into the header as its question
  const eyebrow = cut.eyebrow ?? (long ? `${BRAND.eyebrow}${world.number ? ' · ' + world.number : ''}` : '');
  const headline = cut.headline || '';
  const tText = (eyebrow ? eyebrow + ' ' : '') + plainTitle(headline || world.title);
  const tEv = ev('title', 'title', tText, long ? .5 : .25);
  // the long cut holds the title card for its reading time; the short cut glides it into the header sooner (the hook:
  // the world runs at full strength by 1 s and the first caption lands by about 4 s), where it stays on screen. A
  // cut's own headline leaves the screen, so it is held for its full reading time either way
  const morphA = D(tEv.at + (headline ? Math.max(P.titleHold ?? 0, readTime(tText)) : (P.titleHold ?? readTime(tText)))), morphB = D(morphA + .7);
  // ... and the header's question is then a new text: it counts from the moment it is half faded in
  if (headline) ev('header', 'header', plainTitle(world.title), morphA + .35);
  const labelEvents: { at: number; title: string }[] = [];
  // --- beats
  const lib = world.beats, story: Clock[] = [], chapters: Chapter[] = [];
  let cursor = morphB, n = 0, prev: Clock | null = null;
  const total = cut.chapters.reduce((s, c) => s + c.beats.length, 0);
  const resolve = (r: BeatRef) => {
    const ref = typeof r === 'string' ? { id: r } : r, def = lib[ref.id];
    if (!def) throw new Error(`cut ${cut.name}: unknown beat "${ref.id}" (world beats: ${Object.keys(lib).join(', ')})`);
    return { ref, def };
  };
  const place = (c: Clock, ref: any, chapterLabel: string | null, first: boolean) => {
    const def = c.def;
    c.a = D(cursor);
    c.shot = def.holdCam && prev ? prev.camEnd() : def.shot();
    c.from = prev ? prev.camEnd() : c.shot;
    c.enter = def.enter || 'glide';
    const camDist = prev ? camDistance(c.from, c.shot) : 0;
    const transit = typeof c.enter !== 'string';
    c.M = first && !transit ? 0 : ref.move ?? def.move ?? (transit ? DIVE : camDist < 2 ? 0 : MOVE);
    // a big change of scale (a pull-back, a push-in, any dive) is never quick: at least P.bigMove
    c.kRatio = prev && c.M > 0 ? Math.max(c.from.k / c.shot.k, c.shot.k / c.from.k) : 1;
    if (c.M > 0 && (transit || c.kRatio > P.bigScale)) c.M = Math.max(c.M, P.bigMove);
    // and a long glide across the world is never a whip: at most panSpeed px/s on average at the frame edge
    c.camDist = camDist;
    if (c.M > 0 && !transit) c.M = Math.max(c.M, Math.min(P.panMax, camDist / P.panSpeed));
    c.M = D(c.M);
    c.moveEnd = D(c.a + c.M);
    c.settleEnd = D(c.M > 0 ? c.moveEnd + P.settle : c.a);
    if (chapterLabel) labelEvents.push({ at: ev('chapter:' + chapterLabel, 'chapter', chapterLabel, c.settleEnd, c.id).at, title: chapterLabel });
    c.revealStart = c.settleEnd;
    const R = ref.reveal ?? def.reveal ?? 0;
    const allItems = (def.items || []).filter(it => ref.items === false ? false : Array.isArray(ref.items) ? ref.items.includes(it.id) : true);
    // items carried over from the previous beat (until 'keep') are one continuous item: no new appearance
    const carried = (id: string) => !!(prev && prev.items[id] && prev.items[id].def.until === 'keep');
    let lastItem = -9, lastReveal = -9;
    allItems.filter(it => it.phase === 'reveal').forEach(it => {
      if (carried(it.id)) { c.items[it.id] = { def: it, at: prev!.items[it.id].at, out: 0, carried: true }; return; }
      const e = ev(it.id, 'item', it.text, Math.max(c.revealStart + (it.at ?? .6), lastItem + P.itemGap), c.id); lastReveal = lastItem = e.at;
      c.items[it.id] = { def: it, at: e.at, out: 0, carried: false };
    });
    c.revealEnd = D(Math.max(R > 0 ? c.revealStart + R + P.breath : c.revealStart, lastReveal + .4));
    const V = speak && c.text ? speak.beats[c.id] : undefined;
    if (c.text && V) {
      // narrated: the first sentence appears with its voice; each next one after the previous clip and a pause (and
      // never within schedGap of another text); nothing types
      const e = evAt('cap:' + c.id, 'caption', c.text, fr(Math.max(c.revealEnd + P.capDraw, lastItem + P.itemGap, last + P.schedGap)), c.id, typeDur(c.text) + readTime(c.text));
      c.textAt = e.at; c.capIn = D(c.textAt - P.capDraw);
      const on: number[] = [], end: number[] = [], gap = speak!.gap ?? VP.gap;
      V.sentences.forEach((sn, k) => {
        const at = k === 0 ? c.textAt : fr(Math.max(end[k - 1] + gap, last + P.schedGap));
        if (k > 0) evAt(`cap:${c.id}#${k + 1}`, 'sentence', sn.text, at, c.id, readTime(sn.text));
        on.push(at); end.push(D(at + sn.dur));
      });
      c.voice = { on, end, dur: V.sentences.map(x => x.dur), text: V.sentences.map(x => x.text), hash: V.sentences.map(x => x.hash) };
      c.typedAt = on[on.length - 1];
    } else if (c.text) {
      const e = ev('cap:' + c.id, 'caption', c.text, Math.max(c.revealEnd + P.capDraw, lastItem + P.itemGap), c.id, typeDur(c.text) + readTime(c.text));
      c.textAt = e.at; c.capIn = D(c.textAt - P.capDraw); c.typedAt = D(c.textAt + typeDur(c.text));
    } else { c.textAt = c.capIn = c.typedAt = c.revealEnd; }
    // the caption's reading starts once it is typed
    let readEnd = c.text ? c.typedAt + readTime(c.text) + (ref.extra ?? (long ? def.extra ?? 0 : 0)) + extraEach : c.revealEnd + (cut.hold ?? P.hold);
    if (c.voice) {
      // narration first: the longest of the caption's reading time (as if it had typed), each sentence's reading time
      // from its own onset, and the voice's end + the tail pad; then the beat's extra and the fit's extraEach on top
      const vo = c.voice, A = c.textAt + typeDur(c.text) + readTime(c.text), B = Math.max(...vo.text.map((x, k) => vo.on[k] + readTime(x)));
      const Cv = vo.end[vo.end.length - 1] + (speak!.pad ?? VP.pad);
      readEnd = Math.max(A, B, Cv) + (ref.extra ?? (long ? def.extra ?? 0 : 0)) + extraEach;
    }
    let lastCap = c.voice ? c.typedAt : c.textAt;
    allItems.filter(it => it.phase !== 'reveal').forEach(it => {
      if (carried(it.id)) { c.items[it.id] = { def: it, at: prev!.items[it.id].at, out: 0, carried: true }; return; }
      // never while the caption is still typing, and one at a time
      const e = ev(it.id, 'item', it.text, Math.max(c.textAt + (it.at ?? 0), c.typedAt + P.itemDelay, lastItem + P.itemGap), c.id); lastCap = lastItem = e.at;
      c.items[it.id] = { def: it, at: e.at, out: 0, carried: false };
      if ((it.until || 'read') === 'read') readEnd = Math.max(readEnd, e.at + readTime(it.text) + P.fade);
    });
    // reveal items that fade with the caption also need their reading time
    Object.values(c.items).forEach(it => { if (!it.carried && (it.def.until || 'read') === 'read') readEnd = Math.max(readEnd, it.at + readTime(it.def.text) + P.fade); });
    // the beat's reading load: everything it puts up to read (caption, labels, chips, the chapter label), at most
    // P.maxCps from its first text to the end of the reading hold
    // (measured with and without the header's chapter label, so the bound holds whichever way it is counted)
    if (c.text) {
      const all = events.filter(e => e.beat === c.id && (e.kind === 'caption' || e.kind === 'item' || e.kind === 'chapter'));
      for (const mine of [all, all.filter(e => e.kind !== 'chapter')]) {
        const a0 = Math.min(...mine.map(e => e.at)), chars = mine.reduce((n, e) => n + charsOf(e.text), 0);
        readEnd = Math.max(readEnd, a0 + chars / P.maxCps);
      }
    }
    c.readEnd = D(readEnd);
    c.capOut = D(c.readEnd + (c.text ? P.capLeave : 0));
    const hand = ref.hand === false ? null : ref.hand || def.hand || null;
    c.hand = hand;
    if (hand) {
      const travel = hand.travel ?? TRAVEL, need = travel * payTypeK + readTime(hand.text);
      const e = ev('pay:' + c.id, 'payload', hand.text, c.capOut + .15, c.id, Math.max(need, travel + .8));
      c.handA = e.at; c.travel = travel; c.handLand = D(c.handA + c.travel * .92);
      c.handEnd = D(c.handA + Math.max(need, c.travel + .8)); c.handOut = D(c.handEnd + P.fade);
      c.b = D(c.handOut + .1);
    } else { c.handA = c.handLand = c.handEnd = c.handOut = c.capOut; c.b = D(c.capOut + (c.text ? P.breathAfter : 0)); }
    // items that stay to the end of the beat need their reading time too
    Object.values(c.items).forEach(it => { if (!it.carried && (it.def.until === 'beat' || it.def.until === 'keep')) c.b = D(Math.max(c.b, it.at + readTime(it.def.text) + P.fade)); });
    // micro push: only after the beat's last caption-phase text has appeared, and over before the reading ends
    const push = ref.push ?? def.push ?? PUSH;
    c.pushA = D(lastCap + .5); c.pushB = c.readEnd;
    c.pushAmt = push > 0 && c.pushB - c.pushA >= 2.5 ? push : 0;
    if (prev) { prev.next = c; c.prev = prev; }
    prev = c; cursor = c.b;
  };
  cut.chapters.forEach((ch, ci) => {
    if (!ch.beats.length) return;
    const chap: Chapter = { title: ch.title, at: D(cursor), end: 0 };
    let label: string | null = ci === 0 ? ch.title : null;
    if (ci > 0 && cards) {
      // the chapter card: over a still camera; then the header's chapter label changes
      const a = cursor, cardText = `${String(ci + 1).padStart(2, '0')} ${ch.title}`;
      const e = ev('card:' + (ci + 1), 'card', cardText, a + .45);
      const lab = ev('chapter:' + ch.title, 'chapter', ch.title, e.at + P.schedGap);
      labelEvents.push({ at: lab.at, title: ch.title });
      const out = D(Math.max(e.at + readTime(cardText), lab.at + .3));
      chap.card = { a: D(a), textAt: e.at, out, b: D(out + .45), text: ch.title, n: ci + 1 };
      cursor = chap.card.b + .1;
    } else if (ci > 0) label = ch.title;
    ch.beats.forEach((r, bi) => {
      const { ref, def } = resolve(r);
      const text0 = ref.text ?? (cut.shortText && def.short ? def.short : def.text);
      const vb = voice ? voice.beats[ref.id] : undefined, say = (ref as any).say ?? def.say;
      if (voice && text0 && !vb) throw new Error(`voice ${voice.lang}: no narration for beat "${ref.id}" in cut ${cut.name}`);
      if (speak && say && say !== text0) throw new Error(`beat ${ref.id}: v1 narrates the caption, but its say differs from it (a separate script is v2)`);
      const text = vb ? vb.text : text0;
      const c = new Clock(def, ref.id, cut, text);
      c.n = ++n; c.of = total; c.chapter = ch.title; c.chapterIdx = ci;
      place(c, ref, bi === 0 ? label : null, story.length === 0);
      story.push(c);
    });
    chap.end = D(cursor);
    chapters.push(chap);
  });
  // YouTube: the first chapter starts at 0:00 (the title card belongs to it)
  if (chapters.length) chapters[0].at = 0;
  // the first chapter label appears with the header, after the title glides up
  // (handled above: the first beat schedules it at its settle, which is after the title's morph)
  // --- the final hold: back to the establishing framing, everything running, no caption
  // the opening: the world drifts in slowly under the title card (still when the title appears, at rest before the morph)
  if (story[0]) story[0].drift = { a: D(tEv.at + .3), b: D(morphA), amt: long ? .03 : .015 };
  const holdId = cut.holdId || 'hold', hdef = lib[holdId];
  if (!hdef) throw new Error(`world has no "${holdId}" beat (the captionless final hold)`);
  const hold = new Clock({ ...hdef, text: '' }, holdId, cut, '');
  hold.hold = true; hold.chapter = chapters[chapters.length - 1].title; hold.chapterIdx = chapters.length - 1;
  place(hold, { id: holdId }, null, false);
  hold.b = D(Math.max(hold.b, hold.settleEnd + (cut.hold ?? P.hold)));
  chapters[chapters.length - 1].end = hold.b;
  const STORY_END = hold.b;
  const endA = STORY_END, nameEv = ev('end:name', 'end', BRAND.name || ' ', endA + .55), soonEv = ev('end:soon', 'end', BRAND.tagline || ' ', nameEv.at + .8);
  const DURATION = D(Math.max(nameEv.at + readTime(BRAND.name || ' '), soonEv.at + readTime(BRAND.tagline || ' ')) + .3);
  const beats = [...story, hold];
  events.forEach(e => { e.until = D(e.until); });
  const T: Timeline = {
    cut, aspect: cut.aspect, beats, story, hold, chapters, labelEvents, events, DURATION, STORY_END, warnings, ...(voice ? { voice } : {}),
    title: { at: tEv.at, read: readTime(tText), morphA, morphB, text: world.title, eyebrow, ...(headline ? { headline } : {}) },
    END: { a: endA, nameAt: nameEv.at, soonAt: soonEv.at },
    byId: (id: string) => { const c = beats.find(b => b.id === id); if (!c) throw new Error(`no beat ${id} in cut ${cut.name}`); return c; },
    clockAt: (t: number) => { if (t < story[0].a) return story[0]; for (let i = beats.length - 1; i >= 0; i--) if (t >= beats[i].a) return beats[i]; return story[0]; },
    chapterAt: (t: number) => { let k = 0; chapters.forEach((c, i) => { if (t >= c.at) k = i; }); return k; },
  };
  // item out-times: 'read' items fade with the caption, 'beat' at the beat's end, 'keep' with the last beat that keeps them
  beats.forEach(c => Object.entries(c.items).forEach(([id, it]) => {
    const u = it.def.until || 'read';
    it.out = u === 'read' ? c.readEnd + PACE.fade : c.b;
    if (u === 'keep' && c.next && c.next.items[id]?.carried) it.out = 1e9;
  }));
  // a kept item's end: the last beat in the chain
  beats.forEach(c => Object.entries(c.items).forEach(([id, it]) => {
    if (it.out < 1e9) return;
    let k: Clock | null = c; while (k && k.next && k.next.items[id]?.carried) k = k.next;
    const lastIt = k!.items[id]; const end = (lastIt.def.until || 'read') === 'read' ? k!.readEnd + PACE.fade : k!.b;
    let j: Clock | null = c; while (j && j !== k) { j.items[id].out = end; j = j.next; } k!.items[id].out = end;
  }));
  // every event's `until` is when it actually leaves: items at their out-time, captions at the end of their reading
  // hold, payloads at the end of their trip (QA checks each against its own need)
  events.forEach(e => {
    const c = e.beat ? beats.find(b => b.id === e.beat) : null;
    if (!c) return;
    if (e.kind === 'item') e.until = D(c.items[e.id].out);
    else if (e.kind === 'caption' || e.kind === 'sentence') e.until = D(c.readEnd);
    else if (e.kind === 'payload') e.until = D(c.handEnd);
  });
  return T;
}

/** a rough screen distance between two cameras (px at the frame edge), to skip moves that would not move */
export function camDistance(a: Cam, b: Cam) {
  const pts = [[0, 0], [FR.W, 0], [0, FR.H], [FR.W, FR.H], [FR.W / 2, FR.H / 2]];
  let m = 0;
  for (const p of pts) { const q = remap(a, b, p); m = Math.max(m, Math.hypot(q[0] - p[0], q[1] - p[1])); }
  return m;
}
/** where screen point p (under camera a) lands under camera b */
export function remap(a: Cam, b: Cam, p: number[]): [number, number] {
  const pa = isoP(a.f), pb = isoP(b.f);
  const X = [pa[0] + (p[0] - a.sx) / a.k, pa[1] + (p[1] - a.sy) / a.k];
  return [b.sx + b.k * (X[0] - pb[0]), b.sy + b.k * (X[1] - pb[1])];
}
const C30 = Math.cos(Math.PI / 6);
const isoP = (q: V3) => [(q[0] - q[1]) * C30, (q[0] + q[1]) / 2 - q[2]];
/** camera speed at the frame edge, px/s, between t and t + dt */
export function camSpeed(f: (t: number) => Cam, t: number, dt = 1 / 30) { return camDistance(f(t), f(t + dt)) / dt; }
export const clampT = clamp;
