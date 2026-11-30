// node tools/qa.mjs <run dir>                 full QA of a made run (both cuts): timelines, every rendered frame, the MP4s
// node tools/qa.mjs --static <slug> [--cut long|short|x] [--palette <name>|<a,b,...>|all] [--every-frame] [--current]
//      static QA: no rendering needed (selftest, writing). By default: the topic's paperwork (rules.mjs: the lines
//      paperwork and paperwork-placeholders), then each cut
//      (long, short, and the X trim when the short has xDrop beats) in colour-light: the timeline checks and the layout
//      checks on sampled frames. --palette all (or a comma list) runs it in each palette and ends with one summary line
//      per palette. --every-frame adds, per cut, the full QA's frame checks on EVERY frame at the render frame rate,
//      straight from the page (no screenshots, no encoding), and frozen-stretches-approx (everyFrameQA).
// Exits 1 if any check fails. Writes qa.json and qa.txt into the run dir (full mode).
//
// Fails on: text outside the platform safe area; text overlapping text; a caption over a declared moving part; caption
// or label text below WCAG AA (4.5:1) against what it sits on; a phenomenon mark (a beam, a footprint ring, current)
// below 3:1 against what it is drawn on (WCAG 1.4.11); text below the aspect's minimum size; a black or empty frame;
// wrong dimensions, codec, audio or no faststart; a cut outside its window (long 4:40-5:20, short 2:00-2:50, X trim
// <= 2:20; or the window the publisher set for one topic in its topic.json `windows`, read from there); YouTube chapters that are not 0:00-first, >= 3, >= 10 s each; the pace (the cut's profile, kit/src/
// pacing.ts): any text shorter on screen than typing + its reading time (minHold + perWord x words, <= maxCps,
// counted from fully shown); a beat whose reading load (all its characters / time from its first text to the end
// of its reading) is over maxCps; a label arriving while the caption types or within itemGap of another; two texts
// appearing within 0.6 s; text appearing while the camera moves; a big change of scale done quickly; the long cut not
// clearly slower than the short (seconds per character >= 1.15x); a beat starting before the previous caption's hold
// ended; frozen stretches over 6 s outside the deliberate holds; loudness off -14 LUFS by more than 1 LU or true peak
// above -1 dBTP; a music bed that drones (20-120 Hz over 35 % of the energy) or never moves (RMS p5-p95 under 6 dB);
// a URL or handle in any text; glyphs the fonts lack; a leader line (a caption's or a label's) across another text; a
// caption leader's end dot within 16 px of a chip or tag (port-clear: it reads as the leader running into it); any
// text over a keep-clear box (a force arrow's head, K.keepClear); a label, plate or note arriving while a beat's action
// runs or within 1 s before it starts (K.action: the subject itself moving), so the viewer never gets two new things.
//
// QA versions and published topics: QA_VERSION (below) counts the rule sets; QA_SINCE names the version that added each
// newer check. make.mjs records the version a run was made under (run.json qaVersion) and ledger.mjs add records it on
// the day (ledger.json qaVersion; a day recorded before versions were kept is v1). A PUBLISHED topic is checked against
// the version it shipped with: a check added after it still runs and is printed (HELD), but it does not fail that
// topic, and the topic is never re-rendered to pass it (its MP4s went out as they are). Any NEW render (make.mjs, a new
// day or a narrated cut of an old topic) is held to the current version. qa.mjs --static and the selftest (--all) hold
// a published topic to its day's version; qa.mjs <run dir> holds a run to the version in its run.json, or, for a run
// made before versions were kept, to the version of the published day it is (same date and slug).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { args, chromium, openPage, readJSON, writeJSON, ffmpeg, probe, isFaststart, log, CUTS, X_LIMIT, KIT, WINDOWS, URL_RE, windowsFor, glyphCount, fileBase, FFMPEG, isMain, checkPalette, sceneDir } from './lib.mjs';
import { buildScene } from './build.mjs';
import { topicProblems, placeholderProblems } from './rules.mjs';
import { loudness, audioStats, BED_LIMITS, LOUD, LOUD_VOICE, VOICE_MIX } from './mix.mjs';
import { indicFonts, scriptOf } from './fonts.mjs';
import { decodeClip, tailQuiet, headQuiet, approvalState, norm, loadManifest, LEN_TOL, MIN_RAW_AFTER, TRIM } from './voice-lib.mjs';
import { parseSubs, cuesOf } from './subs.mjs';
import { readLedger } from './pick-palettes.mjs';

export const LIMITS = WINDOWS;
/** the min-size floor for Indic text, as a multiple of the frame's minText */
export const INDIC_MIN = 1.3;
/** the window a topic's cut is held to: the house window for its language (LIMITS for English; lib.mjs LANG_WINDOWS
 *  for a narrated language), or the one its topic.json records as the publisher's decision for that topic (lib.mjs
 *  windowsFor); never loosened here */
export function limitsOf(info, cut) { const W = windowsFor(info.slug, info.lang); return { lim: W[cut] || LIMITS[cut], note: W.notes[cut] || '' }; }
const PAL = JSON.parse(fs.readFileSync(path.join(KIT, 'palettes.json'), 'utf8'));
const words = s => s.trim().split(/\s+/).filter(Boolean).length, chars = s => glyphCount(s.replace(/\s+/g, ' ').trim());
/** the publisher's floor (2.5 s + 0.3 s per word, <= 12 chars/s), used where no profile is known */
export const FLOOR = { minHold: 2.5, perWord: .3, maxCps: 12, typeSecs: 1.4, typeMin: 60 };
/** reading seconds once a text is fully shown, for a pace profile (info.pace) */
export const readTime = (s, P = FLOOR) => (!s || !s.trim() ? 0 : Math.max(P.minHold + P.perWord * words(s), chars(s) / P.maxCps));
export const typeDur = (s, P = FLOOR) => chars(s) / Math.max(P.typeMin, chars(s) / P.typeSecs);
/** how long an event must stay on screen from its appearance, recomputed here from the profile (not trusted from the kit) */
export function needOf(e, info) {
  const P = info.pace || FLOOR, r = readTime(e.text, P);
  if (e.kind === 'caption') return typeDur(e.text, P) + r;
  if (e.kind === 'payload') { const b = info.beats.find(x => x.id === e.beat); return (b?.hand?.travel ?? 0) * .4 + r; }
  return r;
}
/** a narrated beat's reading hold (narration first): the caption's reading time as if typed, each sentence's from its
 *  own onset, and the voice's end + the tail pad, whichever is latest */
export function voiceHoldNeed(b, info) {
  const P = info.pace || FLOOR, v = b.voice, pad = info.voice?.pad ?? .6;
  return Math.max(b.textAt + typeDur(b.text, P) + readTime(b.text, P), ...v.text.map((x, k) => v.on[k] + readTime(x, P)), v.end[v.end.length - 1] + pad);
}
/** seconds of reading hold per caption character over the story beats (recaps left out): the long cut's must be >= 1.15x */
export function secsPerChar(info) {
  const recap = new Set(info.chapters.filter(c => /recap/i.test(c.title)).map(c => c.title));
  const bs = info.beats.filter(b => b.text && !recap.has(b.chapter));
  const n = bs.reduce((k, b) => k + b.chars, 0);
  return n ? bs.reduce((k, b) => k + (b.readEnd - b.textAt), 0) / n : 0;
}
/** the publisher asked for the horizontal cut to be SLOWER, not just longer: compare the two cuts of one topic */
export function paceRatioCheck(long, short, R) {
  const a = secsPerChar(long), b = secsPerChar(short), k = b ? a / b : 0;
  const mv = i => { const m = i.beats.filter(x => x.M > 0).map(x => x.M).sort((p, q) => p - q); return m.length ? m[Math.floor(m.length / 2)] : 0; };
  R.check('long-slower', k >= 1.15 && long.pace?.maxCps < short.pace?.maxCps, `long ${a.toFixed(3)} s/char vs short ${b.toFixed(3)} (x${k.toFixed(2)}, needs >= 1.15); reading ${long.pace?.maxCps} vs ${short.pace?.maxCps} chars/s; median camera move ${mv(long).toFixed(1)} vs ${mv(short).toFixed(1)} s`);
  return k;
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = h => { const [r, g, b] = hex(h).map(c => c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4)); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
/** the glyphs the committed font subsets carry (latin: U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA,
 *  U+02DC, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215); mono text also draws → and ≈ as paths */
const okGlyph = (c, mono) => { const u = c.codePointAt(0); return u <= 0xff || u === 0x131 || (u >= 0x152 && u <= 0x153) || u === 0x2bb || u === 0x2bc || u === 0x2c6 || u === 0x2da || u === 0x2dc || (u >= 0x2000 && u <= 0x206f) || u === 0x20ac || u === 0x2122 || u === 0x2191 || u === 0x2193 || u === 0x2212 || u === 0x2215 || (mono && (u === 0x2192 || u === 0x2248)); };

/** THE QA version. Bump it, and say what it added in QA_HISTORY and QA_SINCE, whenever a check is added or made
 *  stricter in a way an earlier, published day could fail */
export const QA_VERSION = 3;
export const QA_HISTORY = {
  1: 'the rules the first published day (2026-10-16, upside-down-car) shipped with: pacing, layout, contrast, files, leader-crosses-text, port-clear, label-on-mark, item-during-action',
  2: 'leaders that reach their plates (leader-reaches-text), real leaders (leader-length: no stub under 30 px, no anchor hidden under its own plate), no 9:16 caption anchor or labelled part under the platform UI (subject-in-ui)',
  3: 'no placeholder or pointer left in the paperwork (paperwork-placeholders, rules.mjs placeholderProblems: placeholder or example-domain sources, placeholder words in the post copy and on-screen text, the scaffold\'s captions, labels and script.md lines, script.md caption cells that are empty or point elsewhere); the pre-render frozen-stretches-approx (qa.mjs --static --every-frame, and make before rendering)',
};
/** the version that added each check; a check not listed has been there since v1 */
export const QA_SINCE = { 'leader-reaches-text': 2, 'leader-length': 2, 'subject-in-ui': 2, 'paperwork-placeholders': 3, 'frozen-stretches-approx': 3 };
/** the published day of a topic (ledger.json), or null; its qaVersion (v1 when the day predates versions) */
export function publishedDay(slug, ledger = readLedger()) {
  const d = (ledger.days || []).find(x => x.slug === slug);
  return d ? { ...d, qaVersion: Number.isInteger(d.qaVersion) ? d.qaVersion : 1 } : null;
}
/** the QA version a run is held to: its run.json's, else (a run made before versions were kept) the version of the
 *  published day it is (same date and slug), else the current one */
export function runVersion(meta, ledger = readLedger()) {
  if (meta && Number.isInteger(meta.qaVersion)) return meta.qaVersion;
  const d = meta && publishedDay(meta.slug, ledger);
  return d && d.date === meta.date ? d.qaVersion : QA_VERSION;
}

export class Report {
  constructor(name) { this.name = name; this.checks = []; this.version = QA_VERSION; }
  check(id, ok, detail = '', n = 0) { this.checks.push({ id, ok: !!ok, detail, n }); return ok; }
  /** hold this report to an older QA version (a published topic's): a failing check added after it is kept and
   *  printed as HELD, never a failure; why: the reason printed with it */
  holdTo(version, why = '') {
    this.version = version; this.why = why;
    this.checks.forEach(c => { if (!c.ok && (QA_SINCE[c.id] || 1) > version) c.held = QA_SINCE[c.id]; });
    return this;
  }
  get failures() { return this.checks.filter(c => !c.ok && !c.held); }
  get held() { return this.checks.filter(c => c.held); }
  /** the report; brief: only its first line and the checks that failed or are HELD (several palettes in one run) */
  text(brief = false) {
    const h = this.held.length ? `, ${this.held.length} HELD (newer than QA v${this.version}${this.why ? ': ' + this.why : ''})` : '';
    return [`${this.name}: ${this.failures.length ? this.failures.length + ' FAILED' : 'all passed'} (${this.checks.length} checks${h})`, ...this.checks.filter(c => !brief || !c.ok).map(c => `  ${c.held ? 'HELD' : c.ok ? 'ok  ' : 'FAIL'} ${c.id}${c.held ? ` (a QA v${c.held} check)` : ''}${c.detail ? ': ' + c.detail : ''}`)].join('\n');
  }
}
const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** checks on the timeline alone (no rendering): length, chapters, reading time, gaps, beat order, glyphs */
export function timelineChecks(info, R, cut, fonts = null) {
  const { lim, note } = limitsOf(info, cut), P = info.pace || FLOOR;
  R.check('duration', info.duration >= lim[0] && info.duration <= lim[1], `${fmt(info.duration)} (window ${fmt(lim[0])}-${fmt(lim[1])}${info.lang ? `, ${info.lang}` : ''}${note ? '; ' + note + ', topic.json' : ''})`);
  R.check('window', !info.target || (info.target[0] === lim[0] && info.target[1] === lim[1]), `kit window ${info.target ? info.target.join('-') : '-'} s = QA window ${lim.join('-')} s`);
  R.check('pace-profile', P.name === (cut === 'long' ? 'long' : 'short') && P.maxCps <= 12 && P.minHold >= 2.5 && P.perWord >= .3, `${P.name}: ${P.maxCps} chars/s, ${P.minHold} s + ${P.perWord} s/word, settle ${P.settle} s, breath ${P.breath} / ${P.breathAfter} s`);
  if (cut === 'long') {
    const ch = info.chapters, bad = ch.filter((c, i) => (ch[i + 1] ? ch[i + 1].at : info.duration) - (i === 0 ? 0 : c.at) < 10);
    R.check('chapters', ch.length >= 3 && !bad.length, `${ch.length} chapters${bad.length ? '; under 10 s: ' + bad.map(c => c.title).join(', ') : ''}`);
  }
  const ev = info.events.slice().sort((a, b) => a.at - b.at);
  const short = ev.filter(e => e.until - e.at < needOf(e, info) - .05);
  R.check('reading-time', !short.length, short.length ? short.slice(0, 4).map(e => `${e.id} up ${(e.until - e.at).toFixed(2)} s < ${needOf(e, info).toFixed(2)} s`).join('; ') : `${ev.length} texts, each up for its typing + reading time`);
  const caps = info.beats.filter(b => b.text);
  const capShort = caps.filter(b => !b.voice && (b.readEnd - b.typedAt < readTime(b.text, P) - .01 || b.typedAt - b.textAt < typeDur(b.text, P) - .01));
  R.check('caption-hold', !capShort.length, capShort.length ? capShort.map(b => `${b.id} ${(b.readEnd - b.typedAt).toFixed(1)} s after typing < ${readTime(b.text, P).toFixed(1)}`).join('; ') : `${caps.filter(b => !b.voice).length} captions held >= ${P.minHold} s + ${P.perWord} s/word and <= ${P.maxCps} chars/s, counted from fully typed${caps.some(b => b.voice) ? ` (the ${caps.filter(b => b.voice).length} narrated ones: voice-hold)` : ''}`);
  // the reading load of a beat: everything it puts up to read, from its first text to the end of its reading hold
  // (with and without the header's chapter label: the heavier of the two counts)
  const loads = caps.map(b => {
    const all = ev.filter(e => e.beat === b.id && ['caption', 'item', 'chapter', 'payload'].includes(e.kind) && e.at <= b.readEnd + 1e-6);
    return [all, all.filter(e => e.kind !== 'chapter')].map(mine => {
      const a0 = Math.min(...mine.map(e => e.at)), n = mine.reduce((k, e) => k + glyphCount(e.text), 0);
      return { id: b.id, cps: n / Math.max(.1, b.readEnd - a0), n, s: b.readEnd - a0, items: mine.length };
    }).sort((x, y) => y.cps - x.cps)[0];
  });
  const heavy = loads.filter(l => l.cps > P.maxCps + .05), worst = loads.slice().sort((x, y) => y.cps - x.cps)[0];
  R.check('beat-reading-load', !heavy.length, heavy.length ? heavy.slice(0, 4).map(l => `${l.id} ${l.n} chars in ${l.s.toFixed(1)} s = ${l.cps.toFixed(1)} chars/s`).join('; ') : `every beat <= ${P.maxCps} chars/s of everything on screen (heaviest ${worst ? `${worst.id} ${worst.cps.toFixed(1)}` : '-'})`);
  // labels never arrive while the caption types, and come one at a time
  const early = [];
  caps.forEach(b => {
    const its = b.items.filter(i => !i.carried).sort((x, y) => x.at - y.at);
    its.forEach((i, k) => {
      if (i.phase !== 'reveal' && i.at < b.typedAt + P.itemDelay - .01) early.push(`${b.id}/${i.id} ${(i.at - b.typedAt).toFixed(2)} s after typing`);
      if (k && i.at - its[k - 1].at < P.itemGap - .01) early.push(`${b.id}/${i.id} ${(i.at - its[k - 1].at).toFixed(2)} s after ${its[k - 1].id}`);
    });
  });
  R.check('item-spacing', !early.length, early.slice(0, 4).join('; ') || `labels wait ${P.itemDelay} s after the caption is typed and come >= ${P.itemGap} s apart`);
  const close = []; for (let i = 1; i < ev.length; i++) if (ev[i].at - ev[i - 1].at < P.textGap - 1e-6) close.push(`${ev[i - 1].id} ${ev[i - 1].at.toFixed(2)} / ${ev[i].id} ${ev[i].at.toFixed(2)}`);
  R.check('text-gap', !close.length, close.length ? close.slice(0, 4).join('; ') : `${ev.length} appearances, all >= ${P.textGap} s apart`);
  const quick = info.beats.filter(b => b.M > 0 && (b.enter !== 'glide' || b.kRatio > P.bigScale) && b.M < P.bigMove - 1e-6);
  R.check('big-moves', !quick.length, quick.map(b => `${b.id} x${b.kRatio} in ${b.M} s`).join('; ') || `every dive and every scale change over x${P.bigScale} takes >= ${P.bigMove} s`);
  const urls = ev.filter(e => URL_RE.test(e.text));
  R.check('no-url', !urls.length, urls.map(e => `${e.id}: "${e.text}"`).slice(0, 3).join('; ') || 'no text on screen looks like a web address or a handle');
  const order = []; for (let i = 1; i < info.beats.length; i++) { const p = info.beats[i - 1], b = info.beats[i]; if (b.a < p.capOut - 1e-6 || b.a < p.b - 1e-6) order.push(`${b.id} starts ${b.a.toFixed(2)} before ${p.id} ends ${Math.max(p.capOut, p.b).toFixed(2)}`); }
  R.check('beat-order', !order.length, order.join('; ') || 'each beat starts after the previous caption hold and hand-off');
  const glyphs = new Set(), dotted = [];
  ev.forEach(e => {
    // an Indic text (a narrated caption, its sentences, the headline) is drawn in its script's Noto face: every
    // character must be in that face's subsets, and HarfBuzz must shape it without a dotted circle (U+25CC)
    const sc = scriptOf(e.text);
    if (sc) {
      if (!fonts) { glyphs.add(`${e.id}: Indic text, but the font check was not loaded`); return; }
      const r = fonts.check(e.text, sc);
      r.missing.forEach(c => glyphs.add(`${c} (U+${c.codePointAt(0).toString(16)}) in ${e.id} (${sc})`));
      if (r.dotted) dotted.push(`${e.id}: ${r.dotted}`);
      return;
    }
    [...e.text].forEach(c => { if (!okGlyph(c, e.kind !== 'caption' && e.kind !== 'title' && e.kind !== 'card')) glyphs.add(`${c} (U+${c.codePointAt(0).toString(16)}) in ${e.id}`); });
  });
  R.check('glyphs', !glyphs.size, [...glyphs].slice(0, 5).join('; ') || `every character is in the committed fonts${info.voice ? ` (${info.voice.script} from the subsets' character maps)` : ''}`);
  if (info.voice) R.check('no-dotted-circle', !dotted.length, dotted.slice(0, 5).join('; ') || `0 dotted circles (U+25CC) after HarfBuzz shaping of every ${info.voice.script} text`);
  if (info.voice) voiceChecks(info, R);
  (info.warnings || []).forEach(w => R.check('kit-warning', !/outside the target/.test(w), w));
}

/** the narration on the timeline: every caption voiced, each clip inside its beat, no two clips overlapping, every
 *  onset on a frame, every beat held for its voice (narration first) */
export function voiceChecks(info, R) {
  if (info.voice.captionsOnly) { R.check('voice', true, `captions only in ${info.lang}: no narration`); return; }
  const caps = info.beats.filter(b => b.text), unvoiced = caps.filter(b => !b.voice || !b.voice.on.length);
  R.check('voice-every-caption', !unvoiced.length, unvoiced.map(b => b.id).join(', ') || `${caps.length} captions, each narrated (${caps.reduce((n, b) => n + (b.voice?.on.length || 0), 0)} sentences)`);
  const outside = [], all = [], offgrid = [], text = [];
  caps.filter(b => b.voice).forEach(b => {
    b.voice.on.forEach((a, k) => {
      const e = b.voice.end[k];
      if (a < b.textAt - 1e-6 || e > b.readEnd + 1e-6 || a < b.a || e > b.b) outside.push(`${b.id}#${k + 1} ${a.toFixed(2)}-${e.toFixed(2)} outside ${b.textAt.toFixed(2)}-${b.readEnd.toFixed(2)}`);
      if (Math.abs(a * 30 - Math.round(a * 30)) > .03) offgrid.push(`${b.id}#${k + 1} at ${a} s`);
      all.push({ id: `${b.id}#${k + 1}`, a, e });
    });
    if (norm(b.voice.text.join(' ')) !== norm(b.text)) text.push(b.id);
  });
  R.check('voice-clips-in-beat', !outside.length, outside.slice(0, 4).join('; ') || `${all.length} clips, each inside its beat (from the caption's onset to its reading end)`);
  all.sort((x, y) => x.a - y.a);
  const over = []; for (let i = 1; i < all.length; i++) if (all[i].a < all[i - 1].e - 1e-6) over.push(`${all[i - 1].id} ends ${all[i - 1].e.toFixed(3)} after ${all[i].id} starts ${all[i].a.toFixed(3)}`);
  R.check('voice-no-overlap', !over.length, over.slice(0, 4).join('; ') || `no two clips overlap (shortest pause ${all.length > 1 ? Math.min(...all.slice(1).map((c, i) => c.a - all[i].e)).toFixed(2) : '-'} s)`);
  R.check('voice-frame-aligned', !offgrid.length, offgrid.slice(0, 4).join('; ') || 'every voice onset sits on a frame (round(t x 30))');
  R.check('voice-caption-text', !text.length, text.join(', ') || 'each caption is exactly its spoken sentences');
  const short = caps.filter(b => b.voice && b.readEnd < voiceHoldNeed(b, info) - .01);
  R.check('voice-hold', !short.length, short.map(b => `${b.id} ends ${b.readEnd.toFixed(2)} < ${voiceHoldNeed(b, info).toFixed(2)}`).join('; ') || 'every narrated beat holds its reading time, each sentence its own, and the voice + its tail pad');
}
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** a colour seen at opacity op over bg */
export const over = (fg, bg, op) => '#' + hx(fg).map((v, i) => Math.round(hx(bg)[i] + (v - hx(bg)[i]) * Math.min(1, op)).toString(16).padStart(2, '0')).join('');
/** does the segment (x0,y0)-(x1,y1) pass through the inside of box b (shrunk by `inset` px)? (Liang-Barsky clip) */
export function segHitsBox(x0, y0, x1, y1, b, inset = 3) {
  const bx0 = b.x + inset, by0 = b.y + inset, bx1 = b.x + b.w - inset, by1 = b.y + b.h - inset;
  if (bx1 <= bx0 || by1 <= by0) return false;
  let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - bx0], [dx, bx1 - x0], [-dy, y0 - by0], [dy, by1 - y0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-6;
}
/** a leader shorter than this (px) is a stub: its plate sits on the subject it names */
export const MIN_LEADER = 30;
/** distance from a point to a box (0 inside) */
const boxGap = (x, y, b) => Math.hypot(Math.max(b.x - x, 0, x - (b.x + b.w)), Math.max(b.y - y, 0, y - (b.y + b.h)));
/** the scheduled event a registered text belongs to at time t (ids such as 'chip' recur beat after beat) */
function eventOf(info, id, t) {
  const ix = info._evIx || (info._evIx = info.events.reduce((m, e) => ((m[e.id] = m[e.id] || []).push(e), m), {}));
  let best = null; for (const e of ix[id] || []) if (e.at <= t + .05 && t <= e.until + .5 && (!best || e.at > best.at)) best = e;
  return best;
}
/** the phase of an item (reveal-phase items come with the phenomenon, before the caption) */
function phaseOf(info, e) { const b = info.beats.find(x => x.id === e.beat); return b?.items?.find(i => i.id === e.id)?.phase || 'caption'; }
/** text kinds that a beat's action must not share the screen with as they arrive: labels, plates, notes, and claim
 *  chips and tags too (a REPORTED chip popping in mid-hop is a second new thing to read); reveal-phase items, which
 *  come with the phenomenon before the caption, are exempt (phaseOf) */
const ACTION_SHY = new Set(['label', 'qty', 'note', 'tag', 'chip']);
/** px between a caption leader's end dot and any chip or tag (port-clear) */
const PORT_CLEAR = 16;
/** checks on one frame's registry: safe area, overlap, caption vs moving parts, contrast, min size, mark contrast,
 *  leaders across text, text over keep-clear boxes, labels arriving during an action */
function frameChecks(texts, moving, info, acc, t, marks = [], leaders = [], keep = []) {
  const S = info.safe, bg = info.bg, tol = 1.5;
  const bad = (k, m) => { (acc[k] = acc[k] || []).length < 6 && acc[k].push(`${fmt(t)} ${m}`); acc['#' + k] = (acc['#' + k] || 0) + 1; };
  texts.forEach(x => {
    if (x.x < S.x0 - tol || x.y < S.y0 - tol || x.x + x.w > S.x1 + tol || x.y + x.h > S.y1 + tol) bad('safe-area', `${x.id} [${x.x.toFixed(0)},${x.y.toFixed(0)},${(x.x + x.w).toFixed(0)},${(x.y + x.h).toFixed(0)}]`);
    // Indic text (captions and headlines of a narrated cut): its vowel signs, nukta and halant conjuncts are the
    // smallest marks on screen, so its floor is INDIC_MIN x the frame's (34 px on 9:16, 29 px on 16:9)
    const floor = scriptOf(x.text || '') ? info.minText * INDIC_MIN : info.minText;
    if (x.size < floor - .05) bad('min-size', `${x.id} ${x.size.toFixed(1)} px < ${+floor.toFixed(1)}${floor !== info.minText ? ' (Indic)' : ''}`);
    const c = contrast(x.fg, x.bg || bg); if (c < 4.5) bad('contrast', `${x.id} ${c.toFixed(2)}:1 (${x.fg} on ${x.bg || bg})`);
  });
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j], ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 2 && iy > 2) bad('overlap', `${a.id} x ${b.id}`);
  }
  // non-text contrast: a meaning-carrying mark keeps 3:1 against what it is drawn on, after its opacity
  marks.forEach(m => { if (!/^#[0-9a-f]{6}$/i.test(m.fg) || !/^#[0-9a-f]{6}$/i.test(m.bg)) return; const c = contrast(over(m.fg, m.bg, m.op), m.bg); if (c < 3 - 1e-6) bad('mark-contrast', `${m.id} ${c.toFixed(2)}:1 (${m.fg} at ${m.op} on ${m.bg})`); });
  texts.filter(x => x.kind === 'caption').forEach(c => moving.forEach(m => {
    const ix = Math.min(c.x + c.w, m.x + m.w) - Math.max(c.x, m.x), iy = Math.min(c.y + c.h, m.y + m.h) - Math.max(c.y, m.y);
    if (ix > 0 && iy > 0 && ix * iy > .04 * c.w * c.h) bad('caption-on-moving', `${c.id} over ${m.kind} (${Math.round(100 * ix * iy / (c.w * c.h))} %)`);
  }));
  // a leader line never strikes through another text (its own plate is where it ends). A magnifier bubble's zoom-cone
  // tangents register as 'cone:<chip id>' leaders: held to the same rule against every label, plate and chip, the
  // bubble's own chip on its rim included (a tangent running under it reads as a leader into it), but not against the
  // caption and the hand-off payload, which the kit draws above every layer (the cone passes behind them)
  const ABOVE_ALL = new Set(['caption', 'payload']);
  leaders.forEach(l => {
    const cone = l.id.startsWith('cone:'), owner = cone ? null : l.id;
    texts.forEach(x => { if (x.id !== owner && !(cone && ABOVE_ALL.has(x.kind)) && segHitsBox(l.x0, l.y0, l.x1, l.y1, x)) bad('leader-crosses-text', `${l.id}'s ${cone ? 'zoom cone' : 'leader'} through ${x.id}`); });
  });
  // a caption leader's end dots (on its subject, and its port on the plate) keep PORT_CLEAR px clear of every chip and
  // tag: a dot right above a chip reads as the leader running into it, though no line crosses the chip
  const dotR = 2.6 * (info.capBody || 13) / 13;   // the kit's leader dot (caption.ts: 2.6 x TS)
  leaders.filter(l => l.id.startsWith('cap:')).forEach(l => [[l.x0, l.y0], [l.x1, l.y1]].forEach(([px, py]) => texts.forEach(x => {
    if (x.kind !== 'chip' && x.kind !== 'tag') return;
    const gap = Math.hypot(Math.max(x.x - px, 0, px - x.x - x.w), Math.max(x.y - py, 0, py - x.y - x.h)) - dotR;
    if (gap < PORT_CLEAR) bad('port-clear', `${l.id}'s end dot ${Math.max(0, gap).toFixed(0)} px from ${x.id}`);
  })));
  // a caption or label leader runs from its subject all the way to its own text: it reaches the plate (a hairline
  // aimed where a clamped plate would have been reaches nothing), it is a real line (a plate sitting on its own subject
  // leaves a stub or a dot), and on a phone the part it names is not under the platform's buttons or captions (9:16
  // text-safe area). A leader withdrawing from a subject that has left (part) is held to the first rule only
  leaders.forEach(l => {
    const own = texts.find(x => x.id === l.id); if (!own) return;
    const len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0), gap = boxGap(l.x1, l.y1, own);
    if (gap > 8) bad('leader-reaches-text', `${l.id}'s leader ends ${gap.toFixed(0)} px from its text`);
    if (l.part) return;
    // a leader that starts under its own plate draws nothing the viewer can follow (the anchor hides behind the text)
    if (boxGap(l.x0, l.y0, own) < 2) bad('leader-length', `${l.id}'s leader starts under its own plate, at (${l.x0.toFixed(0)}, ${l.y0.toFixed(0)})`);
    else if (len < MIN_LEADER) bad('leader-length', `${l.id}'s leader is ${len.toFixed(0)} px (< ${MIN_LEADER}): its plate sits on its subject`);
    if (info.aspect === '9x16' && (l.x0 > S.x1 + tol || l.y0 > S.y1 + tol || l.y0 < S.y0 - tol)) bad('subject-in-ui', `${l.id} names a point at (${l.x0.toFixed(0)}, ${l.y0.toFixed(0)}), under the platform UI`);
  });
  // no text sits on a keep-clear box (a force arrow's head: the arrow must read as an arrow)
  keep.forEach(k => texts.forEach(x => {
    const ix = Math.min(x.x + x.w, k.x + k.w) - Math.max(x.x, k.x), iy = Math.min(x.y + x.h, k.y + k.h) - Math.max(x.y, k.y);
    if (ix > 1 && iy > 1) bad('label-on-mark', `${x.id} covers ${k.kind}`);
  }));
  // one new thing at a time: no label, plate or note arrives while the beat's action runs, nor within 1 s before it
  if (moving.some(m => m.action)) texts.filter(x => ACTION_SHY.has(x.kind)).forEach(x => {
    const e = eventOf(info, x.id, t);
    if (e && e.kind === 'item' && t - e.at >= -.05 && t - e.at <= 1.0 && phaseOf(info, e) !== 'reveal') bad('item-during-action', `${x.id} (${e.beat}) appeared at ${fmt(e.at)} with ${moving.filter(m => m.action).map(m => m.kind).join(', ')} moving`);
  });
}
function flush(acc, R, what) {
  for (const k of ['safe-area', 'overlap', 'caption-on-moving', 'contrast', 'mark-contrast', 'min-size', 'leader-crosses-text', 'port-clear', 'leader-reaches-text', 'leader-length', 'subject-in-ui', 'label-on-mark', 'item-during-action']) R.check(k, !acc['#' + k], acc['#' + k] ? `${acc['#' + k]} ${what}: ${acc[k].join('; ')}` : `clean on every ${what.replace(/s$/, '')}`);
}

/** checks across the two cuts of one topic: the long cut is clearly slower than the short */
export function crossQA(long, short) {
  const R = new Report(`${long.slug} long vs short`);
  paceRatioCheck(long, short, R);
  return R;
}
/** static QA of one cut in a page: timeline checks, the camera at every text appearance, layout at sampled moments */
export async function staticQA(page, info, cut) {
  const R = new Report(`${info.slug}${info.lang ? ' ' + info.lang : ''} ${cut} (${info.aspect}, ${info.palette}) static`);
  timelineChecks(info, R, cut, info.voice ? await indicFonts() : null);
  const moving = [];
  for (const e of info.events) {
    const s = Math.max(await page.evaluate(t => window.camSpeedAt(t), e.at), await page.evaluate(t => window.camSpeedAt(t), Math.max(0, e.at - .2)));
    if (s > info.pace.speedEps) moving.push(`${e.id} at ${e.at.toFixed(2)} (${s >= 9999 ? 'dive' : s.toFixed(1) + ' px/s'})`);
  }
  R.check('camera-settled', !moving.length, moving.slice(0, 5).join('; ') || `camera at rest (< ${info.pace.speedEps} px/s) at all ${info.events.length} text appearances`);
  const times = new Set();
  info.events.forEach(e => { times.add(+(e.at + .25).toFixed(2)); times.add(+((e.at + e.until) / 2).toFixed(2)); times.add(+(Math.min(e.until, info.duration) - .2).toFixed(2)); });
  // the second after a label arrives: no action may start in it (item-during-action)
  info.events.filter(e => e.kind === 'item').forEach(e => [.6, .95].forEach(d => times.add(+(e.at + d).toFixed(2))));
  info.beats.forEach(b => { if (b.hand) { times.add(+(b.hand.a + .5).toFixed(2)); times.add(+(b.hand.land).toFixed(2)); } });
  // scene text drawn by the world during a camera move or the captionless hold has no event of its own: sample those too
  info.beats.forEach(b => { if (b.M > 0) [.35, .7].forEach(k => times.add(+(b.a + b.M * k).toFixed(2))); if (b.hold) [b.a + .5, (b.a + b.b) / 2, b.b - .3].forEach(x => times.add(+x.toFixed(2))); });
  await layoutQA(page, info, [...times], null, R);
  return R;
}
/** the layout checks (safe area, overlap, caption on moving parts, contrast, size) on frames at the given times */
export async function layoutQA(page, info, times, name, into) {
  const R = into || new Report(name || `${info.slug} layout`), acc = {};
  for (const t of times.slice().sort((a, b) => a - b)) { const r = await page.evaluate(t2 => window.render(t2), t); frameChecks(r.texts, r.moving, info, acc, t, r.marks || [], r.leaders || [], r.keep || []); }
  flush(acc, R, `${times.length} sampled frames`);
  return R;
}

/* ---------- every frame, before rendering ---------- */
/** the frozen threshold (s): the encoded check runs ffmpeg freezedetect with d=FROZEN_SECS on the MP4 (fileQA), and the
 *  pre-render approximation (frozenRuns) uses the same */
export const FROZEN_SECS = 6;
/** a still stretch [a, b] (s) is deliberate when it lies inside one of the cut's holds (info.holds: the captionless final
 *  hold, the end card), give or take 0.5 s; nothing else is exempt (the title and the chapter cards are not). The rule
 *  the encoded check and the approximation share */
export const inHold = (a, b, holds = []) => holds.some(([h0, h1]) => a >= h0 - .5 && b <= h1 + .5);
/** the header's progress line (kit/src/cards.ts header(): a track, then a fill at the same x and y, both `height="4"
 *  rx="2"`): it grows a fifth of a pixel a frame, far under what freezedetect sees, so the fill's width is left out of a
 *  frame's key (replace a match with '$1$4'). Only that pair matches: a bar the world draws (a gauge, a level) that
 *  changes only its width still counts as a change. Selftest checks that a story frame has exactly one such pair */
export const PROGRESS_RE = /(<rect x="([\d.-]+)" y="([\d.-]+)" width="[\d.]+" height="4" rx="2" fill="[^"]*" opacity="[\d.]+"\/><rect x="\2" y="\3" width=")[\d.]+(" height="4" rx="2")/g;
/** the stretches of a cut where the drawn frame repeats exactly for FROZEN_SECS or more, outside the holds: keys holds
 *  one key per frame from frame t0 x fps on; each stretch runs from its first frame to the first frame that differs (as
 *  freezedetect reports one), or to the end of the cut */
export function frozenRuns(keys, fps, info, t0 = 0) {
  const out = [];
  for (let i = 0; i < keys.length;) {
    let j = i; while (j + 1 < keys.length && keys[j + 1] === keys[i]) j++;
    if ((j - i) / fps >= FROZEN_SECS - 1e-9) { const a = t0 + i / fps, b = j + 1 < keys.length ? t0 + (j + 1) / fps : Math.min(info.duration, t0 + keys.length / fps); if (!inHold(a, b, info.holds)) out.push([a, b]); }
    i = j + 1;
  }
  return out;
}
/** in the page, once: keep the SVG that window.render(t) writes into the stage (the page still draws it as before) and
 *  key it with a 53-bit hash (cyrb53), the progress line's fill width left out (PROGRESS_RE, passed as its source) */
function frameHook(progress) {
  if (window.__qaKey) return;
  const st = document.getElementById('stage'), d = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML'), re = new RegExp(progress, 'g');
  let last = '';
  Object.defineProperty(st, 'innerHTML', { configurable: true, get() { return d.get.call(this); }, set(v) { last = v; d.set.call(this, v); } });
  window.__qaKey = () => {
    const s = last.replace(re, '$1$4');
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  };
}
/** in the page: frames a .. a+n-1 at fps, each its registry (as frameChecks takes it) and its key */
async function frameBatch([a, n, fps]) {
  const out = [];
  for (let i = a; i < a + n; i++) { const r = await window.render(i / fps); out.push([r.texts, r.moving, r.marks || [], r.leaders || [], r.keep || [], window.__qaKey(), r.cam]); }
  return out;
}
/** the frame checks the full QA applies to a rendered run (frameChecks, and the measured reading time, text gaps and
 *  camera at each appearance), on EVERY frame of a cut at the render frame rate (frames.mjs: t = i / fps), straight
 *  from the page: window.render(t) and its registry, no screenshots, no encoding; so a problem that lasts a fraction of
 *  a second shows before rendering. Plus frozen-stretches-approx, the pre-render approximation of the encoded frozen
 *  check: it sees only a frame that repeats EXACTLY (the SVG render(t) draws, the progress line aside), not a picture
 *  that changes too little to see; the exact check runs on the MP4. o.fps (default 30), o.from / o.to (s, default the
 *  whole cut). The report's name carries the frame count and the time it took */
export async function everyFrameQA(page, info, cut, o = {}) {
  const fps = Number(o.fps || 30), t0 = Date.now(), B = 150, N = Math.round(info.duration * fps);
  const from = Math.max(0, Math.round(Number(o.from || 0) * fps)), to = Math.min(N, o.to != null ? Math.round(Number(o.to) * fps) : N);
  await page.evaluate(frameHook, PROGRESS_RE.source);
  const acc = {}, keys = [], M = textRuns(info, fps), batch = a => page.evaluate(frameBatch, [a, Math.min(B, to - a), fps]);
  // the page renders the next batch while this side checks the last one. Each frame gets the data frames.json keeps for
  // the full QA (frames.mjs: the size to 0.1 px), so the two agree; the text stays in only for the Indic size floor
  let next = from < to ? batch(from) : null;
  for (let a = from; a < to; a += B) {
    const rs = await next; next = a + B < to ? batch(a + B) : null;
    rs.forEach(([tx, mv, mk, ld, kp, key, cam], k) => { tx.forEach(x => { x.size = +x.size.toFixed(1); }); frameChecks(tx, mv, info, acc, (a + k) / fps, mk, ld, kp); M.add(a + k, cam, tx); keys.push(key); });
  }
  const secs = (Date.now() - t0) / 1000, n = to - from;
  const R = new Report(`${info.slug}${info.lang ? ' ' + info.lang : ''} ${cut} (${info.aspect}, ${info.palette}) every frame (${n} at ${fps} fps${n < N ? `, ${fmt(from / fps)}-${fmt(to / fps)}` : ''}, ${secs.toFixed(1)} s)`);
  R.frames = n; R.seconds = secs;
  flush(acc, R, 'frames');
  M.check(R, to, from > 0 ? from : null);
  const fz = frozenRuns(keys, fps, info, from / fps);
  R.check('frozen-stretches-approx', !fz.length, fz.length
    ? `pre-render approximation: the drawn frame repeats unchanged for ${FROZEN_SECS} s or more at ${fz.map(([a, b]) => `${fmt(a)}-${fmt(b)} (${(b - a).toFixed(1)} s)`).join(', ')}; the MP4's frozen-stretches check will fail there: keep something moving`
    : `no stretch of ${FROZEN_SECS} s or more where the drawn frame repeats unchanged, outside the final hold and the end card (pre-render approximation: it sees only an exact repeat; frozen-stretches, on the MP4 after make, is the exact check)`);
  return R;
}
/** the topic's paperwork (rules.mjs topicProblems) as two check lines: `paperwork` (sources, the trend of a series topic,
 *  the post copy, kit-only imports) and `paperwork-placeholders` (QA v3, rules.mjs placeholderProblems: no placeholder
 *  or pointer left in topic.json, script.md or world.ts), so a published day held to v2 sees the second as HELD */
export function paperworkQA(slug, dir = sceneDir(slug)) {
  const R = new Report(`${slug} topic`), P = topicProblems(dir, { placeholders: false }), Q = placeholderProblems(dir);
  R.check('paperwork', !P.length, P.length ? `${P.length} problem(s): ${P.join('; ')}` : 'sources, trend, post copy and imports are ready (rules.mjs)');
  R.check('paperwork-placeholders', !Q.length, Q.length ? `${Q.length} problem(s): ${Q.join('; ')}` : 'no placeholder, scaffold text or pointer left in topic.json, script.md or world.ts (rules.mjs)');
  return R;
}

/** the measured pace checks over a cut's frames, fed in order (add: frame number, camera speed, its texts; null for a
 *  frame missing from frames.json): how long each text stayed up, the gaps between appearances, the camera at each
 *  appearance. check(R, to, from): the three checks, a text still up at frame `to` (the end) never counted short, and
 *  with `from` (a window that starts mid-cut) a text already up on its first frame not counted as an appearance. It
 *  reads only each text's id (frames.json keeps no words), so the full QA and the every-frame QA measure alike */
function textRuns(info, fps) {
  const runs = new Map(), open = new Map(), evById = new Map(); let prev = 0;
  info.events.forEach(e => (evById.get(e.id) || evById.set(e.id, []).get(e.id)).push(e));
  // an id can recur (every beat's claim chip is 'chip'): a run is held to the event of that id scheduled when it
  // appeared, never to the last event of that id. A text with no event (drawn by the world, not scheduled by the
  // timeline) has no reading time to keep here; the timeline checks hold every scheduled text to its own
  const P = info.pace || FLOOR, need = r => {
    const t = r.a / fps, es = evById.get(r.id) || [];
    const e = es.find(x => t >= x.at - .5 && t <= x.until + .5) || es[0];
    return e ? needOf(e, info) : 0;
  };
  const end = (r, b) => { r.b = b; (runs.get(r.id) || runs.set(r.id, []).get(r.id)).push(r); };
  return {
    add(i, cam, texts) {
      if (i === null) { prev = 0; return; }
      const ids = new Set(texts.map(x => x.id));
      ids.forEach(id => { if (!open.has(id)) open.set(id, { id, a: i, cam: Math.max(cam, prev) }); });
      [...open.keys()].forEach(id => { if (!ids.has(id)) { end(open.get(id), i); open.delete(id); } });
      prev = cam;
    },
    check(R, to, from = null) {
      open.forEach(r => end(r, to)); open.clear();
      const all = [...runs.values()].flat().filter(r => from === null || r.a > from).sort((a, b) => a.a - b.a);
      const shortRuns = all.filter(r => r.b < to && (r.b - r.a) / fps < need(r) - 2 / fps);
      R.check('reading-time-measured', !shortRuns.length, shortRuns.length ? shortRuns.slice(0, 5).map(r => `${r.id} up ${((r.b - r.a) / fps).toFixed(2)} s at ${fmt(r.a / fps)} < ${need(r).toFixed(2)} s`).join('; ') : `${all.length} text appearances, each up for its typing + reading time (${P.name} pace)`);
      const close = []; for (let k = 1; k < all.length; k++) if ((all[k].a - all[k - 1].a) / fps < P.textGap - 1 / fps) close.push(`${all[k - 1].id} / ${all[k].id} at ${fmt(all[k].a / fps)}`);
      R.check('text-gap-measured', !close.length, close.slice(0, 5).join('; ') || `no two texts appeared within ${P.textGap} s`);
      const mov = all.filter(r => r.cam > info.pace.speedEps);
      R.check('camera-settled-measured', !mov.length, mov.slice(0, 5).map(r => `${r.id} at ${fmt(r.a / fps)} (${r.cam >= 9999 ? 'dive' : r.cam.toFixed(1) + ' px/s'})`).join('; ') || 'camera at rest whenever text appeared');
    },
  };
}
/** measured QA of a rendered cut: every frame's text registry and camera speed (frames.json) */
export function framesQA(dir, info, cut) {
  const R = new Report(`${info.slug} ${cut} (${info.aspect}, ${info.palette}) frames`);
  const F = readJSON(path.join(dir, 'frames.json')), fps = F.fps, acc = {}, M = textRuns(info, fps);
  let missing = 0;
  F.frames.forEach(fr => {
    if (!fr) { missing++; M.add(null); return; }
    const [i, cam, tx, mv, mk, ld, kp] = fr, t = i / fps;
    const texts = tx.map(a => ({ id: a[0], kind: a[1], x: a[2], y: a[3], w: a[4], h: a[5], size: a[6], fg: a[7], bg: a[8], op: a[9] }));
    frameChecks(texts, mv.map(m => ({ kind: m[0], x: m[1], y: m[2], w: m[3], h: m[4], action: !!m[5] })), info, acc, t, (mk || []).map(m => ({ id: m[0], fg: m[1], bg: m[2], op: m[3] })),
      (ld || []).map(l => ({ id: l[0], x0: l[1], y0: l[2], x1: l[3], y1: l[4], part: l[5] ? 1 : 0 })), (kp || []).map(m => ({ kind: m[0], x: m[1], y: m[2], w: m[3], h: m[4] })));
    M.add(i, cam, texts);
  });
  R.check('frames-complete', !missing && F.frames.length === F.to - F.from, `${F.frames.length} frames${missing ? ', ' + missing + ' missing' : ''}`);
  flush(acc, R, 'frames');
  M.check(R, F.to);
  return R;
}

/** checks on the encoded file: format, length, loudness, black / empty / frozen frames */
export function fileQA(file, info, cut) {
  const R = new Report(`${path.basename(file)}`);
  const pr = probe(file), want = cut === 'long' ? [1920, 1080] : [1080, 1920], { lim } = limitsOf(info, cut);
  R.check('dimensions', pr.width === want[0] && pr.height === want[1], `${pr.width}x${pr.height}`);
  R.check('format', pr.vcodec === 'h264' && /High/.test(pr.profile || '') && pr.pix === 'yuv420p' && Math.round(pr.fps) === 30 && pr.acodec === 'aac' && pr.rate === 48000, `${pr.vcodec} ${pr.profile} ${pr.pix} ${pr.fps} fps, ${pr.acodec} ${pr.rate} Hz`);
  R.check('faststart', isFaststart(file), 'moov before mdat');
  R.check('file-duration', pr.duration >= lim[0] && pr.duration <= lim[1] && Math.abs(pr.duration - info.duration) < .2, `${fmt(pr.duration)} (timeline ${fmt(info.duration)})`);
  if (cut !== 'long') R.check('x-limit', cut === 'x' ? pr.duration <= X_LIMIT : true, pr.duration <= X_LIMIT ? `${fmt(pr.duration)} fits X (<= 2:20)` : `${fmt(pr.duration)} is over X's 2:20: post the X trim (cut x) there`);
  const L = loudness(file), LT = info.voice && !info.voice.captionsOnly ? LOUD_VOICE.I : LOUD.I;
  R.check('loudness', Math.abs(L.I - LT) <= 1 && L.TP <= -1, `${L.I} LUFS (target ${LT}${LT !== LOUD.I ? ', narrated' : ''}), true peak ${L.TP} dBTP, LRA ${L.LRA} LU`);
  const A = audioStats(file);
  R.check('bed-no-drone', A.bassFrac < BED_LIMITS.bassFrac, `20-120 Hz carries ${(A.bassFrac * 100).toFixed(1)} % of the energy (< ${BED_LIMITS.bassFrac * 100} %); bands ${JSON.stringify(A.bands)}`);
  R.check('bed-dynamics', A.rangeDb >= BED_LIMITS.rangeDb, `RMS of 100 ms windows p5 ${A.rms.p5} / p50 ${A.rms.p50} / p95 ${A.rms.p95} dBFS: range ${A.rangeDb} dB (>= ${BED_LIMITS.rangeDb})`);
  // black / empty frames: every frame, downscaled, luma range and mean
  const e = ffmpeg(['-nostats', '-i', file, '-vf', 'scale=240:-2,signalstats,metadata=print:file=-', '-an', '-f', 'null', '-'], { allowFail: true, stdout: true });
  const st = []; let cur = null;
  for (const line of e.split('\n')) {
    const m = /^frame:(\d+)\s+pts:\d+\s+pts_time:([\d.]+)/.exec(line); if (m) { cur = { i: +m[1], t: +m[2] }; st.push(cur); continue; }
    const k = /lavfi\.signalstats\.(YMIN|YMAX|YAVG)=([\d.]+)/.exec(line); if (k && cur) cur[k[1]] = +k[2];
  }
  const black = st.filter(s => s.YMAX < 40), empty = st.filter(s => s.YMAX - s.YMIN < 6);
  R.check('black-frames', st.length > 0 && !black.length, st.length ? (black.length ? `${black.length} black, first at ${fmt(black[0].t)}` : `${st.length} frames, none black`) : 'no frame statistics read');
  R.check('empty-frames', st.length > 0 && !empty.length, empty.length ? `${empty.length} empty (one flat colour), first at ${fmt(empty[0].t)}` : 'no frame is a single flat colour');
  // frozen stretches: nothing changing for > 6 s, outside the deliberate holds
  const fz = ffmpeg(['-nostats', '-i', file, '-vf', `freezedetect=n=0.0008:d=${FROZEN_SECS}`, '-an', '-f', 'null', '-'], { allowFail: true });
  const starts = [...fz.matchAll(/freeze_start: ([\d.]+)/g)].map(m => +m[1]), ends = [...fz.matchAll(/freeze_end: ([\d.]+)/g)].map(m => +m[1]);
  const frozen = starts.map((a, i) => [a, ends[i] ?? pr.duration]).filter(([a, b]) => !inHold(a, b, info.holds || []));
  R.check('frozen-stretches', !frozen.length, frozen.length ? frozen.map(([a, b]) => `${fmt(a)}-${fmt(b)}`).join(', ') : 'something moves at least every 6 s');
  return R;
}

/* ---------- the narration in the delivered files ---------- */
/** decode the MP4 once and keep only the frames asked for (by frame number, exactly: select on n, no seeking), as
 *  grey pictures at 1/3 size */
export function framesAt(file, info, want) {
  const ns = [...new Set(want)].filter(n => n >= 0).sort((a, b) => a - b), w = Math.round(info.width / 3) & ~1, h = Math.round(info.height / 3) & ~1;
  const sel = ns.map(n => `eq(n\\,${n})`).join('+');
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-an', '-vf', `select='${sel}',scale=${w}:${h},format=gray`, '-vsync', '0', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg frames: ' + String(r.stderr).slice(-400));
  const px = w * h, out = new Map();
  ns.forEach((n, i) => { if ((i + 1) * px <= r.stdout.length) out.set(n, r.stdout.subarray(i * px, (i + 1) * px)); });
  return { frames: out, w, h, k: 3 };
}
/** the frame on which a sentence's words appear in the MP4: the largest picture change inside its own box, within
 *  six frames either side of where the timeline puts it */
export function captionOnsetFrame(FR, f0, box) {
  const [x, y, bw, bh] = box.map(v => Math.round(v / FR.k)), x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(FR.w, x + bw), y1 = Math.min(FR.h, y + bh);
  let best = null, bd = 0;
  for (let f = Math.max(1, f0 - 6); f <= f0 + 6; f++) {
    const a = FR.frames.get(f - 1), b = FR.frames.get(f); if (!a || !b) continue;
    let d = 0, n = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = yy * FR.w + xx; d += Math.abs(b[i] - a[i]); n++; }
    d /= Math.max(1, n); if (d > bd) { bd = d; best = f; }
  }
  return { frame: best, change: +bd.toFixed(2) };
}
/** the moment a clip starts in the MP4's own audio: normalised cross-correlation of its first 0.3 s against the
 *  decoded soundtrack (8 kHz), within 120 ms of where the timeline puts it */
export function voiceOnsetIn(audio8k, clip48k, on) {
  const dec = x => { const y = new Float32Array(Math.floor(x.length / 6)); for (let i = 0; i < y.length; i++) { let a = 0; for (let j = 0; j < 6; j++) a += x[i * 6 + j]; y[i] = a / 6; } return y; };
  const c = dec(clip48k.subarray(0, 14400)), s0 = Math.round(on * 8000), Lm = 960;
  let cc = 0; for (let i = 0; i < c.length; i++) cc += c[i] * c[i];
  let best = 0, bv = -2;
  for (let L = -Lm; L <= Lm; L++) {
    let num = 0, aa = 0; const o = s0 + L; if (o < 0 || o + c.length > audio8k.length) continue;
    for (let i = 0; i < c.length; i++) { const v = audio8k[o + i]; num += v * c[i]; aa += v * v; }
    const ncc = num / Math.sqrt(aa * cc + 1e-12); if (ncc > bv) { bv = ncc; best = L; }
  }
  return { at: on + best / 8000, ncc: +bv.toFixed(3) };
}
/** a sentence's voice is found at its onset only when the best match is a real one: real matches score 0.98 or more;
 *  where the voice is absent the correlation can still peak within a frame by chance, at a much lower score */
export const ONSET_NCC_MIN = .8;
/** the narration in the delivered MP4 and its subtitles: caption onset (pixels) against voice onset (audio) within one
 *  frame for every sentence, each a real match (ncc >= ONSET_NCC_MIN); every stored clip, DECODED, as long as the
 *  timeline says (within 1 ms), inside its beat and clear of the next sentence; SRT and VTT cues within one frame; no
 *  clipped tails (the decoded end is quiet, and the raw take had quiet after its last word) and no clipped heads (the
 *  decoded start is the quiet lead-in); the voice over the bed;
 *  and, for a real run, approved:true for exactly this text */
export function voiceFileQA(file, info, dir) {
  const R = new Report(`${path.basename(file)} narration`), fps = info.fps || 30, one = 1 / fps;
  const voice = readJSON(path.join(dir, 'voice.json')), store = path.resolve(KIT, voice.store);
  const F = readJSON(path.join(dir, 'frames.json')), subsAt = new Map(F.frames.filter(fr => fr && fr[7]).map(fr => [fr[0], fr[7]]));
  const raw = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }).stdout;
  const audio = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  const off = [], rows = [], tails = [], heads = [], lens = [], raws = [], spans = [];
  const MF = loadManifest(store, info.lang, !!voice.mock);
  let worst = 0;
  const FR = framesAt(file, info, info.beats.filter(x => x.voice).flatMap(b => b.voice.on.flatMap(on => { const f0 = Math.round(on * fps); return Array.from({ length: 14 }, (_, j) => f0 - 7 + j); })));
  for (const b of info.beats.filter(x => x.voice)) b.voice.on.forEach((on, k) => {
    const id = `cap:${b.id}#${k + 1}`, f0 = Math.round(on * fps), box = (subsAt.get(f0 + 1) || subsAt.get(f0) || []).find(s => s[0] === id);
    const clip = decodeClip(path.join(store, b.voice.hash[k] + '.opus')), dlen = clip.length / 48000, tl = b.voice.end[k] - on;
    // the decoded clip is what the mix places: its length must be the one the timeline was built for
    if (Math.abs(dlen - tl) > LEN_TOL) lens.push(`${b.id}#${k + 1}: the stored clip is ${dlen.toFixed(3)} s, the timeline gives it ${tl.toFixed(3)} s`);
    spans.push({ id: `${b.id}#${k + 1}`, a: on, e: on + dlen, beatEnd: b.readEnd });
    const tq = tailQuiet(clip); if (!tq.ok) tails.push(`${b.id}#${k + 1}: its last 100 ms reach ${tq.rel} dB of its peak (${tq.abs} dBFS): cut off`);
    const hq = headQuiet(clip); if (!hq.ok) heads.push(`${b.id}#${k + 1}: its first 10 ms reach ${hq.rel} dB of its peak (${hq.abs} dBFS): its first word is cut`);
    const me = MF.clips[b.voice.hash[k]], tr = me ? me.trim : undefined;
    if (!me) raws.push(`${b.id}#${k + 1}: not in manifest.json`);
    else if (tr && Number.isFinite(tr.after) && tr.after < MIN_RAW_AFTER) raws.push(`${b.id}#${k + 1}: the raw take had ${(tr.after * 1000).toFixed(0)} ms of quiet after its last word (< ${MIN_RAW_AFTER * 1000} ms): it may be cut off`);
    else if (tr && !Number.isFinite(tr.after) && !(tr.tail > 0)) raws.push(`${b.id}#${k + 1}: the raw take ended within ${TRIM.release * 1000} ms of its last word (trim.tail 0): it may be cut off`);
    if (!box) { off.push(`${id}: no box at frame ${f0}`); return; }
    const cf = captionOnsetFrame(FR, f0, box.slice(1)), vo = voiceOnsetIn(audio, clip, on);
    if (vo.ncc < ONSET_NCC_MIN) { off.push(`${id}: the voice is not found at its onset (best match ncc ${vo.ncc} < ${ONSET_NCC_MIN})`); rows.push({ id, expect: f0, captionFrame: cf.frame, change: cf.change, voiceAt: null, ncc: vo.ncc, diffMs: null }); return; }
    const ct = cf.frame === null ? NaN : cf.frame / fps, d = ct - vo.at;
    worst = Math.max(worst, Math.abs(d) || 99);
    rows.push({ id, expect: f0, captionFrame: cf.frame, change: cf.change, voiceAt: +vo.at.toFixed(4), ncc: vo.ncc, diffMs: +(d * 1000).toFixed(1) });
    if (!(Math.abs(d) <= one + .002)) off.push(`${id}: caption on frame ${cf.frame} (${ct.toFixed(3)} s), voice at ${vo.at.toFixed(3)} s (ncc ${vo.ncc}): ${(d * 1000).toFixed(0)} ms`);
  });
  R.check('voice-onset-mp4', !off.length && rows.length > 0, off.slice(0, 4).join('; ') || `${rows.length} sentences: caption onset (picture) and voice onset (sound) in the MP4 agree within ${(worst * 1000).toFixed(1)} ms (one frame is ${(one * 1000).toFixed(1)} ms), each a real match (ncc >= ${ONSET_NCC_MIN}; lowest ${Math.min(...rows.map(r => r.ncc)).toFixed(3)})`);
  // the decoded clips as the mix places them: as long as the timeline says, inside their beat, clear of the next one
  spans.sort((x, y) => x.a - y.a);
  const over = spans.slice(1).map((c, i) => (c.a < spans[i].e - 1e-6 ? `${spans[i].id} runs ${((spans[i].e - c.a) * 1000).toFixed(0)} ms into ${c.id}` : null)).filter(Boolean);
  const outside = spans.filter(c => c.e > c.beatEnd + 1e-6).map(c => `${c.id} ends ${c.e.toFixed(2)} s, after its beat (${c.beatEnd.toFixed(2)} s)`);
  R.check('voice-clips-decoded', !lens.length && !over.length && !outside.length, [...lens, ...over, ...outside].slice(0, 4).join('; ') || `${spans.length} stored clips decoded: each as long as the timeline says (within ${LEN_TOL * 1000} ms), inside its beat, no clip running into the next (shortest pause ${spans.length > 1 ? Math.min(...spans.slice(1).map((c, i) => c.a - spans[i].e)).toFixed(2) : '-'} s)`);
  writeJSON(path.join(dir, 'onsets.json'), rows);
  const want = cuesOf(info), base = path.join(path.dirname(dir), fileBase(info, info.cut));
  for (const ext of ['srt', 'vtt']) {
    const f = `${base}.${ext}`, got = fs.existsSync(f) ? parseSubs(fs.readFileSync(f, 'utf8')) : [];
    const bad = want.map((c, i) => (!got[i] ? `${c.id} missing` : Math.abs(got[i].a - c.a) > one || Math.abs(got[i].b - c.b) > one ? `${c.id} ${got[i].a.toFixed(3)} vs ${c.a.toFixed(3)}` : norm(got[i].text) !== norm(c.text) ? `${c.id} text differs` : null)).filter(Boolean);
    if (got.length !== want.length) bad.unshift(`${got.length} cues, want ${want.length}`);
    R.check(`subs-${ext}`, fs.existsSync(f) && !bad.length, bad.slice(0, 4).join('; ') || `${path.basename(f)}: ${got.length} cues, each within one frame of its voice onset, text as on screen`);
  }
  R.check('voice-tails', !tails.length && !raws.length, [...tails, ...raws].slice(0, 4).join('; ') || `no clipped tails: every decoded clip's last 100 ms stay 30 dB under its peak, and every raw take had at least ${MIN_RAW_AFTER * 1000} ms of quiet after its last word${Object.values(MF.clips).some(c => c.trim === null) ? ' (remeasured clips: decoded end only)' : ''}`);
  R.check('voice-heads', !heads.length, heads.slice(0, 4).join('; ') || `no clipped heads: every decoded clip starts with its ${TRIM.lead * 1000} ms lead-in, its first 10 ms 30 dB under its peak`);
  const mj = path.join(dir, 'mix.json'), M = fs.existsSync(mj) ? readJSON(mj) : null;
  R.check('voice-over-bed', !!M && M.overBedDb >= VOICE_MIX.VOICE_OVER_BED, M ? `the voice is ${M.overBedDb} dB over the cues and the bed while it speaks (>= ${VOICE_MIX.VOICE_OVER_BED}); bed ducked, cues ${M.sfxGainDb} dB` : 'no mix.json');
  if (info.dry || voice.mock) R.check('voice-dry', /DRY-mock-audio/.test(path.basename(file)), `MOCK audio (tools/sarvam-mock.mjs), clips in ${voice.store}: a dry run for timing and layout, named DRY-mock-audio, never published`);
  else { const st = approvalState(info.slug, info.lang); R.check('voice-approved', st.ok, st.ok ? `approved by ${st.A.by} on ${st.A.on} for exactly this text` : `NOT APPROVED (${st.why}): this narration must not be published`); }
  return R;
}

/** full QA of a run dir made by make.mjs */
export async function runQA(run) {
  const reports = [], meta = fs.existsSync(path.join(run, 'run.json')) ? readJSON(path.join(run, 'run.json')) : null;
  const cuts = Object.keys(CUTS).filter(c => fs.existsSync(path.join(run, c, 'timeline.json')));
  const b = await chromium();
  try {
    for (const cut of cuts) {
      const dir = path.join(run, cut), info = readJSON(path.join(dir, 'timeline.json'));
      const vf = path.join(dir, 'voice.json'), voice = fs.existsSync(vf) ? readJSON(vf) : null;
      const [p] = await openPage(b, info.slug, cut, info.palette, voice ? { voice: voice.spec } : {});
      reports.push(await staticQA(p, info, cut)); await p.close();
      if (fs.existsSync(path.join(dir, 'frames.json'))) reports.push(framesQA(dir, info, cut));
      const file = path.join(run, `${fileBase(info, cut)}.mp4`);
      if (fs.existsSync(file)) reports.push(fileQA(file, info, cut));
      if (fs.existsSync(file) && voice && !voice.spec.captionsOnly) reports.push(voiceFileQA(file, info, dir));
    }
  } finally { await b.close(); }
  if (cuts.includes('long') && cuts.includes('short')) reports.push(crossQA(readJSON(path.join(run, 'long', 'timeline.json')), readJSON(path.join(run, 'short', 'timeline.json'))));
  // a run is held to the QA version it was made under (a published day's run made before versions were kept: its day's)
  const version = runVersion(meta);
  if (version < QA_VERSION) reports.forEach(r => r.holdTo(version, `the run of ${meta.slug} ${meta.date}`));
  const txt = reports.map(r => r.text()).join('\n\n');
  const fails = reports.reduce((n, r) => n + r.failures.length, 0), held = reports.reduce((n, r) => n + r.held.length, 0);
  const vline = version < QA_VERSION ? `held to QA v${version} (current v${QA_VERSION}): ${held} newer check(s) HELD, not failed` : `QA v${version}`;
  fs.writeFileSync(path.join(run, 'qa.txt'), txt + `\n\n${vline}\n${fails ? fails + ' check(s) FAILED' : 'QA GREEN'}\n`);
  writeJSON(path.join(run, 'qa.json'), { ok: !fails, failures: fails, qaVersion: version, held, meta, reports: reports.map(r => ({ name: r.name, checks: r.checks })) });
  return { ok: !fails, failures: fails, held, qaVersion: version, text: txt, reports };
}

if (isMain(import.meta.url)) {
  const a = args();
  // flags that take no value: `--static --every-frame <slug>` must not read the slug as the flag's value
  for (const k of ['every-frame', 'current']) if (typeof a[k] === 'string') { a._.unshift(a[k]); a[k] = true; }
  if (a.static) {
    const slug = a.static === true ? a._[0] : a.static, every = !!a['every-frame'], T0 = Date.now();
    if (!slug) { console.error('usage: node tools/qa.mjs --static <slug> [--cut long|short|x] [--palette <name>|<a,b,...>|all] [--every-frame] [--current]'); process.exit(2); }
    if (a.cut && !CUTS[a.cut]) { console.error(`--cut: long, short or x (got ${a.cut})`); process.exit(2); }
    const pals = !a.palette || a.palette === true ? ['colour-light'] : a.palette === 'all' ? Object.keys(PAL.palettes) : String(a.palette).split(',').map(s => s.trim()).filter(Boolean);
    try { pals.forEach(checkPalette); } catch (e) { console.error(e.message); process.exit(2); }
    await buildScene(slug);
    // a published topic is held to the QA version its day shipped with (--current: hold it to today's rules)
    const pub = a.current ? null : publishedDay(slug), hold = R => (pub && pub.qaVersion < QA_VERSION ? R.holdTo(pub.qaVersion, `published ${pub.date}`) : R);
    if (pub && pub.qaVersion < QA_VERSION) log(`${slug} was published on ${pub.date} under QA v${pub.qaVersion}: checks added since are run and printed as HELD, not failed (--current fails them)`);
    // several palettes: each report prints its first line and what failed, then one summary line per palette
    const brief = pals.length > 1, summary = [];
    const paper = hold(paperworkQA(slug)); log(paper.text()); let fails = paper.failures.length;
    const b = await chromium();
    try {
      for (const pal of pals) {
        const t0 = Date.now(), infos = {}, bad = [], ran = [];
        const one = async cut => {
          // the X trim is the short cut minus its xDrop beats: with none, there is no X trim to check
          if (cut === 'x' && !a.cut && infos.short && !infos.short.xDrop.length) return;
          const [p, info] = await openPage(b, slug, cut, pal); infos[cut] = info;
          ran.push(cut);
          const Rs = [hold(await staticQA(p, info, cut))];
          if (every) Rs.push(hold(await everyFrameQA(p, info, cut)));
          if (p._errors.length) Rs[0].check('page-errors', false, p._errors.slice(0, 3).join(' | '));
          Rs.forEach(R => { log((brief ? '' : '\n') + R.text(brief)); R.failures.forEach(f => bad.push(`${cut} ${f.id}`)); });
          await p.close();
        };
        for (const cut of a.cut ? [a.cut] : ['long', 'short', 'x']) await one(cut);
        if (infos.long && infos.short) { const R = hold(crossQA(infos.long, infos.short)); log((brief ? '' : '\n') + R.text(brief)); R.failures.forEach(f => bad.push(f.id)); }
        fails += bad.length;
        summary.push(`  ${pal.padEnd(14)} ${bad.length ? bad.length + ' FAILED: ' + bad.join(', ') : 'all passed'} (${ran.join(', ')}${every ? ', every frame' : ''}; ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      }
    } finally { await b.close(); }
    if (brief) log(`\n${slug} static QA in ${pals.length} palettes${paper.failures.length ? ' (the paperwork FAILED, above)' : ''}:\n${summary.join('\n')}`);
    log(`\n${slug} static QA${every ? ' with every frame' : ''}: ${fails ? fails + ' check(s) FAILED' : 'all passed'} in ${((Date.now() - T0) / 1000).toFixed(0)} s`);
    process.exit(fails ? 1 : 0);
  }
  if (!a._[0]) { console.error('usage: node tools/qa.mjs <run dir> | --static <slug>'); process.exit(2); }
  const r = await runQA(path.resolve(a._[0]));
  log(r.text); if (r.qaVersion < QA_VERSION) log(`held to QA v${r.qaVersion} (current v${QA_VERSION}): ${r.held} newer check(s) HELD, not failed`); log(r.ok ? 'QA GREEN' : `${r.failures} check(s) FAILED`);
  process.exit(r.ok ? 0 : 1);
}
