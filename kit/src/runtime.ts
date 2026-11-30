/* The runtime: a topic mounts ONE world and its cuts, and the kit does the page contract (like the reels engine).
 *
 *   window.load({cut: 'long' | 'short' | 'x', palette: 'colour-light', fps: 30}) -> info (duration, chapters, beats,
 *       every scheduled text event, cues, the music plan, safe area ...). The cut fixes the aspect: long = 16:9,
 *       short (and its X trim) = 9:16.
 *   window.render(t) -> draws frame t (a pure function of t) and returns {texts, moving, marks, leaders, keep, cam} for qa.mjs: every
 *       text box with its id, colours and size, the declared moving regions, the meaning-carrying phenomenon marks with
 *       the colour they are drawn on, and the camera speed at the frame edge (px/s).
 *   window.timeline() -> the same info as load() (the static pacing QA reads it without rendering).
 *   window.camSpeedAt(t) -> px/s at the frame edge.
 *
 * Frame order: page, world (or a dive / surface between two levels), overlays, caption, hand-off payload, header,
 * chapter card, title card, end card. */
import { FR, setAspect, Aspect } from './frame';
import { clamp, seg, inOut, out3, smooth } from './ease';
import { setPalette, page, accent, mixHex } from './palette';
import { Cam, scr } from './cam';
import { REG, resetReg, resetIds, quiet, under } from './svg';
import { caption } from './caption';
import { payload } from './labels';
import { transit } from './bubble';
import { layoutHeader, header, titleCard, chapterCard, endCard } from './cards';
import { resetMeasure, plainTitle, scriptOf, INDIC } from './text';
import { buildTimeline, BeatDef, Clock, CutSpec, Timeline, View, camSpeed, CuePush, VoiceSpec } from './timeline';
import { PACE, readTime, typeRate, charsOf, WINDOWS, windowOf, VOICE_PACE } from './pacing';
import { capLayout } from './caption';

export type World = {
  slug: string;
  /** headline with one *payoff* word: "How a wind turbine makes *electricity*" */
  title: string;
  /** episode number for the long cut's title eyebrow ("HOW IT WORKS · 01") */
  number?: string;
  /** the beat library both cuts draw from; must include 'hold' (the captionless final hold) */
  beats: Record<string, BeatDef>;
  /** paint a view's world (all levels) */
  draw: (v: View, t: number) => string;
  /** after a cut's timeline is built (aspect and palette set): precompute physics keyed to its beats */
  setup?: (T: Timeline) => void;
};
export type Cuts = { long: CutSpec; short: CutSpec };

let W: World | null = null, CUTS: Cuts | null = null, TL: Timeline | null = null, CUES: any[] = [], INFO: any = null;
/** the headline on screen (the world's title, or its translation for a narrated language) and the language */
let TITLE = '', LANG: string | undefined;
/** the language of the cut being laid out: its narration's (hi, bn, te), or undefined with voice off. It is set
 *  before the timeline is built, so a world's shots (which take no arguments) can frame a narrated cut its own way;
 *  with voice off they never see anything but undefined, so English cuts are unchanged */
export const narratedLang = () => LANG;
const stage = () => document.getElementById('stage')!;

/** the X trim: the short cut without its xDrop beats */
function xCut(s: CutSpec): CutSpec {
  const drop = new Set(s.xDrop || []);
  return { ...s, name: 'x', target: WINDOWS.x, chapters: s.chapters.map(c => ({ ...c, beats: c.beats.filter(b => !drop.has(typeof b === 'string' ? b : b.id)) })).filter(c => c.beats.length) };
}
function cutFor(name: string): CutSpec {
  if (!CUTS) throw new Error('no cuts mounted');
  if (name === 'long') return CUTS.long;
  if (name === 'short') return CUTS.short;
  if (name === 'x') return xCut(CUTS.short);
  throw new Error(`unknown cut ${name} (long, short or x)`);
}
/** build, then add breathing room to reach the cut's minimum length (never shortening a hold below its reading time) */
function fitted(w: World, cut: CutSpec, voice: VoiceSpec | null = null): Timeline {
  let T = buildTimeline(w, cut, 0, voice);
  // the window is the house window for the cut and the language (pacing.ts WINDOWS / LANG_WINDOWS); a topic cannot
  // widen it, except by a publisher decision recorded in its topic.json `windows` (pacing.ts windowOf; QA reads the same
  // record). extraEach is a tail pad on every beat (voiced beats too), so this estimate holds with narration
  const tg = windowOf(cut.name, voice?.lang) || cut.target;
  if (tg && T.DURATION < tg[0]) {
    const n = T.story.filter(c => c.text).length || 1;
    let extra = Math.min(2, (tg[0] - T.DURATION + .8) / n);
    T = buildTimeline(w, cut, extra, voice);
    if (T.DURATION < tg[0] && extra < 2) { extra = Math.min(2, extra + (tg[0] - T.DURATION + .5) / n); T = buildTimeline(w, cut, extra, voice); }
    T.warnings.push(`added ${extra.toFixed(2)} s of reading room to each of ${n} beats to reach ${tg[0]} s`);
  }
  if (tg && cut.target && (cut.target[0] !== tg[0] || cut.target[1] !== tg[1])) T.warnings.push(`cut ${cut.name} sets target ${cut.target.join('-')} s: ignored, the window is ${tg.join('-')} s`);
  if (tg && (T.DURATION < tg[0] || T.DURATION > tg[1])) T.warnings.push(`duration ${T.DURATION.toFixed(1)} s is outside the target ${tg[0]}-${tg[1]} s: ${T.DURATION < tg[0] ? 'add a beat or chapter' : 'drop a beat or tighten captions'}`);
  return T;
}

function chapterLabel(T: Timeline, t: number) {
  const ev = T.labelEvents;
  let cur: string | null = null, prev: string | null = null, at = -1;
  for (const e of ev) { if (t >= e.at - .3) { prev = cur; cur = e.title; at = e.at; } }
  return { cur, prev, at };
}
function viewOf(c: Clock, t: number): View {
  const v = c.def.view(c, t);
  if (!v.cam) v.cam = c.cam(t);
  return v;
}

function frame(t: number): string {
  const w = W!, T = TL!, PG = page();
  const c = T.clockAt(t), r = viewOf(c, t);
  const endA = smooth(clamp((t - T.END.a) / .45));
  const card = T.chapters.map(ch => ch.card).find(cd => cd && t >= cd.a && t < cd.b + .05) || null;
  const cardA = card ? smooth(seg(t, card.a, card.a + .45)) * (1 - smooth(seg(t, card.out, card.b))) : 0;
  const titleA = 1 - smooth(seg(t, T.title.morphA, T.title.morphB));
  let s = `<rect width="${FR.W}" height="${FR.H}" fill="${PG.bg}"/>`;
  if (endA < 1) {
    s += under(Math.max(endA, cardA * .9, titleA * (FR.vertical ? .12 : .86)), () => {
      let o = '';
      let transiting = false;
      if (c.transiting(t) && c.prev) {
        const dv: any = typeof c.enter !== 'string' && ('dive' in c.enter ? c.enter.dive : c.enter.surface);
        const isDive = typeof c.enter !== 'string' && 'dive' in c.enter;
        const p = c.moveK(t), m = dv.m ?? 6;
        const c0 = dv.c0px ? dv.c0px() : dv.c0 ? [FR.W * dv.c0[0], FR.H * dv.c0[1]] : [FR.W * (FR.vertical ? .5 : .72), FR.H * (FR.vertical ? .36 : .42)];
        const pv = viewOf(c.prev, t);
        if (isDive) {
          const outer = pv, src = scr(outer.cam, dv.src);
          const inA: Cam = dv.inA ? dv.inA() : { k: outer.cam.k * m, f: dv.src, sx: c0[0], sy: c0[1] };
          o += quiet(() => transit({ p, src, r1: dv.r1, c0, r0: dv.r1 * m, inA, inB: r.cam, acc: accent(c.acc), clipTop: FR.header.y1 + 6 }, () => w.draw(outer, t), cc => w.draw({ ...r, cam: cc }, t)));
        } else {
          const outer = r, src = scr(outer.cam, dv.src);
          const inA: Cam = dv.inA ? dv.inA() : { k: outer.cam.k * m, f: dv.src, sx: c0[0], sy: c0[1] };
          const sp = 1 - p, und = sp < .12 ? 1 - sp / .12 : 0;
          o += quiet(() => transit({ p: Math.max(0, (sp - .12) / .88), src, r1: dv.r1, c0, r0: dv.r1 * m, inA, inB: pv.cam, acc: accent(c.acc), undraw: und, clipTop: FR.header.y1 + 6 }, () => w.draw(outer, t), cc => w.draw({ ...pv, cam: cc }, t)));
        }
        transiting = true;
      } else o += w.draw(r, t);
      if (!transiting && r.over) o += r.over;
      if (!transiting && r.overTop) o += r.overTop;
      if (c.text && r.cap && t >= c.capIn && t < c.capOut) {
        const vo = c.voice ? { voice: { sentences: c.voice.text, on: c.voice.on, end: c.voice.end[c.voice.end.length - 1] } } : {};
        o += caption({ id: 'cap:' + c.id, text: c.text, n: c.n, of: c.of, acc: accent(c.acc), place: r.cap, time: t, ...vo }, t - c.capIn, seg(t, c.readEnd, c.capOut)).svg;
      }
      if (c.hand && r.pay && !transiting && t >= c.handA - .12 && t < c.handOut) {
        const P = r.pay, k = c.handK(t), pt = pointOn(P.pts, k);
        const alpha = seg(t, c.handA - .1, c.handA + .1) * (1 - seg(t, c.handEnd, c.handOut));
        o += payload(c.hand.text, pt, k, accent(c.acc), t, { id: 'pay:' + c.id, alpha, dx: P.dx, dy: P.dy, anchor: P.anchor });
      }
      return o;
    });
    // header: the question (the title, after it glides up), the chapter label, the progress line
    const hk = seg(t, T.title.morphA, T.title.morphB);
    const prog = clamp((t - T.title.morphB) / Math.max(1, T.hold.a - T.title.morphB));
    s += under(endA, () => header(TITLE, chapterLabel(T, t), prog, accent(c.acc), hk, t, { fade: !!T.title.headline }));
    if (card) s += chapterCard(card.text, card.n, T.chapters.length, t, card.textAt, cardA);
    if (titleA > 0) s += titleCard(T.title.headline || TITLE, T.title.eyebrow, t, T.title.at, titleA, hk, { headline: !!T.title.headline, acc: accent(T.story[0].acc) });
  }
  s += endCard(t - T.END.a, T.END.nameAt - T.END.a, T.END.soonAt - T.END.a);
  return wrap(s);
}
function pointOn(pts: number[][], k: number) {
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let A = clamp(k) * L;
  for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (A <= l) { const f = A / (l || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; } A -= l; }
  return pts[pts.length - 1];
}
const wrap = (s: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FR.W} ${FR.H}" width="${FR.W}" height="${FR.H}">${s}</svg>`;

/** the camera of the frame at t (a dive counts as moving) */
function camAt(t: number): Cam & { transit?: boolean } {
  const c = TL!.clockAt(t);
  if (c.transiting(t)) return { ...c.cam(t), transit: true };
  return c.cam(t);
}
function speedAt(t: number) {
  const a = camAt(t), b = camAt(t + 1 / 30);
  if (a.transit || b.transit) return 9999;
  return camSpeed(camAt, t);
}

/* ---------- sound cues and the music plan, from the same timeline ---------- */
function buildCues(T: Timeline) {
  const out: { cue: string; at: number; n: number; gain: number; pan: number }[] = [];
  const push: CuePush = (cue, at, n = 0, gain = 1, pan = 0) => { if (at >= 0 && at < T.DURATION) out.push({ cue, at: +at.toFixed(4), n, gain, pan }); };
  push('reveal', T.title.morphA + .3 - 2.1, 0, .75);
  T.chapters.forEach((ch, i) => { if (ch.card) push('arrive', ch.card.textAt, 40 + i, .8); });
  // narration: no tick cue under speech (a voiced caption never types, and a label that lands while the voice
  // speaks arrives silently)
  const spans = T.story.filter(b => b.voice).flatMap(b => b.voice!.on.map((a, k) => [a - .15, b.voice!.end[k] + .15]));
  const speaking = (x: number) => spans.some(([a, b]) => x >= a && x <= b);
  T.story.forEach((b, i) => {
    const dive = typeof b.enter !== 'string';
    if (dive) { push('depart', b.a, 100 + i, .5); push('land', b.moveEnd, 100 + i, .4); }
    push('arrive', b.settleEnd + .05, i, .9);
    const pan = .3 * Math.sin(i * 1.7);
    if (b.text && !b.voice) {
      const rate = typeRate(b.text), L = capLayout(b.text);
      L.words.forEach((k, j) => push('tick', b.textAt + k / rate, i * 31 + j, .6, pan));
    }
    Object.values(b.items).forEach((it, j) => { if (!it.carried && !speaking(it.at)) push('tick', it.at, 500 + i * 7 + j, .5, -pan); });
    if (b.hand) { push('depart', b.handA, i, .8); push('land', b.handLand, i, .5); }
    b.def.cues?.(push, b);
  });
  push('complete', T.hold.settleEnd + .1, 99, .85);
  out.sort((x, y) => x.at - y.at);
  // >= 0.25 s between non-tick cues: in a clash the lower-priority cue goes (arrive > reveal > complete > depart > land)
  const PRI: Record<string, number> = { arrive: 5, reveal: 4, complete: 3, depart: 2, land: 1 };
  let last: any = null;
  for (const c of out) { if (c.cue === 'tick') continue; if (last && c.at - last.at < .25) { if ((PRI[c.cue] || 0) > (PRI[last.cue] || 0)) { last.drop = true; last = c; } else (c as any).drop = true; } else last = c; }
  return out.filter((c: any) => !c.drop);
}
/** the music bed's sections: the title, each chapter (its own progression and texture), the hold, the end card */
function musicPlan(T: Timeline, slug: string) {
  const sec: { a: number; b: number; kind: string; i: number }[] = [];
  sec.push({ a: 0, b: T.title.morphB, kind: 'title', i: 0 });
  T.chapters.forEach((ch, i) => sec.push({ a: i === 0 ? T.title.morphB : ch.at, b: i === T.chapters.length - 1 ? T.hold.a : (T.chapters[i + 1]?.at ?? T.hold.a), kind: /recap/i.test(ch.title) ? 'recap' : 'chapter', i: i + 1 }));
  sec.push({ a: T.hold.a, b: T.END.a, kind: 'hold', i: 90 });
  sec.push({ a: T.END.a, b: T.DURATION, kind: 'end', i: 91 });
  // where the words are: the bed ducks a little under typing, more under each non-tick cue
  const typing = T.story.filter(b => b.text && !b.voice).map(b => [b.textAt, b.typedAt + .2]);
  // narration: the bed ducks under every spoken sentence (bed.ts VOICE_DUCK)
  const voice = T.story.filter(b => b.voice).flatMap(b => b.voice!.on.map((a, k) => [a, b.voice!.end[k]]));
  // the bed rests (pads out, plucks only, about 8 s) under every chapter card and in one beat of most chapters: never the first
  // beat of the cut, never next to another rest, the middle beat of a chapter of two or more, and a one-beat chapter
  // only when it has no card and the beat before did not rest
  const rests: number[][] = [];
  T.chapters.forEach(ch => { if (ch.card) rests.push([ch.card.a, ch.card.b]); });
  let prevRest = false;
  T.chapters.forEach((ch, ci) => {
    const bs = T.story.filter(b => b.chapterIdx === ci && b.text);
    let pick: Clock | null = null;
    if (bs.length >= 2) pick = bs[Math.floor(bs.length / 2)];
    else if (bs.length === 1 && !ch.card && !prevRest) pick = bs[0];
    if (pick && pick === T.story[0]) pick = null;
    if (pick && pick.prev && rests.some(([a, b]) => Math.abs(b - pick!.a) < 2)) pick = null;
    if (pick) rests.push([pick.a + .5, Math.min(pick.readEnd, pick.a + 9)]);
    prevRest = !!pick && pick === bs[bs.length - 1];
  });
  return { slug, duration: T.DURATION, sections: sec.filter(s => s.b - s.a > .2), typing, rests: rests.sort((x, y) => x[0] - y[0]), ...(T.voice ? { voice } : {}) };
}

function infoOf(T: Timeline, cutName: string, palette: string) {
  return {
    slug: W!.slug, title: plainTitle(TITLE), cut: cutName, aspect: FR.aspect, duration: T.DURATION, width: FR.W, height: FR.H, palette,
    safe: FR.safe, minText: FR.minText, capBody: 13 * FR.TS, bg: page().bg, target: windowOf(cutName, LANG), xDrop: T.cut.xDrop || [],
    ...(T.voice ? { lang: T.voice.lang, voice: { lang: T.voice.lang, captionsOnly: !!T.voice.captionsOnly, script: scriptOf(TITLE + Object.values(T.voice.beats).map(b => b.text).join(' ')), gap: T.voice.gap ?? VOICE_PACE[PACE.name].gap, pad: T.voice.pad ?? VOICE_PACE[PACE.name].pad, titleEn: plainTitle(W!.title), ...(T.voice.headline ? { headlineEn: plainTitle(cutFor(cutName).headline || '') } : {}) } } : {}),
    pace: { ...PACE }, warnings: T.warnings,
    titleCard: { at: T.title.at, morphA: T.title.morphA, morphB: T.title.morphB, read: T.title.read, ...(T.title.headline ? { headline: T.title.headline } : {}) },
    chapters: T.chapters.map(c => ({ title: c.title, at: c.at, end: c.end, card: c.card || null })),
    beats: T.beats.map(b => ({
      n: b.n, id: b.id, chapter: b.chapter, acc: b.acc, text: b.text, hold: b.hold, a: b.a, b: b.b, M: b.M, moveEnd: b.moveEnd, settleEnd: b.settleEnd,
      revealEnd: b.revealEnd, capIn: b.capIn, textAt: b.textAt, typedAt: b.typedAt, readEnd: b.readEnd, capOut: b.capOut, read: readTime(b.text), chars: charsOf(b.text),
      kRatio: +b.kRatio.toFixed(3), camDist: Math.round(b.camDist), chapterIdx: b.chapterIdx,
      hand: b.hand ? { text: b.hand.text, a: b.handA, land: b.handLand, end: b.handEnd, out: b.handOut, travel: b.travel } : null, enter: typeof b.enter === 'string' ? b.enter : Object.keys(b.enter)[0],
      items: Object.entries(b.items).map(([id, it]) => ({ id, text: it.def.text, at: it.at, out: it.out, carried: it.carried, phase: it.def.phase || 'caption' })),
      push: b.pushAmt ? [b.pushA, b.pushB, b.pushAmt] : null,
      ...(b.voice ? { voice: { on: b.voice.on, end: b.voice.end, dur: b.voice.dur, text: b.voice.text, hash: b.voice.hash } } : {}),
      ...(b.def.say !== undefined ? { say: b.def.say } : {}),
    })),
    events: T.events, holds: [[T.hold.a, T.END.a], [T.END.a, T.DURATION]], end: T.END,
    cues: CUES, music: musicPlan(T, W!.slug),
  };
}

/** mount a topic: its world and its two cuts */
export function mount(world: World, cuts: Cuts) {
  W = world; CUTS = cuts;
  const w: any = window;
  w.load = async (o: { cut?: string; palette?: string; fps?: number; lang?: string; voice?: VoiceSpec | null } = {}) => {
    const cutName = o.cut || 'long', palette = o.palette || 'colour-light';
    let cut = cutFor(cutName);
    const voice = o.voice || null;
    if (o.lang && o.lang !== 'en' && !voice) throw new Error(`lang ${o.lang}: pass its narration (tools/voice.mjs builds it from the stored clips)`);
    if (voice && o.lang && voice.lang !== o.lang) throw new Error(`lang ${o.lang} but the narration is ${voice.lang}`);
    // a cut's own headline (the short cut's hook) is on screen too: a narrated language shows its translation, never
    // the English, and never drops it
    if (voice && cut.headline) {
      if (!voice.headline) throw new Error(`lang ${voice.lang}: cut ${cutName} has its own headline ("${plainTitle(cut.headline)}"): translate it (voice/${voice.lang}/translation.json headlines.${cutName})`);
      cut = { ...cut, headline: voice.headline };
    }
    LANG = voice ? voice.lang : undefined;
    TITLE = voice?.title || world.title;
    setAspect(cut.aspect as Aspect); setPalette(palette);
    document.documentElement.style.background = page().bg;
    const st = stage(); st.style.width = FR.W + 'px'; st.style.height = FR.H + 'px';
    const faces = ['400 50px "Instrument Serif"', 'italic 400 50px "Instrument Serif"', '500 20px "IBM Plex Mono"', '400 28px Inter', '500 28px Inter'];
    await Promise.all(faces.map(f => document.fonts.load(f)));
    // the script's Noto face, both of its subsets (the script and its Latin), before anything is measured
    if (voice) { const k = scriptOf(TITLE + ' ' + (voice.headline || '') + ' ' + Object.values(voice.beats).map(b => b.text).join(' ')); if (k) await document.fonts.load(`400 28px "${INDIC[k].face}"`, INDIC[k].sample); }
    await document.fonts.ready;
    resetMeasure();
    layoutHeader(TITLE);
    TL = fitted(TITLE === world.title ? world : { ...world, title: TITLE }, cut, voice);
    world.setup?.(TL);
    CUES = buildCues(TL);
    INFO = infoOf(TL, cutName, palette);
    w.DURATION = TL.DURATION; w.CUES = CUES;
    return INFO;
  };
  w.timeline = () => INFO;
  /** the world's own headline, with its *payoff* marks (what a translation starts from) */
  w.worldTitle = () => world.title;
  w.render = async (t: number) => {
    if (!TL) await w.load({});
    resetReg(); resetIds();
    stage().innerHTML = frame(t);
    return { texts: REG.texts.map(x => ({ ...x, x: +x.x.toFixed(1), y: +x.y.toFixed(1), w: +x.w.toFixed(1), h: +x.h.toFixed(1), op: +x.op.toFixed(2) })), moving: REG.moving.map(m => ({ ...m, x: +m.x.toFixed(1), y: +m.y.toFixed(1), w: +m.w.toFixed(1), h: +m.h.toFixed(1) })), marks: REG.marks.slice(), leaders: REG.leaders.map(l => ({ ...l, x0: +l.x0.toFixed(1), y0: +l.y0.toFixed(1), x1: +l.x1.toFixed(1), y1: +l.y1.toFixed(1) })), keep: REG.keep.map(m => ({ ...m, x: +m.x.toFixed(1), y: +m.y.toFixed(1), w: +m.w.toFixed(1), h: +m.h.toFixed(1) })), cam: +speedAt(t).toFixed(2),
      ...(REG.subs.length ? { subs: REG.subs.map(x => ({ ...x, x: +x.x.toFixed(1), y: +x.y.toFixed(1), w: +x.w.toFixed(1), h: +x.h.toFixed(1) })) } : {}) };
  };
  w.camSpeedAt = (t: number) => speedAt(t);
  w.frameSVG = (t: number) => { resetReg(); resetIds(); return frame(t); };
  // a live preview when the page is opened by hand (never under automation): ?cut=short&palette=mono-dark&t=12
  if (!navigator.webdriver && !new URLSearchParams(location.search).has('still')) {
    const q = new URLSearchParams(location.search);
    w.load({ cut: q.get('cut') || 'long', palette: q.get('palette') || 'colour-light' }).then(() => {
      const t0 = performance.now(), from = Number(q.get('t') || 0);
      const loop = () => { w.render((from + (performance.now() - t0) / 1000) % w.DURATION); requestAnimationFrame(loop); };
      loop();
    });
  }
}
export { mixHex, inOut, out3 };
