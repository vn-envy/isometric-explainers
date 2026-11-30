// node tools/voice.mjs <command> <slug> --lang hi [--cut short|long] [...]       (from the skill folder)
// The voice step for one topic and language (tools/voice-lib.mjs has the details):
//   translate  --engine file|sarvam-mayura [--mock] [--redo]   (sarvam-translate is refused caption by caption: the
//              spike found science errors in all three languages)
//              the cut's English captions (and the title) into voice/<lang>/translation.json; 'file' calls nothing and
//              lists what the session must write; then the checks and the review sheet
//   review     the checks (glossary stems, romanised Latin, glyph coverage, dotted circles) and voice/<lang>/review.md;
//              resets the approval if the text changed
//   approve    --by "<name>": approved:true for EXACTLY the current text (refused while a machine check fails)
//   synth      [--mock]: a stored clip for every sentence of the cut: Sarvam is called ONLY for a sentence with no
//              stored clip, and only once the language is approved (a --mock run needs no approval and stores its
//              clips in out/.voice-mock/, never in the topic)
//   status     what is translated, approved and stored, and what a real run would still call (characters, cost)
//   remeasure  [--mock]: record the stored clips as they are (each manifest entry's length from its decoded clip),
//              after a clip was replaced by hand or a merge of voice/ folders was resolved by hand; listen first
// The key is read ONLY from the SARVAM_API_KEY environment variable and is never printed.
import fs from 'node:fs';
import path from 'node:path';
import { args, chromium, openPage, log, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';
import * as V from './voice-lib.mjs';
import { startMock } from './sarvam-mock.mjs';

/** the English cut: its captions (beat id + text, in order), the world's headline and the cut's own headline */
export async function englishCut(slug, cut, o = {}) {
  if (!o.noBuild) await buildScene(slug);
  const b = await chromium();
  try {
    const [p, info] = await openPage(b, slug, cut, 'colour-light');
    const title = await p.evaluate(() => window.worldTitle());
    await p.close();
    return { info, title, headline: info.titleCard?.headline ? { cut, en: info.titleCard.headline } : null, captions: info.beats.filter(x => x.text).map(x => ({ id: x.id, en: x.text })) };
  } finally { await b.close(); }
}
/** the machine checks of a language's translation for a cut (no network): [] when clean */
export async function checkCut(slug, lang, captions, o = {}) {
  const T = V.loadTranslation(slug, lang), G = V.loadGlossary(slug), { indicFonts } = await import('./fonts.mjs'), F = await indicFonts(), out = [];
  for (const c of captions) {
    const e = V.findEntry(T, c.id, c.en);
    if (!e || !e.text) { out.push(`${c.id}: no translation`); continue; }
    const ck = V.checkEntry(e, lang, G);
    ck.glossary.forEach(m => out.push(`${c.id}: glossary term "${m.term}" missing (want ${m.want})`));
    if (!ck.script.ok) out.push(`${c.id}: script check failed (Latin outside the glossary: ${ck.script.latin.join(', ') || '-'}; ${Math.round(ck.script.share * 100)} % in the script)`);
    if (ck.error) out.push(`${c.id}: ${ck.error}`);
    (e.needsEdit || []).forEach(x => out.push(`${c.id}: needs a hand edit: ${x}`));
    const fo = F.check(e.text);
    if (fo.missing.length) out.push(`${c.id}: characters the font lacks: ${fo.missing.join(' ')}`);
    if (fo.dotted) out.push(`${c.id}: ${fo.dotted} dotted circle(s) after shaping (a broken letter)`);
  }
  // the headlines on screen (the title; the cut's own headline) and the post copy: fonts, and the never-words
  const head = o.headline ? V.headlineOf(T, o.headline.cut, o.headline.en) : null;
  if (o.headline && !head) out.push(`headline (${o.headline.cut} cut): no translation of "${o.headline.en}" (translation.json headlines.${o.headline.cut})`);
  for (const [id, x] of [['title', T.title], [`headline (${o.headline?.cut})`, head]]) {
    if (!x || !x.text) continue;
    const fo = F.check(x.text); if (fo.missing.length || fo.dotted) out.push(`${id}: ${fo.missing.join(' ')} ${fo.dotted ? fo.dotted + ' dotted circle(s)' : ''}`);
    V.neverCheck(x.text, lang, G, x.allow || []).forEach(h => out.push(`${id}: never-word ${h}`));
  }
  for (const [k, v] of Object.entries(T.post || {})) for (const x of [].concat(v)) if (x && x.text) V.neverCheck(x.text, lang, G, x.allow || []).forEach(h => out.push(`post ${k}: never-word ${h}`));
  return out;
}

export async function run(cmd, slug, a) {
  const lang = a.lang; if (!V.LANGS[lang]) throw new Error(`--lang: one of ${Object.keys(V.LANGS).join(', ')}`);
  const cut = a.cut || 'short';
  if (cmd === 'approve') {
    if (!a.by || a.by === true) throw new Error('approve --by "<name>": the person who read review.md and signs it off');
    const E = await englishCut(slug, cut), probs = await checkCut(slug, lang, E.captions, { headline: E.headline });
    if (probs.length) throw new Error(`not approving: ${probs.length} machine check(s) fail:\n  ${probs.join('\n  ')}`);
    const sha = V.approvalSha(slug, lang), A = { lang, approved: true, by: String(a.by), on: new Date().toISOString().slice(0, 10), sha256: sha, cut, note: 'approved:true covers exactly this text (sha256 of the translation, spoken forms, title, post copy and glossary forms); any edit voids it' };
    fs.writeFileSync(V.approvalFile(slug, lang), JSON.stringify(A, null, 1) + '\n');
    await V.writeReview(slug, lang, E.captions, { cut, headline: E.headline });
    log(`approved ${V.LANGS[lang].name} for ${slug} by ${A.by} (sha256 ${sha.slice(0, 16)})`);
    return A;
  }
  if (cmd === 'remeasure') {
    const dir = V.storeDir(slug, lang, !!a.mock), ch = V.remeasure(dir, lang);
    log(ch.length ? `remeasured ${ch.length} clip(s) in ${path.relative(process.cwd(), dir)}:\n${ch.map(c => `  ${c.hash.slice(0, 12)} "${c.text}": ${c.was} s -> ${c.now} s`).join('\n')}\nThe timeline follows these lengths on the next make; QA checks their decoded ends.` : `every stored clip in ${path.relative(process.cwd(), dir)} matches its manifest entry`);
    return ch;
  }
  const E = await englishCut(slug, cut);
  if (cmd === 'translate') {
    let mock = null;
    try {
      if (a.mock) mock = await startMock();
      const r = await V.translateCaptions(slug, lang, E.captions, { engine: a.engine, redo: !!a.redo, title: E.title, headline: E.info.titleCard?.headline ? { cut, en: E.info.titleCard.headline } : null, mock: mock?.url });
      if (r.missing.length) log(`engine file: write these into ${path.relative(process.cwd(), V.translationFile(slug, lang))} (beats: {id, en, text, back}; @title: title; @headline: headlines.${cut}):\n${r.missing.map(m => `  ${m.id}: ${m.en}`).join('\n')}`);
      log(`translate ${slug} ${lang}: ${r.made.length} made, ${r.calls} call(s)`);
    } finally { if (mock) await mock.close(); }
  }
  if (cmd === 'translate' || cmd === 'review') {
    const r = await V.writeReview(slug, lang, E.captions, { cut, headline: E.headline });
    log(`${path.relative(process.cwd(), r.file)}: ${r.problems.length ? r.problems.length + ' problem(s):\n  ' + r.problems.join('\n  ') : 'every check clean'}; ${r.approved ? 'APPROVED' : 'not approved yet'}`);
    return r;
  }
  if (cmd === 'synth') {
    const probs = await checkCut(slug, lang, E.captions, { headline: E.headline });
    if (probs.length) throw new Error(`${probs.length} check(s) fail: fix the translation first:\n  ${probs.join('\n  ')}`);
    if (!a.mock) { const st = V.approvalState(slug, lang); if (!st.ok) throw new Error(`${V.LANGS[lang].name} is not approved (${st.why}): no real synthesis before the reviewer signs review.md off`); }
    let mock = null;
    try {
      if (a.mock) mock = await startMock();
      const r = await V.buildVoice(slug, lang, E.info, { mock: mock?.url });
      log(`synth ${slug} ${lang} ${cut}${a.mock ? ' (MOCK audio, stored in out/.voice-mock, never published)' : ''}: ${r.made.length} new clip(s), ${r.reused.length} stored, ${r.calls} call(s) -> ${path.relative(process.cwd(), r.store)}`);
      return r;
    } finally { if (mock) await mock.close(); }
  }
  if (cmd === 'status') {
    const st = V.approvalState(slug, lang), I = V.voiceItems(slug, lang, E.info), out = { lang, cut, approved: st.ok, why: st.why || null, missing: I.missing.map(m => m.id), sentences: I.items.length };
    for (const [k, mock] of [['stored', false], ['mock', true]]) {
      const dir = V.storeDir(slug, lang, mock), M = V.loadManifest(dir, lang, mock);
      const need = I.items.filter(it => { const h = V.clipKey(V.ttsBody(it.spoken, lang)); return !(M.clips[h] && fs.existsSync(path.join(dir, h + '.opus'))); });
      out[k] = { have: I.items.length - need.length, need: need.length, chars: need.reduce((n, it) => n + [...V.norm(it.spoken)].length, 0) };
    }
    out.realCost = `~₹${(out.stored.chars * 3 / 1000).toFixed(2)} (₹3.00 per 1,000 characters on ${V.TTS.model}, before any GST)`;
    log(JSON.stringify(out, null, 1));
    return out;
  }
  throw new Error(`unknown command ${cmd}`);
}

if (isMain(import.meta.url)) {
  const a = args(), [cmd, slug] = a._;
  if (!cmd || !slug || !a.lang) { console.error('usage: node tools/voice.mjs translate|review|approve|synth|status|remeasure <slug> --lang hi [--cut short] [--engine file|sarvam-mayura] [--mock] [--by name]'); process.exit(2); }
  await run(cmd, slug, a).catch(e => { console.error(`[voice] ${e.name === 'SarvamError' ? 'SARVAM: ' : ''}${e.message}`); process.exit(1); });
}
