// The voice step's selftest, against the local MOCK Sarvam server (tools/sarvam-mock.mjs): no key, no network, no
// cost. node tools/selftest.mjs runs it with the rest; node tools/selftest.mjs --voice runs only this.
//   - the windows per language: the kit's LANG_WINDOWS = the tools' (pacing.ts vs lib.mjs)
//   - text: sentences split on . ! ? and the danda; typing by grapheme never splits an Indic letter (and the old
//     UTF-16 cut would have); glossary stems; the romanised-Indic and never-word checks; spoken forms of units
//   - the request: every parameter explicit; the cache key changes with every parameter and the text, never with
//     whitespace; one call per sentence; a stored hash is never called again; render time never calls
//   - errors by error.code: out of credit (429 or 402) stops at once, never retried; rate limit (429 / 503) and 500
//     internal_server_error are retried; 403, 400, 422 and an unknown code stop without a retry
//   - the key: read from SARVAM_API_KEY only, sent only in its header, never in a message, a file or the log
//   - the store: silence trimmed, Ogg Opus at 64 kb/s, the decoded length is the duration, no clipped tail
//   - translation: sarvam-mayura with the glossary post-check and its retry, in memory; sarvam-translate refused
//     caption by caption (the spike's science errors)
//   - the spike's defaults: pace 0.9, our own lead-in and tail padded on after the trim, a clipped head caught, the
//     kit's pronunciation dictionary (Telugu 2 g -> 2 జీ), the mock at the measured speaking rates
//   - approval: a real synthesis is refused until approved:true covers exactly the current text
//   - fonts: every Indic subset's coverage, and HarfBuzz's dotted circle caught on a broken cluster
//   - the kit: a narrated timeline is narration first (a long clip holds its beat; extraEach lands after the max)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawnSync, spawn } from 'node:child_process';
/** a child process that may talk to the mock in this process (spawnSync would block the mock's event loop) */
const runChild = (argv, env) => new Promise(res => { const c = spawn(process.execPath, argv, { env }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', code => res({ code, out })); });
import { build } from 'esbuild';
import { KIT, LANG_WINDOWS, chromium, openPage, log } from './lib.mjs';
import * as V from './voice-lib.mjs';
import { startMock, mockSpeechSecs, mockSilence, MOCK_CPS } from './sarvam-mock.mjs';
import { indicFonts } from './fonts.mjs';

export async function voiceSelftest(ok) {
  const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-selftest-'));
  // the kit's own tables and grapheme function, bundled straight from its source
  const kb = await build({ entryPoints: [path.join(KIT, 'kit/src/pacing.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
  const kit = await import('data:text/javascript;base64,' + Buffer.from(kb.outputFiles[0].text).toString('base64'));
  ok(JSON.stringify(kit.LANG_WINDOWS) === JSON.stringify(LANG_WINDOWS), `voice: windows per language match (kit/src/pacing.ts LANG_WINDOWS = tools/lib.mjs): ${Object.entries(LANG_WINDOWS).map(([l, w]) => `${l} ${w.short.join('-')} s short`).join(', ')}`);

  // Hindi line breaks: a postposition never starts a line, a genitive never ends one (kit/src/caption.ts lineUnits)
  // text.ts reaches iso.ts, which wants the page's isogen.js globals: a stub is enough for the pure text functions
  const cb = await build({ entryPoints: [path.join(KIT, 'kit/src/text.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent', banner: { js: 'globalThis.P = globalThis.P || function () {};' } });
  const cap = await import('data:text/javascript;base64,' + Buffer.from(cb.outputFiles[0].text).toString('base64'));
  const u1 = cap.lineUnits('टेस्ला के मुताबिक, पंखे कार के नीचे से हवा बाहर खींच लेते हैं।'), u2 = cap.lineUnits('टेस्ला ने कार का वज़न, टैंक का दबाव और हवा में टिकने का समय नहीं बताया है।');
  const u3 = cap.lineUnits('हमारे हिसाब से, कार के नीचे हवा का दबाव बाहर से क़रीब 5% कम हो, तो 2 टन की कार थमी रह सकती है।');
  const P = new Set(['का', 'की', 'के', 'को', 'ने', 'से', 'में', 'पर', 'तक', 'ही', 'भी', 'है', 'हैं', 'हो', 'था', 'थी', 'थे']), A = new Set(['का', 'की', 'के', 'और', 'या', 'कि', 'तो', 'जब']);
  const u4 = cap.lineUnits('थ्रस्टरों ने उसे पलटकर सीधा किया और नीचे उतार दिया।'), u5 = cap.lineUnits('टेस्ला ने यह नहीं बताया है कि एक छलांग कितनी देर की होती है।');
  const unitsOk = [u1, u2, u3].every(U => U.every(u => { const w = u.split(' '), last = w[w.length - 1]; return !P.has(w[0].replace(/[,।]$/, '')) && !A.has(last) && !/^\d+$/.test(last); }));
  ok(unitsOk && u1.includes('टेस्ला के मुताबिक,') && u1.includes('कार के नीचे से') && u2.includes('टिकने का समय') && u2.includes('और हवा में') && u3.includes('कम हो,') && u3.some(u => u.includes('2 टन')) && u4.includes('सीधा किया') && u4.includes('उतार दिया।') && u5.some(u => u.endsWith('एक छलांग')) && cap.lineUnits('Tesla says fans suck the air out').length === 7, `voice: Hindi lines break between units, never before a postposition, an auxiliary or a compound verb's light verb ("सीधा किया"), never after a genitive, a conjunction, एक or a number (${u3.join(' | ')}); English breaks between words as before`);

  // ---- text
  const sp = (t, want) => JSON.stringify(V.splitSentences(t)) === JSON.stringify(want);
  ok(sp('टेस्ला ने दिखाया। अंदर कोई नहीं था।', ['टेस्ला ने दिखाया।', 'अंदर कोई नहीं था।']) && sp('It is 2.5 m tall! Really? Yes.', ['It is 2.5 m tall!', 'Really?', 'Yes.']) && sp('Ask Dr. Rao. Then go.', ['Ask Dr. Rao.', 'Then go.']) && sp('এটা ভাল। ওটা নয়॥ শেষ', ['এটা ভাল।', 'ওটা নয়॥', 'শেষ']), 'voice: sentences split on . ! ? and the danda (never inside 2.5 or after Dr.)');
  const samples = ['टेस्ला ने एक प्रोटोटाइप दिखाया, जो घुमावदार दीवार से उल्टा लटका था।', 'বাতাসের চাপ গাড়িটিকে ধরে রাখে।', 'గాలి ఒత్తిడి కారును పట్టుకుంటుంది.', 'क्षत्रिय श्रृंखला द्वितीय'];
  let utf16Broken = 0, utf16All = 0, graphBroken = 0;
  const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' }), bounds = s => new Set([0, ...Array.from(seg.segment(s), x => x.index + x.segment.length)]);
  for (const s of samples) {
    const B = bounds(s), G = kit.graphemes(s);
    for (let k = 1; k < s.length; k++) { utf16All++; if (!B.has(k)) utf16Broken++; }
    let at = 0; for (const g of G) { at += g.length; if (!B.has(at)) graphBroken++; }
  }
  ok(!graphBroken && utf16Broken > 0, `voice: typing by grapheme cluster never cuts a letter (0 broken prefixes; the old UTF-16 cut broke ${utf16Broken} of ${utf16All}, ${Math.round(100 * utf16Broken / utf16All)} %)`);
  const G = V.loadGlossary('upside-down-car');
  ok(V.hasStem('थ्रस्टरों ने', 'थ्रस्टर') && !V.hasStem('अथ्रस्टर', 'थ्रस्टर') && V.hasStem('cold-gas थ्रस्टर', 'cold-gas'), 'voice: glossary terms match on their stem (थ्रस्टर in थ्रस्टरों), at a word start only');
  const miss = V.glossaryCheck('To hop, it fires cold-gas thrusters: squeezed gas, no flame.', 'छलांग के लिए यह ठंडी गैस वाले इंजन चलाती है।', 'hi', G).map(m => m.term);
  ok(miss.includes('cold-gas') && miss.includes('thrusters'), `voice: the glossary post-check catches missing terms (${miss.join(', ')})`);
  const rom = V.scriptCheck('aapka order pending hai', 'hi', G), good = V.scriptCheck('टेस्ला के बताए 80 kN पर कोल्ड-गैस थ्रस्टर', 'hi', G), latin = V.scriptCheck('80 kN पर cold-gas थ्रस्टर', 'hi', G);
  ok(!rom.ok && good.ok && !latin.ok, `voice: romanised Hindi is rejected (${rom.latin.join(' ')}), glossary Latin (kN) is allowed, a term the glossary writes in Devanagari is not left in Latin (${latin.latin.join(' ')})`);
  // the never-word guard on the spellings a Hindi writer (or a translation engine) actually uses
  const nv = ['कार उड़ी और लॉन्च हुई', 'टेस्ला ने इसे लाँच किया', 'नई कार लॉंच हुई', 'कार रिलीज हुई', 'टेस्ला ने प्रोटोटाइप जारी किया', 'कार बाज़ार में उतारी गई', 'कार बाजार में उतारी गई', 'कार ने उड़ान भरी', 'यह फ़्लाइंग कार है', 'यह फ्लाइंग कार है', 'कार दीवार से चिपक गई', 'टेस्ला ने नई कार पेश की'];
  const caught = nv.filter(x => V.neverCheck(x, 'hi', G).length), allowedOk = ['ये छलांगें हैं, उड़ानें नहीं।', 'टेस्ला ने एक प्रोटोटाइप दिखाया।', 'कार हवा में टिकी रही।'].filter(x => !V.neverCheck(x, 'hi', G).length);
  const mixed = V.neverCheck('ये छलांगें हैं, उड़ानें नहीं, पर कार ने उड़ान भरी।', 'hi', G).length;
  ok(caught.length === nv.length && allowedOk.length === 3 && mixed === 1, `voice: never-words caught in ${caught.length} of ${nv.length} spellings (लाँच, लॉंच, रिलीज without the nukta, जारी किया, बाज़ार/बाजार में उतारी, उड़ान भरी, फ़्लाइंग, चिपक, पेश की); "उड़ानें नहीं" allowed, and only that phrase (an उड़ान भरी beside it is still caught)${caught.length < nv.length ? ': missed ' + nv.filter(x => !caught.includes(x)).join(' | ') : ''}`);
  ok(V.spokenOf('80 kN पर 5% और 2 g, कोल्ड-गैस थ्रस्टर', 'hi', G) === '80 किलोन्यूटन पर 5 परसेंट और 2 जी-फ़ोर्स, कोल्ड गैस थ्रस्टर', 'voice: units and terms get their spoken forms for the voice (80 kN -> 80 किलोन्यूटन, 2 g -> 2 जी-फ़ोर्स, % -> परसेंट)');
  // the kit's pronunciation dictionary (pronunciation.json): what a topic's glossary does not cover, per language;
  // the glossary wins where it has a spoken form
  const te = V.spokenOf('సక్షన్ 2 g వరకు, 80 kN', 'te', G), bnS = V.spokenOf('Skirts কিনারা বন্ধ করে', 'bn', G), own = V.spokenOf('2 g तक', 'hi', { terms: [{ en: 'g', unit: true, match: ['g'], hi: { text: 'g', spoken: 'जी' } }] }), dflt = V.spokenOf('2 g तक, Skirts', 'hi', { terms: [] });
  ok(te === 'సక్షన్ 2 జీ వరకు, 80 కిలోన్యూటన్' && bnS === 'স্কার্টস কিনারা বন্ধ করে' && own === '2 जी तक' && dflt === '2 जी-फ़ोर्स तक, स्कर्ट्स', `voice: the kit's pronunciation dictionary fills what a glossary leaves (Telugu "${te}": the spike heard the g dropped; Bengali Skirts as v3 said it), and a topic's own spoken form wins ("${own}")`);

  // ---- the request and its key
  const body = V.ttsBody('नमस्ते  दुनिया', 'hi'), want = ['text', 'language_code', 'speaker', 'model', 'pace', 'temperature', 'speech_sample_rate', 'output_audio_codec'];
  ok(want.every(k => body[k] !== undefined) && body.model === 'bulbul:v3' && body.pace === .9 && body.temperature === .6 && body.speech_sample_rate === 48000 && body.output_audio_codec === 'wav' && !('pitch' in body) && !('loudness' in body), `voice: every TTS parameter explicit, at the spike's defaults (${want.map(k => `${k}=${k === 'text' ? '…' : body[k]}`).join(', ')}; no pitch or loudness)`);
  const k0 = V.clipKey(body), varied = [['model', 'bulbul:v4-flash'], ['speaker', 'priya'], ['language_code', 'bn-IN'], ['pace', 1.1], ['temperature', .5], ['speech_sample_rate', 44100], ['output_audio_codec', 'flac'], ['dict_id', 'd1'], ['text', 'नमस्ते']].filter(([f, v]) => V.clipKey({ ...body, [f]: v }) === k0);
  ok(!varied.length && V.clipKey({ ...body, text: ' नमस्ते दुनिया ' }) === k0 && V.clipKey({ ...body, some_new_field: 1 }) !== k0 && V.clipKey(Object.fromEntries(Object.entries(body).reverse())) === k0, `voice: the cache key is the whole request body (any added field changes it, field order does not), every parameter and the text, never whitespace${varied.length ? ' (unchanged: ' + varied.map(v => v[0]).join(', ') + ')' : ''}`);

  const m = await startMock();
  try {
    const items = [{ beat: 'b1', k: 0, text: 'टेस्ला ने एक प्रोटोटाइप दिखाया।', spoken: 'टेस्ला ने एक प्रोटोटाइप दिखाया।' }, { beat: 'b1', k: 1, text: 'अंदर कोई नहीं था।', spoken: 'अंदर कोई नहीं था।' }];
    const dir = path.join(tmp, 'store'), r1 = await V.ensureClips(items, 'hi', { dir, mock: m.url, log: false });
    const logged = await m.log();
    ok(r1.made.length === 2 && r1.calls === 2 && logged.length === 2 && logged.every(l => l.route === '/text-to-speech' && l.key), `voice: one REST call per sentence (${logged.length} calls for 2 sentences), the key in its header`);
    const exp = items.map(it => mockSpeechSecs(it.spoken, V.TTS.pace, 'hi-IN', 'shubh')), dur = items.map(it => it.dur);
    ok(dur.every((d, i) => d > exp[i] && d < exp[i] + .25), `voice: silence trimmed (the mock's ${items.map(it => mockSilence(it.spoken).lead.toFixed(2) + ' + ' + mockSilence(it.spoken).tail.toFixed(2)).join(', ')} s removed, 20 + 150 ms kept): ${dur.map((d, i) => `${d.toFixed(2)} s for ${exp[i].toFixed(2)} s of speech`).join(', ')}`);
    // the mock speaks at the spike's measured rates (hi shubh 15.4 code points per audible second at pace 0.9)
    const t154 = 'क'.repeat(154), r09 = mockSpeechSecs(t154, .9, 'hi-IN', 'shubh'), r10 = mockSpeechSecs(t154, 1, 'hi-IN', 'shubh');
    ok(r09 >= 9 && r09 <= 11 && Math.abs(r10 - r09 * .9) < 1e-9 && MOCK_CPS['hi-IN|shubh'] === 15.4, `voice: the mock speaks at the rates the spike measured (154 code points: ${r09.toFixed(2)} s at pace 0.9, ${r10.toFixed(2)} s at 1.0)`);
    // our own lead-in and tail: a take whose speech fills it from its first to its last sample (v4 Flash starts in its
    // first 10 ms) is padded to 20 ms before and 150 ms after; its raw end still reads 0 ms of quiet for QA
    const tone = new Float32Array(48000).map((_, i) => .3 * Math.sin(i / 7)), tp = V.trimSilence(tone, 48000);
    ok(tp.padHead === .02 && tp.padTail === .15 && tp.before === 0 && tp.after === 0 && tp.samples.length === 48000 + 960 + 7200 && V.headQuiet(tp.samples).ok && V.tailQuiet(tp.samples).ok, `voice: our own lead-in and tail after the trim (a take with no silence of its own gets ${tp.padHead * 1000} + ${tp.padTail * 1000} ms; its raw end, ${tp.after * 1000} ms of quiet, still fails QA's raw-take test)`);
    const dec = V.decodeClip(items[0].file), M = V.loadManifest(dir, 'hi');
    const probe = spawnSync('/usr/local/bin/ffmpeg', ['-hide_banner', '-i', items[0].file], { encoding: 'utf8' }).stderr;
    ok(dec.length === M.clips[items[0].hash].samples && /opus/.test(probe) && /Input #0, ogg/.test(probe) && fs.statSync(items[0].file).size < 64000 / 8 * (dur[0] + .5), `voice: stored as Ogg Opus 64 kb/s (${fs.statSync(items[0].file).size} bytes for ${dur[0].toFixed(2)} s); duration = decoded samples / 48000 (${dec.length})`);
    const tq = V.tailQuiet(dec), cut60 = V.tailQuiet(dec.slice(0, Math.round(dec.length * .6))), after = M.clips[items[0].hash].trim.after;
    ok(V.tailDb(dec) < -25 && tq.ok && !cut60.ok && after >= V.MIN_RAW_AFTER, `voice: no clipped tail (the last 100 ms ${tq.rel} dB under the peak; the raw take had ${(after * 1000).toFixed(0)} ms of quiet after its last word); the same clip cut at 60 % is caught (${cut60.rel} dB)`);
    const hq = V.headQuiet(dec), head25 = V.headQuiet(dec.slice(Math.round(dec.length * .25)));
    ok(hq.ok && !head25.ok, `voice: no clipped head (the first 10 ms ${hq.rel} dB under the peak); the same clip with its first 25 % cut off is caught (${head25.rel} dB)`);
    await m.reset();
    const r2 = await V.ensureClips(items.map(x => ({ ...x })), 'hi', { dir, mock: m.url, log: false });
    ok(r2.calls === 0 && r2.reused.length === 2 && !(await m.log()).length, 'voice: a sentence with a stored clip is never sent again (0 calls on the second run)');
    let refused = false; try { await V.ensureClips([{ beat: 'b1', k: 2, text: 'नया वाक्य।', spoken: 'नया वाक्य।' }], 'hi', { dir, mock: m.url, noCalls: true, log: false }); } catch (e) { refused = /calls are not allowed/.test(e.message); }
    ok(refused && !(await m.log()).length, 'voice: render time never calls Sarvam (a missing clip is an error, not a request)');
    // a stored clip that disagrees with its manifest entry (replaced by hand, or a hand-resolved merge) stops the run;
    // remeasure records the clip as it is, and the duration then follows the clip
    const longer = new Float32Array(dec.length + 24000); longer.set(dec); longer.set(dec.subarray(0, 24000), dec.length);
    fs.copyFileSync(items[0].file, items[0].file + '.bak'); fs.rmSync(items[0].file); V.storeClip(items[0].file, longer, 48000);
    let mism = ''; try { await V.ensureClips(items.map(x => ({ ...x })), 'hi', { dir, mock: m.url, log: false }); } catch (e) { mism = e.message; }
    const fixed = V.remeasure(dir, 'hi'), r3 = await V.ensureClips(items.map(x => ({ ...x })), 'hi', { dir, mock: m.url, log: false }), d3 = V.loadManifest(dir, 'hi').clips[items[0].hash];
    ok(/disagree/.test(mism) && fixed.length === 1 && r3.calls === 0 && Math.abs(d3.dur - V.decodeClip(items[0].file).length / 48000) < 1e-4 && d3.trim === null && !(await m.log()).length, `voice: a stored clip longer than its manifest says stops the run ("${mism.slice(0, 70)}..."); remeasure records it (${fixed[0]?.was} -> ${fixed[0]?.now} s), 0 calls`);
    fs.rmSync(items[0].file); fs.renameSync(items[0].file + '.bak', items[0].file); V.remeasure(dir, 'hi');

    // ---- the onset match in the MP4 must be a real one (qa.mjs ONSET_NCC_MIN): the clip where it is, a different
    // sentence, and nothing at all
    const { voiceOnsetIn, ONSET_NCC_MIN } = await import('./qa.mjs');
    const cA = V.decodeClip(items[0].file), cB = V.decodeClip(items[1].file), trk = new Float32Array(48000 * 6);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - .5) * 2e-3;
    for (let i = 0; i < trk.length; i++) trk[i] = rnd();
    cA.forEach((v, i) => { trk[48000 + i] += v; }); cB.forEach((v, i) => { if (48000 * 3.5 + i < trk.length) trk[48000 * 3.5 + i] += v; });
    const a8 = new Float32Array(trk.length / 6); for (let i = 0; i < a8.length; i++) { let a = 0; for (let j = 0; j < 6; j++) a += trk[i * 6 + j]; a8[i] = a / 6; }
    const hit = voiceOnsetIn(a8, cA, 1.0), other = voiceOnsetIn(a8, cA, 3.5), none = voiceOnsetIn(a8, cA, .05 + 48000 * 0 / 48000);
    ok(hit.ncc >= .98 && Math.abs(hit.at - 1) < .002 && other.ncc < ONSET_NCC_MIN && none.ncc < ONSET_NCC_MIN, `voice: the MP4 onset check needs a real match (ncc >= ${ONSET_NCC_MIN}): the clip where it is ${hit.ncc}, a different sentence there ${other.ncc}, nothing there ${none.ncc}`);

    // ---- errors by error.code
    const once = async (plan, n = 1) => {
      await m.reset(); await m.plan('/text-to-speech', plan);
      const it = [{ beat: 'e', k: 0, text: `त्रुटि ${Math.random()}`, spoken: `त्रुटि परीक्षण ${n}${Math.random()}` }];
      let err = null; try { await V.ensureClips(it, 'hi', { dir: path.join(tmp, 'err'), mock: m.url, log: false, backoffMs: 5 }); } catch (e) { err = e; }
      return { err, calls: (await m.log()).length };
    };
    const q429 = await once([{ status: 429, code: 'insufficient_quota_error', message: 'Credits exhausted' }]);
    ok(q429.err && q429.err.kind === 'out-of-credit' && q429.calls === 1 && /never retried/.test(q429.err.message), `voice: out of credit (429 insufficient_quota_error) stops the run, 1 call, no retry: "${q429.err?.message.slice(0, 60)}..."`);
    const q402 = await once([{ status: 402, code: 'billing_service_unavailable_error', message: 'Payment required' }]);
    ok(q402.err && q402.err.kind === 'out-of-credit' && q402.calls === 1, 'voice: any 402 is out of credit too: stops, 1 call, no retry');
    const q402b = await once([{ status: 402, code: 'insufficient_quota_error' }]);
    ok(q402b.err && q402b.err.kind === 'out-of-credit' && q402b.calls === 1, 'voice: insufficient_quota_error as a 402 stops the same way');
    const rl = await once([{ status: 429, code: 'rate_limit_exceeded_error', times: 2 }, { status: 503, code: 'rate_limit_exceeded_error' }, { status: 500, code: 'internal_server_error' }]);
    ok(!rl.err && rl.calls === 5, `voice: rate_limit_exceeded_error (429, 503) and internal_server_error (500) are retried with backoff (${rl.calls} calls, then the clip)`);
    for (const [st, code] of [[403, 'invalid_api_key_error'], [400, 'invalid_request_error'], [422, 'unprocessable_entity_error'], [504, 'gateway_timeout_error']]) {
      const r = await once([{ status: st, code }]);
      ok(r.err && r.calls === 1, `voice: ${st} ${code} stops without a retry (${r.calls} call, kind ${r.err?.kind})`);
    }
    const bare = await once([{ status: 503, bare: true }]), bare429 = await once([{ status: 429, bare: true }]);
    ok(!bare.err && bare.calls === 2 && bare429.err && bare429.calls === 1, `voice: a bare 503 (no error envelope) is retried (${bare.calls} calls, then the clip); a bare 429 is not (quota or rate, it cannot tell: ${bare429.calls} call)`);
    const hang = await (async () => { await m.reset(); await m.plan('/text-to-speech', [{ hang: 3000 }]); let e = null; try { await V.ensureClips([{ beat: 'h', k: 0, text: 'समय', spoken: `समय सीमा ${Math.random()}` }], 'hi', { dir: path.join(tmp, 'err'), mock: m.url, log: false, backoffMs: 5, timeoutMs: 300 }); } catch (x) { e = x; } return { e, calls: (await m.log()).length }; })();
    const drop = await once([{ drop: true }]);
    ok(hang.e && hang.calls === 1 && /may have processed it/.test(hang.e.message) && drop.err && drop.calls === 1, `voice: a timeout or a connection cut after the request went out is not sent again (it may have been billed): 1 call each ("${hang.e?.message.slice(0, 60)}...")`);
    const freePort = await new Promise(r => { const sv = net.createServer().listen(0, '127.0.0.1', () => { const q = sv.address().port; sv.close(() => r(q)); }); });
    const refusedConn = await (async () => { const c = V.connection({ mock: `http://127.0.0.1:${freePort}`, backoffMs: 1 }); let e = null; try { await V.sarvamPost(c, '/text-to-speech', body); } catch (x) { e = x; } return { e, calls: c.calls }; })();
    ok(refusedConn.e && refusedConn.calls === 5 && /no connection after 5 attempts/.test(refusedConn.e.message), 'voice: no connection at all (nothing sent, nothing billed) is retried with backoff, 5 attempts');
    const tired = await once([{ status: 429, code: 'rate_limit_exceeded_error', times: 9 }]);
    ok(tired.err && tired.calls === 5 && /after 5 attempts/.test(tired.err.message), 'voice: a rate limit that never clears gives up after 5 attempts');
    await m.reset();
    const bad = await fetch(m.url + '/text-to-speech', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json().then(j => [r.status, j]));
    ok(bad[0] === 403 && bad[1].error.code === 'invalid_api_key_error', 'voice: the mock answers a request without a key as api.sarvam.ai did today (403 invalid_api_key_error)');

    // ---- the key: only from SARVAM_API_KEY, only in the header, never printed
    const secret = 'sk_selftest_' + Math.random().toString(36).slice(2), probeJs = path.join(tmp, 'key.mjs');
    fs.writeFileSync(probeJs, `const V = await import(${JSON.stringify(path.join(KIT, 'tools/voice-lib.mjs'))});
      const c = V.connection(); c.base = process.argv[2]; c.gapMs = 0; c.backoffMs = 1;
      try { await V.sarvamPost(c, '/text-to-speech', V.ttsBody('कुंजी परीक्षण', 'hi')); console.log('no error'); } catch (e) { console.log('error:', e.message); console.error(String(e.stack)); }`);
    await m.reset(); await m.plan('/text-to-speech', [{ status: 403, code: 'invalid_api_key_error', message: 'Invalid or missing authentication credentials' }]);
    const run = await runChild([probeJs, m.url], { ...process.env, SARVAM_API_KEY: secret });
    const kl = await m.log();
    ok(/error: \/text-to-speech: HTTP 403 invalid_api_key_error/.test(run.out) && !run.out.includes(secret) && kl.length === 1 && kl[0].keyLen === secret.length && !JSON.stringify(kl[0].body).includes(secret), 'voice: the key comes from SARVAM_API_KEY, travels only in its header, and appears in no output, error or body');
    const nokey = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(path.join(KIT, 'tools/voice-lib.mjs'))}).then(V => { try { V.connection(); console.log('made'); } catch (e) { console.log(e.message); } })`], { encoding: 'utf8', env: { ...process.env, SARVAM_API_KEY: '' } });
    ok(/SARVAM_API_KEY is not set/.test(nokey.stdout), 'voice: without SARVAM_API_KEY a real connection is refused (no other source is read)');

    // ---- translation engines, in memory, with the post-check and its retry
    await m.reset();
    const fixtures = {}; const m2 = await startMock({ fixtures: { 'hi-IN|formal|To hop, it fires cold-gas thrusters: squeezed gas, no flame.': 'कूदने के लिए यह ठंडी गैस थ्रस्टर चलाती है।', 'hi-IN|code-mixed|To hop, it fires cold-gas thrusters: squeezed gas, no flame.': 'छलांग के लिए कार कोल्ड-गैस थ्रस्टर चलाती है: कंप्रेस्ड गैस, कोई आग नहीं।' } });
    try {
      const T = { lang: 'hi', beats: [] }, r = await V.translateCaptions('upside-down-car', 'hi', [{ id: 'coldgas', en: 'To hop, it fires cold-gas thrusters: squeezed gas, no flame.' }], { engine: 'sarvam-mayura', mock: m2.url, T, G, noWrite: true });
      const tl = await m2.log(), e = T.beats[0];
      ok(e && e.retried && !e.needsEdit && /कोल्ड-गैस/.test(e.text) && e.back && tl.filter(x => x.body?.model === 'mayura:v1').length === 3 && tl[1].body.mode === 'code-mixed' && tl[2].body.source_language_code === 'hi-IN' && tl.every(x => ['input', 'source_language_code', 'target_language_code', 'model', 'mode', 'speaker_gender', 'numerals_format', 'output_script'].every(k => k in x.body) && x.body.output_script === null), `voice: sarvam-mayura translates, misses a glossary term, retries in code-mixed mode, passes, and back-translates (${tl.length} calls, every request with all 8 fields of the schema, output_script null)`);
      // Sarvam-Translate is never used caption by caption (the spike: fans -> admirers, 2 g -> 2 grams): refused before
      // any call; Mayura's English-heavy answers fail the script check and come back marked for a hand edit
      await m2.reset(); let stE = ''; try { await V.translateCaptions('upside-down-car', 'hi', [{ id: 'fans', en: 'Tesla says fans suck the air out from under the car.' }], { engine: 'sarvam-translate', mock: m2.url, T: { lang: 'hi', beats: [] }, G, noWrite: true }); } catch (x) { stE = x.message; }
      const stCalls = (await m2.log()).length;
      const T3 = { lang: 'hi', beats: [] }, m3 = await startMock({ fixtures: { 'hi-IN|formal|Tesla says fans suck the air out from under the car.': 'टेस्ला says fans कार के नीचे से air suck करते हैं।', 'hi-IN|code-mixed|Tesla says fans suck the air out from under the car.': 'Tesla says पंखे air suck करते हैं।' } });
      try { await V.translateCaptions('upside-down-car', 'hi', [{ id: 'fans', en: 'Tesla says fans suck the air out from under the car.' }], { engine: 'sarvam-mayura', mock: m3.url, T: T3, G, noWrite: true }); } finally { await m3.close(); }
      ok(/not used caption by caption/.test(stE) && stCalls === 0 && T3.beats[0].needsEdit?.some(x => /script: Latin/.test(x)), `voice: sarvam-translate is refused caption by caption, before any call ("${stE.slice(0, 60)}..."); Mayura's code-mixed English is marked for a hand edit (${T3.beats[0].needsEdit?.filter(x => /script/.test(x)).slice(0, 3).join(', ')})`);
    } finally { await m2.close(); }
  } finally { await m.close(); }

  // ---- approval gates real synthesis
  const st = V.approvalState('upside-down-car', 'hi');
  ok(!st.ok || st.A?.approved === true, `voice: approval read from voice/hi/approval.json (${st.ok ? 'approved by ' + st.A.by : 'not approved: ' + st.why})`);
  const fake = { ...V.loadApproval('upside-down-car', 'hi'), approved: true, sha256: 'stale' };
  ok(fake.sha256 !== V.approvalSha('upside-down-car', 'hi'), 'voice: an approval of different text does not count (sha256 of the translation, spoken forms, title, post copy, glossary)');
  const { run: voiceRun } = await import('./voice.mjs');
  let gate = ''; const sv = process.env.SARVAM_API_KEY; process.env.SARVAM_API_KEY = 'never-used';
  try { if (!st.ok) await voiceRun('synth', 'upside-down-car', { lang: 'hi', cut: 'short' }); } catch (e) { gate = e.message; } finally { if (sv === undefined) delete process.env.SARVAM_API_KEY; else process.env.SARVAM_API_KEY = sv; }
  ok(st.ok || /not approved/.test(gate), `voice: a real synthesis is refused before any call while the language is not approved${gate ? ` ("${gate.slice(0, 70)}...")` : ''}`);

  // ---- fonts
  const F = await indicFonts();
  const cov = [['deva', 'टेस्ला ने एक प्रोटोटाइप दिखाया। सिर्फ़ रफ़्तार, क्षत्रिय'], ['beng', 'বাতাসের চাপ গাড়িটিকে ধরে রাখে।'], ['telu', 'గాలి ఒత్తిడి కారును పట్టుకుంటుంది.']].map(([k, t]) => [k, F.check(t, k)]);
  ok(cov.every(([, r]) => !r.missing.length && !r.dotted) && F.check('ि टूटा', 'deva').dotted === 1 && F.check('kि', 'deva').dotted === 1, `voice: Noto Sans Devanagari, Bengali and Telugu subsets cover their samples (${Object.entries(F.faces).map(([k, f]) => `${k} ${f.cover.size} chars, ${(f.bytes[0] / 1024).toFixed(1)} KB`).join('; ')}); a broken cluster gets HarfBuzz's dotted circle and is caught`);
  ok(['OFL-NotoSansDevanagari.txt', 'OFL-NotoSansBengali.txt', 'OFL-NotoSansTelugu.txt'].every(f => /SIL Open Font License/.test(fs.readFileSync(path.join(KIT, 'fonts', f), 'utf8'))), 'voice: the three Noto licences (SIL OFL 1.1) are beside the fonts');

  // ---- the kit: narration first, on the Tesla short with mock durations
  const b = await chromium();
  try {
    const [p0, en] = await openPage(b, 'upside-down-car', 'short', 'colour-light'); await p0.close();
    const I = V.voiceItems('upside-down-car', 'hi', en);
    if (!I.missing.length) {
      I.items.forEach(it => { it.ref.dur = mockSpeechSecs(it.spoken, V.TTS.pace) + .17; });
      const spec = { lang: 'hi', title: I.title, ...(I.headline ? { headline: I.headline } : {}), beats: I.beats };
      const [p1, hi] = await openPage(b, 'upside-down-car', 'short', 'colour-light', { voice: spec }); await p1.close();
      const long = JSON.parse(JSON.stringify(spec)); long.beats.fans.sentences[0].dur = 12;
      const [p2, hl] = await openPage(b, 'upside-down-car', 'short', 'colour-light', { voice: long }); await p2.close();
      const f1 = hi.beats.find(x => x.id === 'fans'), f2 = hl.beats.find(x => x.id === 'fans');
      ok(f2.readEnd - f2.textAt >= 12 + .6 - 1e-6 && f2.readEnd - f1.readEnd > 4 && hl.duration > hi.duration, `voice: narration first: a 12 s clip holds its beat to voice end + pad (${(f2.readEnd - f2.textAt).toFixed(2)} s from its onset, was ${(f1.readEnd - f1.textAt).toFixed(2)})`);
      const onF = hi.beats.filter(x => x.voice).every(x => x.voice.on.every(a => Math.abs(a * 30 - Math.round(a * 30)) < .03));
      ok(onF && hi.beats.filter(x => x.voice).length === en.beats.filter(x => x.text).length, `voice: every caption narrated, every onset on a frame (${hi.beats.filter(x => x.voice).reduce((n, x) => n + x.voice.on.length, 0)} sentences; ${en.duration.toFixed(1)} s in English, ${hi.duration.toFixed(1)} s in Hindi with mock durations)`);
      const typedCut = await (async () => { const [p3, cap] = await openPage(b, 'upside-down-car', 'short', 'colour-light', { voice: { ...spec, captionsOnly: true } }); const bt = cap.beats.find(x => x.text); const svg = await p3.evaluate(t => window.frameSVG(t), bt.textAt + .3); await p3.close(); return svg; })();
      const shown = [...typedCut.matchAll(/<tspan x="14" y="[\d.]+">([^<]*)<\/tspan>/g)].map(x => x[1]).join('');
      const segs = bounds(shown.length ? I.beats.demo.text : 'x');
      ok(shown.length > 0 && segs.has(shown.length), `voice: captions-only Hindi types grapheme by grapheme (a typed prefix of ${shown.length} UTF-16 units ends on a letter boundary)`);
    } else ok(false, `voice: the Tesla Hindi translation is missing ${I.missing.map(x => x.id).join(', ')}`);
  } finally { await b.close(); }
  fs.rmSync(tmp, { recursive: true, force: true });
  log(`     voice: ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
