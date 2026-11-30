// node tools/make.mjs <slug> --palette-16x9 <p> --palette-9x16 <p> [--date YYYY-MM-DD] [--workers 4] [--keep] [--reuse] [--force] [--only long|short]
//      [--lang hi|bn|te [--dry]]
// --lang makes the cuts NARRATED in that language (the voice step, tools/voice-lib.mjs): the topic's translation must
// pass its checks and be approved (voice/<lang>/approval.json approved:true for exactly this text); Sarvam is called
// only for sentences with no stored clip (SARVAM_API_KEY from the environment), then the cuts render from the stored
// clips: <slug>-<lang>-youtube-16x9.mp4, <slug>-<lang>-vertical-9x16.mp4 (+ <slug>-<lang>-x-9x16.mp4), with SRT/VTT,
// into out/<date>-<slug>-<lang>/. --dry uses the local MOCK Sarvam (tools/sarvam-mock.mjs): no key, no approval, clips
// in out/.voice-mock/, every file named ...-DRY-mock-audio, never published. With --only, only that cut's palette.
// Makes a day's two videos end to end, into out/<date>-<slug>/ (gitignored):
//   1 build       the topic + kit -> one page
//   2 static QA   both timelines (pacing, safe areas, contrast, camera settle) - stops here on failure unless --force
//     every frame then the full QA's frame checks on every frame of each cut, in its palette, straight from the page
//                 (qa.mjs everyFrameQA: no screenshots; about 10-45 s a long cut) - stops here on failure unless --force
//   3 frames      the long cut (16:9) and the short cut (9:16), then the X trim if the short cut is over 2:20
//   4 mix         synthesized cues + music bed per cut, -14 LUFS
//   5 encode      the platform MP4s: <slug>-youtube-16x9.mp4, <slug>-vertical-9x16.mp4 (+ <slug>-x-9x16.mp4)
//   6 sheets      one contact sheet per cut
//   7 post        chapters.txt and post.md (copy for every channel)
//   8 QA          every frame and every file (qa.txt / qa.json); exits 1 if anything failed
// run.json records the palettes, durations, files and how long each step took.
// --keep keeps the picture-only video.mp4 of each cut; --reuse (with --keep) skips re-rendering a cut whose page and
// timeline did not change, so fixing the copy or the sound costs minutes, not a render.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { args, chromium, openPage, runDir, today, writeJSON, readJSON, sceneDir, log, checkPalette, X_LIMIT, KIT, windowsFor, paletteNeeds, COLOUR_PALETTES, isMain, preflight } from './lib.mjs';
import { buildScene } from './build.mjs';
import { staticQA, everyFrameQA, runQA, crossQA, QA_VERSION, publishedDay } from './qa.mjs';
import { renderCut } from './frames.mjs';
import { mixCut } from './mix.mjs';
import { encodeCut } from './encode.mjs';
import { buildSheet } from './sheet.mjs';
import { writePost } from './post.mjs';
import { topicProblems } from './rules.mjs';
import { writeSubs } from './subs.mjs';
import { LANGS, approvalState, buildVoice } from './voice-lib.mjs';
import { englishCut, checkCut } from './voice.mjs';
import { startMock } from './sarvam-mock.mjs';

export async function make(slug, o) {
  const lang = o.lang && o.lang !== 'en' ? o.lang : null, dry = !!o.dry;
  if (lang && !LANGS[lang]) throw new Error(`--lang: one of ${Object.keys(LANGS).join(', ')}`);
  if (dry && !lang) throw new Error('--dry is a narrated run with mock audio: give --lang too');
  const date = o.date || today(), run = runDir(slug + (lang ? '-' + lang : '') + (dry ? '-dry' : ''), date), T = {}, t0 = Date.now();
  const only = o.only;
  const pal = { long: only === 'short' ? null : checkPalette(o['palette-16x9']), short: only === 'long' ? null : checkPalette(o['palette-9x16']) };
  // a topic whose captions name colours is made in colour palettes only; it may then use one colour palette for both
  // cuts (when yesterday took the other: tools/pick-palettes.mjs <slug> decides)
  const needs = paletteNeeds(sceneDir(slug));
  if (needs.needsColour && [pal.long, pal.short].filter(Boolean).some(p => !COLOUR_PALETTES.includes(p))) throw new Error(`${slug} needs colour (topic.json palette: ${needs.why}): use ${COLOUR_PALETTES.join(' or ')} for both cuts (node tools/pick-palettes.mjs ${slug})`);
  if (!only && pal.long === pal.short && !needs.needsColour) throw new Error('use two different palettes for the two cuts (tools/pick-palettes.mjs picks them)');
  fs.mkdirSync(run, { recursive: true });
  const topic = readJSON(path.join(sceneDir(slug), 'topic.json'));
  // a new render is held to today's QA (QA_VERSION), a published topic's too: its published files stand as they shipped
  const pub = publishedDay(slug);
  if (pub && !lang) log(`[make] ! ${slug} was published on ${pub.date} (QA v${pub.qaVersion}); this is a NEW render, held to QA v${QA_VERSION}, and never replaces the published files or the ledger day`);
  // the paperwork first (sources, trend, post copy, imports, and no placeholder left: every rule of the current QA
  // version, a published topic's re-render too): a video without its sources is not deliverable
  const paper = topicProblems(sceneDir(slug));
  if (paper.length) { paper.forEach(p => log('[make] ! topic: ' + p)); if (!o.force) throw new Error(`topic.json / script.md / world.ts not ready (${paper.length} problem(s) above): fix them, or pass --force to render anyway`); }
  const step = async (name, fn) => { const s = Date.now(); log(`[make] ${name}`); const r = await fn(); T[name] = +((Date.now() - s) / 1000).toFixed(1); return r; };
  const built = await step('build', () => buildScene(slug));
  const page = crypto.createHash('sha1').update(fs.readFileSync(built.html)).digest('hex');
  // static QA first: a cut that breaks a pacing rule is not worth 15 minutes of rendering
  const cuts = o.only ? [o.only] : ['long', 'short'];
  const infos = {}, voice = {};
  // the voice step: the text checked and approved, then a stored clip for every sentence (Sarvam only for the missing
  // ones; never again at render time: every later step renders from these clips)
  if (lang) await step('voice', async () => {
    const mock = dry ? await startMock() : null;
    try {
      for (const cut of cuts) {
        const E = await englishCut(slug, cut, { noBuild: true }), probs = await checkCut(slug, lang, E.captions, { headline: E.headline });
        if (probs.length) throw new Error(`the ${LANGS[lang].name} text of the ${cut} cut fails ${probs.length} check(s) (voice.mjs review):\n  ${probs.join('\n  ')}`);
        if (!dry) { const st = approvalState(slug, lang); if (!st.ok) throw new Error(`${LANGS[lang].name} is not approved (${st.why}): the reviewer signs voice/${lang}/review.md off first (voice.mjs approve), or make a --dry run`); }
        voice[cut] = await buildVoice(slug, lang, E.info, { mock: mock?.url });
        log(`[make] voice ${lang} ${cut}${dry ? ' (MOCK)' : ''}: ${voice[cut].items.length} sentences, ${voice[cut].made.length} new clip(s), ${voice[cut].reused.length} stored, ${voice[cut].calls} call(s)`);
      }
      if (voice.short) voice.x = voice.short;
    } finally { if (mock) await mock.close(); }
  });
  const vo = cut => (voice[cut] ? { voice: voice[cut].spec } : {});
  await step('static-qa', async () => {
    const b = await chromium(); let fails = [];
    try {
      for (const cut of cuts) { const [p, info] = await openPage(b, slug, cut, pal[cut], vo(cut)); infos[cut] = info; const R = await staticQA(p, info, cut); log(R.text()); fails = fails.concat(R.failures.map(f => `${cut}: ${f.id}`)); await p.close(); }
      if (infos.long && infos.short) { const R = crossQA(infos.long, infos.short); log(R.text()); fails = fails.concat(R.failures.map(f => `pace: ${f.id}`)); }
      if (infos.short && infos.short.duration > X_LIMIT) {
        if (!infos.short.xDrop.length) log(`[make] ! the short cut is ${infos.short.duration.toFixed(1)} s, over X's ${X_LIMIT} s, and has no xDrop: no X trim will be made (post a teaser on X)`);
        else { const [p, info] = await openPage(b, slug, 'x', pal.short, vo('x')); infos.x = info; const R = await staticQA(p, info, 'x'); log(R.text()); fails = fails.concat(R.failures.map(f => `x: ${f.id}`)); await p.close(); }
      }
    } finally { await b.close(); }
    if (fails.length && !o.force) throw new Error(`static QA failed (${fails.join(', ')}): fix the topic, or pass --force to render anyway`);
  });
  // every frame, before rendering: the frame checks the full QA runs on the rendered frames, here on every frame of each
  // cut that will be rendered, in its palette, straight from the page: a problem that lasts a fraction of a second (a
  // leader across a label, a mark under 3:1) stops the run now, not after the render
  await step('every-frame-qa', async () => {
    const b = await chromium(), s0 = Date.now(); let fails = []; const took = [];
    try {
      for (const cut of Object.keys(infos)) {
        const [p, info] = await openPage(b, slug, cut, cut === 'long' ? pal.long : pal.short, vo(cut));
        const R = await everyFrameQA(p, info, cut); log(R.text()); took.push(`${cut} ${R.frames} frames in ${R.seconds.toFixed(0)} s`);
        fails = fails.concat(R.failures.map(f => `${cut}: ${f.id}`)); await p.close();
      }
    } finally { await b.close(); }
    log(`[make] every-frame QA: ${took.join(', ')}; ${((Date.now() - s0) / 1000).toFixed(0)} s in all`);
    if (fails.length && !o.force) throw new Error(`every-frame QA failed (${fails.join(', ')}): fix the topic (explainer stills at the times above shows each), or pass --force to render anyway`);
  });
  const all = Object.keys(infos), files = {}, durations = {}, loud = {};
  // --reuse: keep a cut's rendered picture when the page (kit + topic) and its timeline (times, texts, palette) are exactly
  // the ones rendered before
  const sig = info => JSON.stringify([info.palette, info.duration, info.events, info.beats.map(b => [b.id, b.a, b.b])]);
  const pageOf = dir => { try { return fs.readFileSync(path.join(dir, 'page.sha1'), 'utf8').trim(); } catch { return ''; } };
  for (const cut of all) {
    const dir = path.join(run, cut), old = path.join(dir, 'timeline.json');
    if (o.reuse && fs.existsSync(path.join(dir, 'video.mp4')) && fs.existsSync(path.join(dir, 'frames.json')) && fs.existsSync(old) && pageOf(dir) === page && sig(readJSON(old)) === sig(infos[cut])) { log(`[make] frames-${cut}: reusing the rendered picture (page and timeline unchanged)`); continue; }
    await step(`frames-${cut}`, () => renderCut(slug, cut, cut === 'long' ? pal.long : pal.short, { out: dir, workers: o.workers, noBuild: true, ...vo(cut), ...(lang ? { extra: { dry } } : {}) }));
    fs.writeFileSync(path.join(dir, 'page.sha1'), page + '\n');
  }
  // what each narrated cut was rendered with: the spec and the clip store (mix and QA read the same clips)
  for (const cut of all) if (voice[cut]) writeJSON(path.join(run, cut, 'voice.json'), { lang, mock: dry, store: path.relative(KIT, voice[cut].store), spec: voice[cut].spec, items: voice[cut].items });
  for (const cut of all) await step(`mix-${cut}`, async () => { const r = await mixCut(path.join(run, cut), cut, { noBuild: true }); loud[cut] = r.loud; });
  for (const cut of all) await step(`encode-${cut}`, () => { const r = encodeCut(path.join(run, cut), cut); files[cut] = r.file; durations[cut] = +r.probe.duration.toFixed(2); loud[cut] = { mix: loud[cut], mp4: r.loud }; if (!o.keep) fs.rmSync(path.join(run, cut, 'video.mp4'), { force: true }); });
  for (const cut of all) await step(`subs-${cut}`, () => { const r = writeSubs(path.join(run, cut), cut); files[cut + '-srt'] = r.srt; files[cut + '-vtt'] = r.vtt; });
  for (const cut of all) await step(`sheet-${cut}`, async () => { const r = await buildSheet(path.join(run, cut), cut, { noBuild: true }); files[cut + '-sheet'] = r.file; });
  const meta = { date, slug, topic: topic.topic, palettes: { '16x9': pal.long, '9x16': pal.short }, ...(needs.needsColour ? { paletteRule: 'needs-colour' } : {}), qaVersion: QA_VERSION, durations, files, loudness: loud, sources: topic.sources.map(s => `${s.title} <${s.url}>`), timings: T,
    ...(lang ? { lang, dry, voice: Object.fromEntries(Object.entries(voice).filter(([c]) => all.includes(c)).map(([c, v]) => [c, { sentences: v.items.length, newClips: v.made.length, storedClips: v.reused.length, calls: v.calls, store: path.relative(KIT, v.store) }])) } : {}) };
  // a publisher-decided window for this topic (topic.json windows) goes on the record with the run
  const wn = windowsFor(sceneDir(slug), lang).notes; if (Object.keys(wn).length) meta.windows = wn;
  writeJSON(path.join(run, 'run.json'), meta);
  const post = await step('post', () => writePost(run));
  post.problems.forEach(p => log('[make] ! post: ' + p));
  const qa = await step('qa', () => runQA(run));
  meta.timings = T; meta.qa = qa.ok ? 'green' : `${qa.failures} failed`; meta.totalSeconds = +((Date.now() - t0) / 1000).toFixed(0);
  if (post.problems.length) meta.postProblems = post.problems;
  writeJSON(path.join(run, 'run.json'), meta);
  log(qa.text);
  const ready = qa.ok && !post.problems.length;
  log(`[make] ${slug}${lang ? ' ' + lang : ''} ${date}: ${qa.ok ? 'QA GREEN' : qa.failures + ' QA check(s) FAILED'}${post.problems.length ? `, but the post copy has ${post.problems.length} problem(s) (above): NOT READY` : ''} in ${meta.totalSeconds} s -> ${run}`);
  if (dry) log(ready ? `[make] DRY RUN GREEN: timing, ${LANGS[lang].name} layout and QA checked with MOCK audio. NOT FOR PUBLISHING: the real run is the same command without --dry, once ${LANGS[lang].name} is approved, in a session with SARVAM_API_KEY` : '[make] DRY RUN NOT GREEN: fix what failed and re-make');
  else log(ready ? `[make] READY: deliver it with explainer deliver ${path.relative(process.cwd(), run) || run} (SKILL.md step 7)` : '[make] NOT READY: fix what failed and re-make (--reuse --keep keeps an unchanged picture)');
  Object.entries(files).forEach(([k, f]) => log(`  ${k.padEnd(12)} ${f}`));
  return { ok: ready, run, meta };
}

if (isMain(import.meta.url)) {
  const a = args();
  if (a._[0] && !a['palette-16x9'] && !a['palette-9x16']) { a['palette-16x9'] = 'colour-light'; a['palette-9x16'] = 'colour-dark'; log('[make] no palettes given: colour-light (16:9) and colour-dark (9:16). Pick others with --palette-16x9 / --palette-9x16 (explainer palettes --list).'); }
  const pre = preflight(); if (pre.length) { console.error('[make] cannot start:\n  ' + pre.join('\n  ')); process.exit(1); }
  if (!a._[0] || (a.only !== 'short' && !a['palette-16x9']) || (a.only !== 'long' && !a['palette-9x16'])) { console.error('usage: node tools/make.mjs <slug> --palette-16x9 <p> --palette-9x16 <p> [--only long|short] [--lang hi|bn|te [--dry]] [--date YYYY-MM-DD] [--workers 4] [--keep] [--reuse] [--force]'); process.exit(2); }
  const r = await make(a._[0], a).catch(e => { console.error('[make] FAILED:', e.message); process.exit(1); });
  process.exit(r.ok ? 0 : 1);
}
