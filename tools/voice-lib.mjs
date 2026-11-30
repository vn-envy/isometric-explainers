// The kit's voice step, as a library (tools/voice.mjs is its command line; make.mjs --lang calls it).
//
//   English caption (v1: the beat's `say` is its caption) --translate--> the caption in the language (engine 'file':
//   written into the topic by the session; 'sarvam-mayura': Sarvam's /translate; never Sarvam-Translate caption by
//   caption, which the spike caught making science errors) --checks-->
//   every glossary term present (matched on its stem), no romanised or untranslated Latin --> the review sheet
//   (voice/<lang>/review.md: English, translation, back-translation) --> approval (voice/<lang>/approval.json,
//   approved: true for exactly this text) --> sentences (. ! ? and the danda) --> ONE REST call per sentence to
//   Sarvam's /text-to-speech, every parameter explicit (bulbul:v3, pace 0.9) --> silence trimmed, our own lead-in and
//   tail padded on --> stored once as Ogg Opus 64 kb/s
//   (voice/<lang>/<sha256>.opus + manifest.json) --> durations from the decoded stored clip --> the kit's timeline.
//
// The stored clip is the source of truth: Sarvam is called only for a hash that has no clip, never at render time,
// and a re-render from a fresh clone makes 0 calls. The key is read ONLY from SARVAM_API_KEY and never printed. Errors
// are handled by error.code: insufficient_quota_error (any status) or a 402 stops the run and is never retried;
// rate_limit_exceeded_error, internal_server_error and a bare 503 are retried with backoff; a timeout or a cut
// connection stops (the request may have been billed); everything else stops.
// A --mock run talks to tools/sarvam-mock.mjs with a dummy key and stores its clips in out/.voice-mock/ (gitignored),
// never in the topic: mock audio can never be committed or published.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { sceneDir, KIT, OUT, FFMPEG, readJSON, writeJSON, log } from './lib.mjs';

/* ---------- languages and the fixed request ---------- */
export const LANGS = {
  hi: { code: 'hi-IN', name: 'Hindi', script: 'deva', speaker: 'shubh', gender: 'Male' },
  bn: { code: 'bn-IN', name: 'Bengali', script: 'beng', speaker: 'shubh', gender: 'Male' },
  te: { code: 'te-IN', name: 'Telugu', script: 'telu', speaker: 'shubh', gender: 'Male' },
};
/** every text-to-speech request sends ALL of these explicitly (on REST an omitted model falls back to v3, the stream
 *  and WebSocket schemas say v2, and default speakers differ by model). shubh is v3's default voice and one of its
 *  recommended Hindi and Telugu voices; v3's short-name voices work across languages, so one narrator can serve all
 *  three. Pace 0.9: the real spike (docs/strategy/indic-voiceovers-spike-2026-10-16.md, 16 Oct 2026, 147 v3 calls)
 *  measured every voice at 0.9, where hi shubh reads 15.4 code points per audible second (12.7-17.9 per clip);
 *  temperature 0.6 is Sarvam's default, sent anyway (0.01 did not make takes repeatable). pitch and loudness are not
 *  sent (they work on v3, but the docs say v2 only; loudness is our mix's job).
 *  speech_sample_rate goes as the JSON number 48000, as Sarvam's own REST cURL example sends it (rest-api docs) and as
 *  the spike sent it (scripts/voice-spike/results/calls.jsonl: every one of its 234 TTS calls answered 200, 180 clips
 *  checked at 48,000 Hz); its OpenAPI file types it as a string enum ("48000"). If the API ever answers 422 naming it,
 *  nothing is billed: set it to '48000' here (the cache key reads it as a number either way, so no stored clip is
 *  re-made). */
export const TTS = { model: 'bulbul:v3', pace: 0.9, temperature: 0.6, speech_sample_rate: 48000, output_audio_codec: 'wav' };
/** Sarvam's server-side pronunciation dictionary (dict_id): none. The kit keeps its per-language dictionary in the
 *  repo (pronunciation.json, applied by spokenOf before the request), so what the voice is given is in the review
 *  sheet and in the request text, and a dictionary change re-keys exactly the sentences it changes. If a word ever
 *  needs Sarvam's own dictionary, its id goes into every request and its version into every cache key here. */
export const DICT = { id: null, version: 'none' };
export const SARVAM = 'https://api.sarvam.ai';
export const MAX_TTS_CHARS = 2500;
/** v3 on the Starter plan allows 30 requests a minute: one call every 2.1 s at most (the mock needs no spacing) */
export const MIN_GAP_MS = 2100;
export const STORE_CODEC = { codec: 'libopus', bitrate: '64k', rate: 48000, channels: 1 };
/** silence trimming: 10 ms windows; speech is a window within `range` dB of the loudest and above `floor` dBFS; the
 *  stored clip starts exactly `lead` s before the first speech window and ends exactly `release` s after the last
 *  (pad: digital silence is added where the raw take had less: the spike saw v3 leave 0-0.9 s of its own silence and
 *  v4 Flash start speech in its first 10 ms, so the lead-in and the tail are always ours, never the take's) */
export const TRIM = { win: .01, range: 40, floor: -55, lead: .02, release: .15, pad: true };
/** a stored clip and its manifest entry agree when their lengths differ by at most this (1 ms) */
export const LEN_TOL = .001;
/** a raw take must end with at least this much quiet after its last speech window: a take whose speech runs to its
 *  very end may be cut off mid-word (the stored clip then ends without its release) */
export const MIN_RAW_AFTER = .03;

/* ---------- text ---------- */
export const norm = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
const SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export const graphemes = s => Array.from(SEG.segment(s), x => x.segment);
/** abbreviations that never end a sentence (titles before a name, e.g., i.e., vs.); a company suffix (Inc.) does end
 *  one when another sentence follows */
const ABBR = /(?:^|[\s(])(?:Dr|Mr|Mrs|Ms|St|vs|approx|No|Fig|e\.g|i\.e)\.$/i;
/** sentences: split after . ! ? and the danda (। ॥), when followed by a space or the end (closing quotes and brackets
 *  stay with their sentence); never inside a number (2.5) or after a known abbreviation (Inc.) */
export function splitSentences(text) {
  const t = norm(text), out = [];
  let cur = '';
  const chars = [...t];
  for (let i = 0; i < chars.length; i++) {
    cur += chars[i];
    if (!'.!?।॥'.includes(chars[i])) continue;
    let j = i + 1;
    while (j < chars.length && `'"’”)]»`.includes(chars[j])) { cur += chars[j]; j++; }
    const end = j >= chars.length || chars[j] === ' ';
    if (!end) { i = j - 1; continue; }
    if (chars[i] === '.' && ABBR.test(cur.trim())) { i = j - 1; continue; }
    out.push(cur.trim()); cur = ''; i = j - 1;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* ---------- the glossary (topics/<slug>/glossary.json) ---------- */
export function glossaryFile(slug) { return path.join(sceneDir(slug), 'glossary.json'); }
export function loadGlossary(slug) { const f = glossaryFile(slug); return fs.existsSync(f) ? readJSON(f) : { terms: [] }; }
const isWordChar = c => /[\p{L}\p{M}\p{N}]/u.test(c);
/** does `text` contain `stem` at the start of a word? Suffixes may follow (Bengali and Telugu attach them; Hindi adds
 *  plural and case endings: थ्रस्टर matches थ्रस्टरों) */
export function hasStem(text, stem) {
  const t = norm(text).toLowerCase(), s = norm(stem).toLowerCase();
  if (!s) return false;
  for (let i = t.indexOf(s); i >= 0; i = t.indexOf(s, i + 1)) {
    const before = i ? [...t.slice(0, i)].pop() : '';
    if (!before || !isWordChar(before)) return true;
  }
  return false;
}
/** English source matches a term (case-insensitive, whole words) */
function enHas(en, m) { const re = new RegExp(`(^|[^A-Za-z0-9])${m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^A-Za-z0-9]|$)`, 'i'); return re.test(en); }
/** the glossary post-check: every term whose English form is in the source must appear in the translation (any of
 *  its stems for the language). Returns the misses */
export function glossaryCheck(en, text, lang, G) {
  const misses = [];
  for (const term of G.terms || []) {
    const L = term[lang]; if (!L) continue;
    const match = term.match || [term.en];
    if (!match.some(m => enHas(en, m))) continue;
    const stems = L.stems || [L.text];
    // a unit follows its number (5%, 80 kN): it is found anywhere; a term must start a word
    const found = term.unit ? stems.some(s => norm(text).includes(norm(s))) : stems.some(s => hasStem(text, s));
    if (!found) misses.push({ term: term.en, want: L.text, stems });
  }
  return misses;
}
/** Latin tokens a translation may keep: the glossary's Latin forms for the language (cold-gas, kN, COPV, g, F1 ...) */
export function latinAllowed(lang, G) {
  const ok = new Set();
  for (const term of G.terms || []) {
    const L = term[lang]; if (!L) continue;
    for (const s of [L.text, ...(L.stems || [])]) for (const tok of String(s).match(/[A-Za-z][A-Za-z0-9²³/-]*/g) || []) ok.add(tok.toLowerCase());
  }
  return ok;
}
/** the script check: a translation must be in the language's script. Latin words other than the glossary's allowed
 *  terms are rejected (romanised Indic, "aapka order pending hai", degrades Sarvam's voice; untranslated English is
 *  a miss), and at least 60 % of the letters must be in the target script */
export function scriptCheck(text, lang, G) {
  const sc = { deva: /[ऀ-ॿ]/u, beng: /[ঀ-৿]/u, telu: /[ఀ-౿]/u }[LANGS[lang].script];
  const ok = latinAllowed(lang, G), latin = [];
  for (const tok of norm(text).match(/[A-Za-z][A-Za-z0-9²³/-]*/g) || []) if (!ok.has(tok.toLowerCase())) latin.push(tok);
  const letters = [...norm(text)].filter(c => /\p{L}/u.test(c)), native = letters.filter(c => sc.test(c)).length;
  const share = letters.length ? native / letters.length : 0;
  return { ok: !latin.length && share >= .6, latin, share: +share.toFixed(2) };
}
/* ---------- the kit's pronunciation dictionary (pronunciation.json) ---------- */
export const DICT_FILE = path.join(KIT, 'pronunciation.json');
let DICTS = null;
/** the kit's per-language pronunciation dictionary: {units: {kN: ...}, words: {Skirts: ...}} for a language, or null.
 *  A topic's glossary spoken form wins over it (spokenOf applies the glossary first) */
export function pronunciation(lang) {
  if (!DICTS) DICTS = fs.existsSync(DICT_FILE) ? readJSON(DICT_FILE) : { langs: {} };
  return (DICTS.langs || {})[lang] || null;
}
/** the words the voice is given for a sentence on screen: the glossary's spoken forms for the language replace their
 *  on-screen forms (units and Latin terms get a pronunciation in the script; 80 kN -> 80 किलोन्यूटन), then the kit's
 *  pronunciation dictionary does the same for whatever the glossary does not cover (Telugu 2 g -> 2 జీ, which the
 *  spike heard dropped), and integers of five digits or more get grouping commas, as Sarvam asks. A translation entry
 *  may give `spoken` explicitly. */
export function spokenOf(sentence, lang, G) {
  let s = norm(sentence);
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const apply = subs => {
    subs.sort((a, b) => b[0].length - a[0].length);
    for (const [from, to, unit] of subs) {
      // a unit follows a number (80 kN, 5%, 2 g); a term stands on its own (cold-gas)
      const re = unit ? new RegExp(`(\\d)\\s?${esc(from)}(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'gu') : new RegExp(`(^|[^\\p{L}\\p{M}\\p{N}])${esc(from)}(?=$|[^\\p{L}\\p{M}\\p{N}])`, 'gu');
      s = s.replace(re, (m, pre) => (unit ? pre + ' ' : pre) + to);
    }
  };
  const subs = [];
  for (const term of G.terms || []) { const L = term[lang]; if (L && L.spoken && L.text && L.spoken !== L.text) subs.push([L.text, L.spoken, !!term.unit]); }
  apply(subs);
  const D = pronunciation(lang);
  if (D) apply([...Object.entries(D.units || {}).map(([f, t]) => [f, t, true]), ...Object.entries(D.words || {}).map(([f, t]) => [f, t, false])]);
  s = s.replace(/\b\d{5,}\b/g, d => Number(d).toLocaleString('en-US'));
  return norm(s);
}

/* ---------- the topic's voice folder ---------- */
export const voiceDir = (slug, lang) => path.join(sceneDir(slug), 'voice', lang);
export const translationFile = (slug, lang) => path.join(voiceDir(slug, lang), 'translation.json');
export const approvalFile = (slug, lang) => path.join(voiceDir(slug, lang), 'approval.json');
export const reviewFile = (slug, lang) => path.join(voiceDir(slug, lang), 'review.md');
/** clips: the topic's store (committed), or for a mock run out/.voice-mock/<slug>/<lang> (gitignored, never published) */
export const storeDir = (slug, lang, mock) => (mock ? path.join(OUT, '.voice-mock', slug, lang) : voiceDir(slug, lang));
export function loadTranslation(slug, lang) {
  const f = translationFile(slug, lang);
  return fs.existsSync(f) ? readJSON(f) : { lang, beats: [] };
}
export const findEntry = (T, id, en) => (T.beats || []).find(b => b.id === id && norm(b.en) === norm(en));
/** the sentences of a translated caption, with what the voice is given for each */
export function sentencesOf(entry, lang, G) {
  const shown = splitSentences(entry.text);
  const spoken = entry.spoken ? (Array.isArray(entry.spoken) ? entry.spoken.map(norm) : splitSentences(entry.spoken)) : shown.map(s => spokenOf(s, lang, G));
  if (spoken.length !== shown.length) throw new Error(`beat ${entry.id}: ${shown.length} sentence(s) on screen but ${spoken.length} spoken`);
  return shown.map((s, k) => ({ text: s, spoken: spoken[k] }));
}

/* ---------- approval: approved:true for exactly this text, by a person ---------- */
/** the hash the approval covers: every caption on screen, what the voice is given, the title, each cut's own
 *  headline (headlines.<cut>), the post copy and the glossary's forms for the language. Any change voids the approval. */
export function approvalSha(slug, lang) {
  const T = loadTranslation(slug, lang), G = loadGlossary(slug);
  const beats = (T.beats || []).map(b => ({ id: b.id, en: norm(b.en), text: norm(b.text), spoken: sentencesOf(b, lang, G).map(x => x.spoken) }));
  const terms = (G.terms || []).map(t => ({ en: t.en, l: t[lang] || null }));
  const heads = T.headlines ? Object.fromEntries(Object.entries(T.headlines).map(([c, h]) => [c, { en: norm(h.en), text: norm(h.text) }])) : null;
  return crypto.createHash('sha256').update(JSON.stringify({ lang, title: T.title ? norm(T.title.text) : null, ...(heads ? { headlines: heads } : {}), post: T.post || null, beats, terms })).digest('hex');
}
export function loadApproval(slug, lang) { const f = approvalFile(slug, lang); return fs.existsSync(f) ? readJSON(f) : null; }
/** approved = approved:true AND it covers the current text (an approval of an older translation does not count) */
export function approvalState(slug, lang) {
  const A = loadApproval(slug, lang), sha = approvalSha(slug, lang);
  if (!A) return { ok: false, why: 'no approval.json', sha };
  if (A.approved !== true) return { ok: false, why: 'approved is not true', sha, A };
  if (A.sha256 !== sha) return { ok: false, why: 'the translation changed after it was approved: review it again', sha, A };
  return { ok: true, sha, A };
}
/** reset the flag to approved:false for the current text (written with every new review sheet) */
export function writePendingApproval(slug, lang) {
  const sha = approvalSha(slug, lang), A = loadApproval(slug, lang);
  if (A && A.sha256 === sha) return A;
  const out = { lang, approved: false, by: null, on: null, sha256: sha, note: `Set by \`node tools/voice.mjs approve ${slug} --lang ${lang} --by "<name>"\` after reading review.md. No ${LANGS[lang].name} audio is synthesized for real or published while approved is not true for exactly this text (any edit resets it).`, ...(A && A.approved ? { previous: { by: A.by, on: A.on, sha256: A.sha256 } } : {}) };
  writeJSON(approvalFile(slug, lang), out);
  return out;
}

/* ---------- Sarvam over plain fetch ---------- */
export class SarvamError extends Error {
  constructor(msg, o) { super(msg); Object.assign(this, o); this.name = 'SarvamError'; }
}
/** by error.code, never by HTTP status alone (Sarvam's pages disagree: the billing page says an empty balance returns
 *  402, the errors page maps insufficient_quota_error to 429, the OpenAPI lists 429 and no 402) */
export function classify(status, code) {
  if (code === 'insufficient_quota_error' || status === 402) return { kind: 'out-of-credit', retry: false };
  if (code === 'rate_limit_exceeded_error' || code === 'internal_server_error') return { kind: 'transient', retry: true };
  // a bare 503 (no error envelope: a gateway, not the model) is retried, as Sarvam's docs say for 503; a bare 429 is
  // not (it could be the quota as well as the rate)
  if (status === 503 && !code) return { kind: 'transient', retry: true };
  if (code === 'invalid_api_key_error' || code === 'authentication_error') return { kind: 'auth', retry: false };
  if (code === 'invalid_request_error' || code === 'unprocessable_entity_error') return { kind: 'request', retry: false };
  return { kind: 'unknown', retry: false };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
/** a connection: the real API (key from SARVAM_API_KEY only) or the mock (a dummy key; the real key is never sent) */
export function connection(o = {}) {
  if (o.mock) return { base: o.mock, key: 'mock-not-a-key', mock: true, gapMs: 0, backoffMs: o.backoffMs ?? 20, timeoutMs: o.timeoutMs ?? 120000, calls: 0, last: 0 };
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new SarvamError('SARVAM_API_KEY is not set in this session\'s environment (it is never read from anywhere else)', { kind: 'auth' });
  return { base: SARVAM, key, mock: false, gapMs: o.gapMs ?? MIN_GAP_MS, backoffMs: o.backoffMs ?? 1000, timeoutMs: o.timeoutMs ?? 120000, calls: 0, last: 0 };
}
/** never let the key reach a log line, a file or an error message */
export const redact = (s, conn) => (conn && conn.key && !conn.mock ? String(s).split(conn.key).join('[redacted]') : String(s));
export async function sarvamPost(conn, route, body, o = {}) {
  const tries = o.tries ?? 5;
  for (let attempt = 1; ; attempt++) {
    const wait = conn.last + conn.gapMs - Date.now(); if (wait > 0) await sleep(wait);
    conn.last = Date.now(); conn.calls++;
    let status = 0, json = null, text = '', headers = null;
    try {
      const r = await fetch(conn.base + route, { method: 'POST', headers: { 'api-subscription-key': conn.key, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(o.timeoutMs ?? conn.timeoutMs ?? 120000) });
      status = r.status; headers = r.headers; text = await r.text();
      try { json = JSON.parse(text); } catch { json = null; }
      if (r.ok && json && !json.error) return json;
    } catch (e) {
      // no answer. Retried only when no connection was made (nothing can have been billed); a timeout or a connection
      // cut after the request went out may have been processed, and billed, so the run stops: running it again calls
      // only the sentences that have no stored clip
      const c = e.cause?.code || e.code || '', before = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH'].includes(c);
      if (!before) throw new SarvamError(`${route}: ${e.name === 'TimeoutError' || e.name === 'AbortError' ? `no answer in ${((o.timeoutMs ?? conn.timeoutMs ?? 120000) / 1000).toFixed(1)} s` : `the connection failed after the request was sent (${redact(c || e.message, conn)})`}: Sarvam may have processed it (and billed it), so it is not sent again here. Nothing was stored for it; run again, and only sentences without a stored clip are called.`, { kind: 'network', status: 0 });
      if (attempt >= tries) throw new SarvamError(`${route}: no connection after ${attempt} attempts (${redact(c, conn)})`, { kind: 'network', status: 0 });
      await sleep(conn.backoffMs * 2 ** (attempt - 1)); continue;
    }
    const err = (json && json.error) || {}, code = err.code || null, cls = classify(status, code);
    const what = `${route}: HTTP ${status} ${code || '(no error.code)'}${err.message ? ': ' + redact(err.message, conn).slice(0, 200) : ''}${err.request_id ? ` (request_id ${err.request_id})` : ''}`;
    if (cls.kind === 'out-of-credit') throw new SarvamError(`OUT OF CREDIT, the run stops and is never retried: ${what}. Top up the Sarvam balance (prepaid credits), then run again: clips already stored are not paid for twice.`, { kind: cls.kind, status, code, request_id: err.request_id });
    if (cls.retry && attempt < tries) {
      const ra = Number(headers?.get?.('retry-after')) || 0;
      await sleep(Math.min(60000, Math.max(ra * 1000, conn.backoffMs * 2 ** (attempt - 1)))); continue;
    }
    throw new SarvamError(`${cls.retry ? `still failing after ${attempt} attempts: ` : ''}${what}`, { kind: cls.kind, status, code, request_id: err.request_id });
  }
}

/* ---------- WAV in, trim, Opus out ---------- */
/** a PCM WAV (16/24/32-bit int or 32-bit float, any channels) -> mono Float32 at its rate */
export function parseWav(buf) {
  if (buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw new Error('not a RIFF WAVE file');
  let p = 12, fmt = null, data = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString('latin1', p, p + 4); let size = buf.readUInt32LE(p + 4);
    if (id === 'data' && (size === 0 || size === 0xffffffff || p + 8 + size > buf.length)) size = buf.length - p - 8;   // streamed WAVs leave the size open
    if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(p + 8), ch: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === 'data') { data = buf.subarray(p + 8, p + 8 + size); break; }
    p += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV without fmt or data');
  const B = fmt.bits / 8, n = Math.floor(data.length / (B * fmt.ch)), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let acc = 0;
    for (let c = 0; c < fmt.ch; c++) {
      const o = (i * fmt.ch + c) * B;
      acc += fmt.tag === 3 ? data.readFloatLE(o) : B === 2 ? data.readInt16LE(o) / 32768 : B === 3 ? data.readIntLE(o, 3) / 8388608 : B === 4 ? data.readInt32LE(o) / 2147483648 : (data[o] - 128) / 128;
    }
    out[i] = acc / fmt.ch;
  }
  return { rate: fmt.rate, channels: fmt.ch, bits: fmt.bits, samples: out };
}
export function writeWav(file, samples, rate = 48000) {
  const n = samples.length, pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat([h, pcm]));
}
/** the audio of a /text-to-speech response: `audios` is an array of base64 WAVs; one entry is the usual case, several
 *  complete WAVs are joined end to end, and base64 pieces of one file (no RIFF header after the first) are joined
 *  before decoding, as Sarvam's own example does */
export function audioOf(resp) {
  const parts = (resp.audios || []).map(a => Buffer.from(a, 'base64'));
  if (!parts.length) throw new Error('response has no audios');
  if (parts.length === 1 || parts.slice(1).some(p => p.toString('latin1', 0, 4) !== 'RIFF')) return parseWav(parts.length === 1 ? parts[0] : Buffer.from((resp.audios || []).join(''), 'base64'));
  const ws = parts.map(parseWav);
  if (ws.some(w => w.rate !== ws[0].rate)) throw new Error('audios at different sample rates');
  const n = ws.reduce((k, w) => k + w.samples.length, 0), out = new Float32Array(n); let o = 0;
  ws.forEach(w => { out.set(w.samples, o); o += w.samples.length; });
  return { ...ws[0], samples: out, parts: ws.length };
}
/** trim leading and trailing silence (TRIM): 10 ms windows; speech is a window within 40 dB of the loudest (and above
 *  -55 dBFS); the result starts 20 ms before the first and ends 150 ms after the last (a breath and the release are
 *  not clipped), padded with digital silence where the raw take had less (padHead / padTail, in s).
 *  before / after: how much quiet the RAW take had before its first and after its last speech window (a take whose
 *  speech runs to its very end, after < MIN_RAW_AFTER, may be cut off: QA fails it, padded or not) */
export function trimSilence(x, rate) {
  const W = Math.round(rate * TRIM.win), n = Math.floor(x.length / W), db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let j = i * W; j < (i + 1) * W; j++) a += x[j] * x[j]; db[i] = 10 * Math.log10(a / W + 1e-12); }
  const peak = Math.max(...db), th = Math.max(TRIM.floor, peak - TRIM.range);
  let a = 0; while (a < n && db[a] < th) a++;
  let b = n - 1; while (b > a && db[b] < th) b--;
  if (a >= n) throw new Error('the clip is silent');
  const L = Math.round(TRIM.lead * rate), Rl = Math.round(TRIM.release * rate), e = (b + 1) * W;
  const s0 = Math.max(0, a * W - L), s1 = Math.min(x.length, e + Rl), ph = TRIM.pad ? Math.max(0, L - a * W) : 0, pt = TRIM.pad ? Math.max(0, e + Rl - x.length) : 0;
  const out = new Float32Array(ph + (s1 - s0) + pt); out.set(x.subarray(s0, s1), ph);
  return { samples: out, head: +(s0 / rate).toFixed(4), tail: +((x.length - s1) / rate).toFixed(4), raw: +(x.length / rate).toFixed(4), peakDb: +peak.toFixed(1),
    before: +((a * W) / rate).toFixed(4), after: +((x.length - e) / rate).toFixed(4), padHead: +(ph / rate).toFixed(4), padTail: +(pt / rate).toFixed(4) };
}
/** the start of a stored clip, checked on its decoded samples: its first 10 ms window is quiet (at least 30 dB under
 *  the clip's loudest window, or under -50 dBFS). Every stored clip starts with 20 ms of lead-in (TRIM), so a clip
 *  that starts loud lost its first word (cut by hand, or by a merge) */
export function headQuiet(x, rate = 48000) {
  const W = Math.round(rate * TRIM.win); let peak = -120;
  const win = i => { let a = 0; for (let j = i; j < i + W; j++) a += x[j] * x[j]; return 10 * Math.log10(a / W + 1e-12); };
  for (let i = 0; i + W <= x.length; i += W) peak = Math.max(peak, win(i));
  const first = x.length >= W ? win(0) : -120, rel = +(first - peak).toFixed(1);
  return { rel, abs: +first.toFixed(1), ok: rel <= -30 || first <= -50 };
}
/** the end of a stored clip, checked on its decoded samples: every 10 ms window of its last 100 ms is quiet (at least
 *  30 dB under the clip's loudest window, or under -50 dBFS). A trimmed clip keeps 150 ms of release after its last
 *  speech window, so a clip whose end is loud was cut (by hand, a merge, or a take that ended mid-word). Returns the
 *  loudest of those windows relative to the peak, in dB */
export function tailQuiet(x, rate = 48000) {
  const W = Math.round(rate * TRIM.win); let peak = -120;
  const win = i => { let a = 0; for (let j = i; j < i + W; j++) a += x[j] * x[j]; return 10 * Math.log10(a / W + 1e-12); };
  for (let i = 0; i + W <= x.length; i += W) peak = Math.max(peak, win(i));
  let worst = -120;
  for (let i = Math.max(0, x.length - 10 * W); i + W <= x.length; i += W) worst = Math.max(worst, win(i));
  const rel = +(worst - peak).toFixed(1);
  return { rel, abs: +worst.toFixed(1), ok: rel <= -30 || worst <= -50 };
}
function ff(argv) { const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...argv], { maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(`ffmpeg ${argv.join(' ')}: ${String(r.stderr).slice(-800)}`); return r.stdout; }
/** a stored clip decoded (48 kHz mono float): the durations and the mix use exactly this */
export function decodeClip(file) {
  const raw = ff(['-i', file, '-f', 'f32le', '-ac', '1', '-ar', '48000', '-']);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4).slice();
}
/** encode once to Ogg Opus 64 kb/s mono 48 kHz, then measure the stored clip by decoding it (samples / rate) */
export function storeClip(file, samples, rate) {
  const tmp = file + '.tmp.wav';
  writeWav(tmp, samples, rate);
  try { ff(['-y', '-i', tmp, '-c:a', STORE_CODEC.codec, '-b:a', STORE_CODEC.bitrate, '-ar', String(STORE_CODEC.rate), '-ac', String(STORE_CODEC.channels), '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', file]); }
  finally { fs.rmSync(tmp, { force: true }); }
  const dec = decodeClip(file);
  return { samples: dec.length, dur: +(dec.length / 48000).toFixed(4), bytes: fs.statSync(file).size };
}
/** how the last 30 ms compare with the clip's loudest 10 ms: a clip cut off mid-word ends loud */
export function tailDb(x, rate = 48000) {
  const W = Math.round(rate / 100); let peak = -120;
  for (let i = 0; i + W <= x.length; i += W) { let a = 0; for (let j = i; j < i + W; j++) a += x[j] * x[j]; peak = Math.max(peak, 10 * Math.log10(a / W + 1e-12)); }
  const T = Math.round(.03 * rate); let a = 0; for (let j = x.length - T; j < x.length; j++) a += x[j] * x[j];
  return +(10 * Math.log10(a / T + 1e-12) - peak).toFixed(1);
}

/* ---------- the clip store ---------- */
/** the full request for one sentence: every parameter explicit */
export function ttsBody(text, lang, o = {}) {
  return { text: norm(text), language_code: LANGS[lang].code, speaker: o.speaker || LANGS[lang].speaker, model: TTS.model, pace: TTS.pace, temperature: TTS.temperature, speech_sample_rate: TTS.speech_sample_rate, output_audio_codec: TTS.output_audio_codec, ...(DICT.id ? { dict_id: DICT.id } : {}) };
}
/** the cache key: sha256 of the WHOLE request body (every field, in sorted order, the text normalised: a field added
 *  to the request later changes the key by itself), the dictionary version, the stored codec (codec, bitrate, rate,
 *  channels) and the trim parameters */
export function clipKey(body) {
  // the sample rate is keyed as a number whichever JSON type goes on the wire (Sarvam's cURL examples send a number,
  // its OpenAPI types it as a string enum): switching the wire type never re-bills a stored clip
  const req = Object.fromEntries(Object.keys(body).sort().map(f => [f, f === 'text' ? norm(body.text) : f === 'speech_sample_rate' ? Number(body[f]) : body[f]]));
  const k = { v: 2, endpoint: '/text-to-speech', request: req, dict_version: DICT.version, store: STORE_CODEC, trim: TRIM };
  return crypto.createHash('sha256').update(JSON.stringify(k)).digest('hex');
}
export function loadManifest(dir, lang, mock) {
  const f = path.join(dir, 'manifest.json');
  return fs.existsSync(f) ? readJSON(f) : { lang, provider: mock ? 'mock (tools/sarvam-mock.mjs): NOT Sarvam audio, never publish' : 'sarvam', store: `Ogg Opus ${STORE_CODEC.bitrate}b/s mono 48 kHz, trimmed`, clips: {} };
}
/** make sure every sentence has its stored clip: call Sarvam (or the mock) ONLY for a hash with no clip */
export async function ensureClips(items, lang, o) {
  const dir = o.dir, M = loadManifest(dir, lang, o.mock), made = [], reused = [];
  fs.mkdirSync(dir, { recursive: true });
  let conn = null;
  for (const it of items) {
    const body = ttsBody(it.spoken, lang, o), hash = clipKey(body), file = path.join(dir, hash + '.opus');
    it.hash = hash; it.file = file;
    if (M.clips[hash] && fs.existsSync(file)) {
      // the stored clip is the source of truth: its decoded length is the duration, and a manifest that disagrees
      // with its clip (a clip replaced by hand or by a hand-resolved merge of voice/ folders) stops the run
      const n = decodeClip(file).length, dur = +(n / 48000).toFixed(4);
      if (Math.abs(dur - M.clips[hash].dur) > LEN_TOL) throw new Error(`stored clip ${hash.slice(0, 12)} ("${it.text}") decodes to ${dur.toFixed(3)} s but manifest.json says ${Number(M.clips[hash].dur).toFixed(3)} s: the clip and its manifest disagree (a clip replaced by hand, or a merge of voice/ folders resolved by hand). Listen to it; then either run \`node tools/voice.mjs remeasure <slug> --lang ${lang}\` to record the clips as they are, or delete the clip to make it again`);
      reused.push(hash); it.dur = dur; continue;
    }
    if (o.noCalls) throw new Error(`no stored clip for "${it.text}" (${hash.slice(0, 12)}) and calls are not allowed here (render time): run the voice step first`);
    if ([...body.text].length > MAX_TTS_CHARS) throw new Error(`sentence over ${MAX_TTS_CHARS} characters: ${body.text.slice(0, 60)}...`);
    conn = conn || connection(o);
    const resp = await sarvamPost(conn, '/text-to-speech', body);
    const wav = audioOf(resp);
    if (wav.rate !== TTS.speech_sample_rate) throw new Error(`asked for ${TTS.speech_sample_rate} Hz, got ${wav.rate} Hz (request_id ${resp.request_id})`);
    const tr = trimSilence(wav.samples, wav.rate), st = storeClip(file, tr.samples, wav.rate);
    M.clips[hash] = { text: body.text, display: it.text, beat: it.beat, sentence: it.k + 1, dur: st.dur, samples: st.samples, rate: 48000, bytes: st.bytes, trim: { head: tr.head, tail: tr.tail, raw: tr.raw, before: tr.before, after: tr.after, padHead: tr.padHead, padTail: tr.padTail }, wav: { rate: wav.rate, channels: wav.channels, bits: wav.bits, parts: wav.parts || 1 }, request_id: resp.request_id ?? null, request: { ...body, text: undefined }, made: new Date().toISOString() };
    writeJSON(path.join(dir, 'manifest.json'), M);
    it.dur = st.dur; made.push(hash);
    if (o.log !== false) log(`  voice ${lang} ${it.beat}#${it.k + 1}: ${st.dur.toFixed(2)} s (trimmed ${tr.head.toFixed(2)} + ${tr.tail.toFixed(2)} s${tr.padHead || tr.padTail ? `, padded ${tr.padHead.toFixed(3)} + ${tr.padTail.toFixed(3)} s` : ''}) ${hash.slice(0, 12)}`);
  }
  return { made, reused, calls: conn ? conn.calls : 0, manifest: M };
}

/** record the stored clips as they are: each manifest entry's dur, samples and bytes from its decoded clip (the
 *  clip is the source of truth). Entries whose clip changed lose their trim record (it described another take) and
 *  are marked remeasured; QA then cannot vouch for the raw take's end and says so. Returns the entries changed */
export function remeasure(dir, lang) {
  const f = path.join(dir, 'manifest.json'); if (!fs.existsSync(f)) return [];
  const M = readJSON(f), changed = [];
  for (const [h, c] of Object.entries(M.clips)) {
    const file = path.join(dir, h + '.opus'); if (!fs.existsSync(file)) continue;
    const n = decodeClip(file).length, dur = +(n / 48000).toFixed(4);
    if (Math.abs(dur - c.dur) <= LEN_TOL && c.samples === n) continue;
    changed.push({ hash: h, text: c.display || c.text, was: c.dur, now: dur });
    Object.assign(c, { dur, samples: n, bytes: fs.statSync(file).size, trim: null, remeasured: new Date().toISOString() });
  }
  if (changed.length) writeJSON(f, M);
  return changed;
}

/* ---------- translation (engines: 'file', 'sarvam-mayura'; 'sarvam-translate' is not used caption by caption) ---------- */
export const ENGINES = { file: null, 'sarvam-mayura': { model: 'mayura:v1', max: 1000 }, 'sarvam-translate': { model: 'sarvam-translate:v1', max: 2000 } };
/** engines that may translate a cut's captions one at a time. The real spike (indic-voiceovers-spike-2026-10-16.md
 *  3.6, 20 captions per language) found Sarvam-Translate unusable caption by caption: in Hindi, Bengali and Telugu it
 *  turned "fans" into "admirers" and "2 g" into "2 grams", and "jets" into gunfire or jet planes. The default is the
 *  file engine (the session writes the translation with the glossary, then a reviewer signs it off); Mayura is the
 *  machine option, and its heavy code-mixing (61-63 % Latin letters in the spike) fails the script check, so its
 *  lines come back marked for a hand edit rather than passing */
export const CAPTION_ENGINES = ['file', 'sarvam-mayura'];
/** one caption through Sarvam's /translate, EVERY parameter of the request schema explicit: the model, the mode
 *  (mayura: formal by default, code-mixed on the retry; sarvam-translate supports formal only), the speaker's gender,
 *  international numerals, and output_script null (no transliteration; sarvam-translate supports none) */
export function translateBody(input, from, to, engine, o = {}) {
  const E = ENGINES[engine]; if (!E) throw new Error(`engine ${engine}: one of ${Object.keys(ENGINES).join(', ')}`);
  if ([...input].length > E.max) throw new Error(`${engine} takes at most ${E.max} characters per request`);
  return { input: norm(input), source_language_code: from, target_language_code: to, model: E.model, mode: engine === 'sarvam-mayura' ? o.mode || 'formal' : 'formal', speaker_gender: o.gender || 'Male', numerals_format: 'international', output_script: null };
}
export async function translateOne(conn, en, lang, engine, o = {}) {
  const r = await sarvamPost(conn, '/translate', translateBody(en, 'en-IN', LANGS[lang].code, engine, { ...o, gender: LANGS[lang].gender }));
  return { text: norm(r.translated_text), request_id: r.request_id ?? null };
}
export async function backTranslate(conn, text, lang, engine) {
  const r = await sarvamPost(conn, '/translate', translateBody(text, LANGS[lang].code, 'en-IN', engine, { gender: LANGS[lang].gender }));
  return { text: norm(r.translated_text), request_id: r.request_id ?? null };
}
/** spelling variants a never-word must not slip through: the nukta dropped (रिलीज़ = रिलीज, उड़ = उड), chandrabindu
 *  read as anusvara (लाँच = लांच), the candra o and its plain o alike (लॉन्च = लोन्च), and the half-nasal written as
 *  a conjunct or an anusvara (लॉन्च = लॉंच). Used on both the text and the never-list. */
export const loose = s => norm(s).normalize('NFD').replace(/\u093c/g, '').replace(/\u0901/g, '\u0902').replace(/\u0949/g, '\u094b').replace(/\u0945/g, '\u0947').replace(/[नणमङञ]\u094d(?=[\u0915-\u0939])/g, '\u0902').normalize('NFC');
/** words a translation must never use (glossary.never): stems ("launched" in any form) or whole words (the verb
 *  "fly" in our own voice), matched loosely (loose: nukta, chandrabindu and half-nasal variants are one word). A
 *  phrase in the never entry's `allow` list (the language's sanctioned uses: "उड़ानें नहीं", hops not flights) or in
 *  the caption's own `allow` (an attributed quote) is taken out of the text before that entry is checked */
export function neverCheck(text, lang, G, allow = []) {
  const hits = [], t0 = loose(text);
  for (const n of G.never || []) {
    const L = n[lang]; if (!L) continue;
    let t = t0; for (const a of [...(L.allow || []), ...allow].map(loose).sort((x, y) => y.length - x.length)) t = t.split(a).join(' · ');
    for (const st of L.stems || []) if (hasStem(t, loose(st))) hits.push(`"${st}" (${n.en}: ${n.why})`);
    const words = t.split(/[\s,.;:!?।॥"'“”‘’()·]+/);
    for (const w of L.words || []) if (words.includes(loose(w))) hits.push(`"${w}" (${n.en}: ${n.why})`);
  }
  return hits;
}
/** every check on one translated caption: glossary terms (stems), never-words, script (no romanised Indic), sentences */
export function checkEntry(e, lang, G) {
  const misses = [...glossaryCheck(e.en, e.text, lang, G), ...neverCheck(e.text, lang, G, e.allow || []).map(h => ({ term: 'never: ' + h, want: '(remove it)', stems: [] }))], sc = scriptCheck(e.text, lang, G);
  let sentences = [], err = null;
  try { sentences = sentencesOf(e, lang, G); } catch (x) { err = x.message; }
  return { glossary: misses, script: sc, sentences: sentences.length, error: err, ok: !misses.length && sc.ok && !err };
}
/**
 * translate a cut's captions (and the title) into the language and record them in voice/<lang>/translation.json:
 *   captions [{id, en}] from the English timeline. An entry that already exists for (id, en) is kept (a person may
 *   have edited it). engine 'file': nothing is called; missing entries are listed for the session to write.
 *   sarvam-mayura: one call per caption; a glossary or script miss is retried once (code-mixed mode, which keeps
 *   English terms), then marked needsEdit for a hand edit; the back-translation comes from the same engine.
 *   sarvam-translate is refused here (CAPTION_ENGINES).
 */
export async function translateCaptions(slug, lang, captions, o = {}) {
  // o.T / o.G / o.noWrite: an in-memory translation and glossary (selftest), nothing written
  const T = o.T || loadTranslation(slug, lang), G = o.G || loadGlossary(slug), engine = o.engine || T.engine || 'file', missing = [], made = [];
  if (!CAPTION_ENGINES.includes(engine)) throw new Error(`engine ${engine} is not used caption by caption: the spike (docs/strategy/indic-voiceovers-spike-2026-10-16.md 3.6) found it made science errors in all three languages (fans -> admirers, 2 g -> 2 grams). Use --engine file (the session writes the translation with the glossary) or sarvam-mayura`);
  T.lang = lang; T.engine = T.engine || engine; T.beats = T.beats || [];
  let conn = null;
  // o.headline: {cut, en}, the cut's own title-card headline (the short cut's hook), on screen like the title
  const want = [...captions, ...(o.title ? [{ id: '@title', en: o.title }] : []), ...(o.headline?.en ? [{ id: '@headline', en: o.headline.en, cut: o.headline.cut }] : [])];
  for (const c of want) {
    const have = c.id === '@title' ? (T.title && norm(T.title.en) === norm(c.en) ? T.title : null) : c.id === '@headline' ? headlineOf(T, c.cut, c.en) : findEntry(T, c.id, c.en);
    if (have && have.text && !o.redo) continue;
    if (engine === 'file') { missing.push(c); continue; }
    conn = conn || connection(o);
    const plain = c.en.replace(/\*/g, '');
    let r = await translateOne(conn, plain, lang, engine), e = { id: c.id, en: c.en, text: r.text, engine, request_id: r.request_id };
    let ck = checkEntry(e, lang, G);
    if (!ck.ok) { r = await translateOne(conn, plain, lang, engine, { mode: engine === 'sarvam-mayura' ? 'code-mixed' : 'formal' }); const e2 = { ...e, text: r.text, request_id: r.request_id, retried: true }; const ck2 = checkEntry(e2, lang, G); if (ck2.ok || ck2.glossary.length < ck.glossary.length) { e = e2; ck = ck2; } }
    if (!ck.ok) e.needsEdit = [...ck.glossary.map(m => `glossary: "${m.term}" should read "${m.want}"`), ...ck.script.latin.map(x => `script: Latin "${x}"`), ...(ck.error ? [ck.error] : [])];
    const back = await backTranslate(conn, e.text, lang, engine); e.back = back.text; e.backEngine = engine;
    if (c.id === '@title') { T.title = { en: c.en, text: e.text, back: e.back, engine, needsEdit: [...(e.needsEdit || []), 'title: mark the payoff word with *asterisks* by hand'] }; }
    else if (c.id === '@headline') { T.headlines = { ...(T.headlines || {}), [c.cut]: { en: c.en, text: e.text, back: e.back, engine, needsEdit: [...(e.needsEdit || []), 'headline: mark the payoff word with *asterisks* by hand'] } }; }
    else { T.beats = T.beats.filter(b => !(b.id === c.id && norm(b.en) === norm(c.en))); T.beats.push(e); }
    made.push(c.id);
    // saved after every caption: a run stopped part way (out of credit) keeps every translation already paid for
    if (!o.noWrite) writeJSON(translationFile(slug, lang), T);
  }
  if (!o.noWrite) writeJSON(translationFile(slug, lang), T);
  return { T, missing, made, calls: conn ? conn.calls : 0 };
}

/* ---------- the review sheet (voice/<lang>/review.md) ---------- */
const cell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
export async function writeReview(slug, lang, captions, o = {}) {
  const T = loadTranslation(slug, lang), G = loadGlossary(slug), L = LANGS[lang], A = writePendingApproval(slug, lang), st = approvalState(slug, lang);
  const { indicFonts } = await import('./fonts.mjs'), F = await indicFonts();
  const rows = [], problems = [];
  captions.forEach((c, i) => {
    const e = findEntry(T, c.id, c.en);
    if (!e) { rows.push(`| ${i + 1} | \`${c.id}\` | ${cell(c.en)} | **MISSING** | | | translation needed |`); problems.push(`${c.id}: no translation`); return; }
    const ck = checkEntry(e, lang, G), fo = F.check(e.text + ' ' + (e.spoken ? [].concat(e.spoken).join(' ') : ''));
    let sents = []; try { sents = sentencesOf(e, lang, G); } catch { /* reported below */ }
    const flags = [...ck.glossary.map(m => `glossary miss: ${m.term}`), ...(ck.script.ok ? [] : [`script: ${ck.script.latin.join(', ') || 'share ' + ck.script.share}`]), ...(fo.missing.length ? [`glyphs missing: ${fo.missing.join(' ')}`] : []), ...(fo.dotted ? [`${fo.dotted} dotted circle(s)`] : []), ...(ck.error ? [ck.error] : []), ...(e.needsEdit || [])];
    flags.forEach(f => problems.push(`${c.id}: ${f}`));
    // e.new: what changed in this row since the draft the reviewer last saw (the session sets it with each new draft,
    // and clears it once that draft has been read), so a reviewer can go straight to it
    rows.push(`| ${i + 1}${e.new ? ' **NEW**' : ''} | \`${c.id}\` | ${cell(c.en)} | ${sents.map((x, k) => `${k + 1}. ${cell(x.text)}`).join('<br>') || cell(e.text)} | ${cell(e.back || '(no back-translation)')} | ${sents.map((x, k) => `${k + 1}. ${cell(x.spoken)}`).join('<br>')} | ${flags.length ? '**' + cell(flags.join('; ')) + '**' : 'ok'}${e.new ? `<br>**NEW:** ${cell(e.new)}` : ''}${e.notes ? `<br>Note: ${cell(e.notes)}` : ''} |`);
  });
  // the headlines on screen and the post copy: fonts and never-words (they are approved with the captions)
  const head = o.headline ? headlineOf(T, o.headline.cut, o.headline.en) : null;
  if (o.headline && !head) problems.push(`headline (${o.headline.cut} cut): no translation of "${o.headline.en}"`);
  for (const [id, x] of [['title', T.title], [`${o.headline?.cut} headline`, head]]) {
    if (!x || !x.text) continue;
    const fo = F.check(x.text);
    if (fo.missing.length) problems.push(`${id}: glyphs missing: ${fo.missing.join(' ')}`);
    if (fo.dotted) problems.push(`${id}: ${fo.dotted} dotted circle(s)`);
    neverCheck(x.text, lang, G, x.allow || []).forEach(h => problems.push(`${id}: never-word ${h}`));
  }
  for (const [k, v] of Object.entries(T.post || {})) for (const x of [].concat(v)) if (x && x.text) neverCheck(x.text, lang, G, x.allow || []).forEach(h => problems.push(`post ${k}: never-word ${h}`));
  const terms = (G.terms || []).filter(t => t[lang]);
  const md = [
    `# ${L.name} review sheet: ${slug}${o.cut ? ` (${o.cut} cut)` : ''}`, '',
    st.ok ? `**Status: APPROVED** by ${A.by} on ${A.on}, for exactly this text (sha256 \`${st.sha.slice(0, 16)}\`).` : `**Status: NOT APPROVED** (approval.json: approved ${A.approved}, for sha256 \`${st.sha.slice(0, 16)}\`). No ${L.name} audio is synthesized for real or published until it is.`, '',
    `**What to check in every row:** the science says what the English says (no added or lost claim, attributions kept: "${L.name === 'Hindi' ? 'टेस्ला के मुताबिक / टेस्ला का दावा' : 'Tesla says'}"); each glossary term is its approved form; the line reads naturally aloud; the word rules hold ("showed / demonstrated", never "launched"; "hop / hover", not "fly", except in quotes and in negations the English also has); numbers and units are spoken naturally (column "What the voice is given").`, '',
    `**To approve exactly this text:** \`node tools/voice.mjs approve ${slug} --lang ${lang} --by "<your name>"\` (from the skill folder). **To change a line:** edit \`voice/${lang}/translation.json\` (\`text\`, \`spoken\` or \`back\`), then \`node tools/voice.mjs review ${slug} --lang ${lang}${o.cut ? ' --cut ' + o.cut : ''}\`; any edit resets the approval.`, '',
    ...(T.revision ? [`**This draft:** ${T.revision}`, ''] : []),
    `Translation engine: **${T.engine || 'file'}**${(T.engine || 'file') === 'file' ? ' (written into the topic by the session that made the cut; a native reviewer signs it off)' : ''}. Back-translations: ${T.backBy || 'from the same engine'}. Voice: Sarvam ${TTS.model}, speaker ${L.speaker}, ${L.code}, pace ${TTS.pace}, temperature ${TTS.temperature}, ${TTS.speech_sample_rate} Hz ${TTS.output_audio_codec}, one request per sentence, stored as Ogg Opus 64 kb/s. What the voice is given: the glossary's spoken forms, then the kit's pronunciation dictionary (\`pronunciation.json\`, ${L.name}) for anything the glossary leaves. Labels, chips and quantities on screen stay English in v1.`, '',
    ...(T.title || T.headlines ? ['## Headlines on screen (the payoff word in *asterisks* is set in colour)', '', `| Where | English | ${L.name} | Back-translation |`, '|---|---|---|---|',
      ...(T.title ? [`| the topic's title (title card, then the header for the whole cut) | ${cell(T.title.en)} | ${cell(T.title.text)} | ${cell(T.title.back)} |`] : []),
      ...Object.entries(T.headlines || {}).map(([c, h]) => `| the ${c} cut's own headline (its title card, before the title) | ${cell(h.en)} | ${cell(h.text)} | ${cell(h.back)} |`),
      ...(T.title?.notes ? ['', `Note (title): ${T.title.notes}`] : []), ...Object.entries(T.headlines || {}).filter(([, h]) => h.notes).map(([c, h]) => `\nNote (${c} headline): ${h.notes}`), ''] : []),
    '## Captions, in the order they play', '',
    `| # | Beat | English (on screen in the English cut) | ${L.name} (on screen, one sentence at a time, as the voice starts it) | Back-translation (${L.name} to English, literal) | What the voice is given | Checks |`,
    '|---|---|---|---|---|---|---|', ...rows, '',
    ...(T.post ? ['## Post copy (YouTube Shorts, Reels, TikTok, X, LinkedIn)', '', `| Field | English | ${L.name} | Back-translation |`, '|---|---|---|---|', ...Object.entries(T.post).filter(([k]) => k !== 'notes').flatMap(([k, v]) => (Array.isArray(v) ? v.map((x, i) => [`${k} ${i + 1}`, x]) : [[k, v]]).map(([kk, x]) => `| ${kk}${x.new ? ' **NEW**' : ''} | ${cell(x.en)} | ${cell(x.text)} | ${cell(x.back)}${x.new ? `<br>**NEW:** ${cell(x.new)}` : ''} |`)), '', 'Every channel also carries: "Narration: AI voice (Sarvam Bulbul)".', ''] : []),
    `## Glossary (\`glossary.json\`, ${L.name})`, '',
    `| English | ${L.name} on screen | Spoken | Matched on (stems) | Note |`, '|---|---|---|---|---|',
    ...terms.map(t => `| ${cell(t.en)} | ${cell(t[lang].text)} | ${cell(t[lang].spoken || t[lang].text)} | ${cell((t[lang].stems || [t[lang].text]).join(', '))} | ${cell(t[lang].note || t.note || '')} |`), '',
    ...((G.never || []).some(n => n[lang]) ? [`## Never-words (\`glossary.json\` never, ${L.name}; matched loosely: with or without the nukta, chandrabindu or anusvara)`, '', '| English | Why | Caught (word starts) | Caught (whole words) | Allowed only in |', '|---|---|---|---|---|',
      ...(G.never || []).filter(n => n[lang]).map(n => `| ${cell(n.en)} | ${cell(n.why)} | ${cell((n[lang].stems || []).join(', '))} | ${cell((n[lang].words || []).join(', '))} | ${cell((n[lang].allow || []).join(', ') || '-')} |`), ''] : []),
    '## Machine checks', '',
    problems.length ? problems.map(p => `- **${p}**`).join('\n') : `- every glossary term present (stem match), no romanised or untranslated Latin outside the glossary, every character in the ${L.name} font subset, 0 dotted circles after HarfBuzz shaping, no never-word (glossary.json never) in the captions, the headlines or the post copy. The never-word guard matches the spellings listed in glossary.json, not every way to say a word: read each row for the word rules too.`,
    '',
  ].join('\n');
  fs.mkdirSync(voiceDir(slug, lang), { recursive: true });
  fs.writeFileSync(reviewFile(slug, lang), md);
  return { file: reviewFile(slug, lang), problems, approved: st.ok };
}

/* ---------- the narration a cut is rendered with ---------- */
/** the voice payload for one cut, from the English timeline's captions, the translation and the STORED clips:
 *  items to synthesize (or that are stored), and the VoiceSpec the kit's timeline takes */
/** a cut's own headline (CutSpec.headline, e.g. the short cut's hook) in the language: translation.json
 *  headlines.<cut> = {en, text, back}, matched on the English so an edited hook is never shown stale */
export function headlineOf(T, cut, en) {
  if (!en) return null;
  const H = T.headlines || {}, h = H[cut] && norm(H[cut].en) === norm(en) ? H[cut] : Object.values(H).find(x => norm(x.en) === norm(en));
  return h && h.text ? h : null;
}
export function voiceItems(slug, lang, infoEn) {
  const T = loadTranslation(slug, lang), G = loadGlossary(slug), items = [], beats = {}, missing = [];
  const hEn = infoEn.titleCard?.headline || null, head = headlineOf(T, infoEn.cut, hEn);
  if (hEn && !head) missing.push({ id: `@headline:${infoEn.cut}`, en: hEn });
  for (const b of infoEn.beats.filter(x => x.text)) {
    if (b.say !== undefined && norm(b.say) !== norm(b.text)) throw new Error(`beat ${b.id}: v1 narrates the caption; its say differs`);
    const e = findEntry(T, b.id, b.text);
    if (!e || !e.text) { missing.push({ id: b.id, en: b.text }); continue; }
    const ss = sentencesOf(e, lang, G);
    beats[b.id] = { text: norm(e.text), sentences: ss.map(x => ({ text: x.text })) };
    ss.forEach((x, k) => items.push({ beat: b.id, k, text: x.text, spoken: x.spoken, ref: beats[b.id].sentences[k] }));
  }
  return { items, beats, missing, title: T.title?.text || null, headline: head ? head.text : null };
}
export async function buildVoice(slug, lang, infoEn, o = {}) {
  const V = voiceItems(slug, lang, infoEn);
  if (V.missing.length) throw new Error(`${V.missing.length} caption(s) have no ${LANGS[lang].name} translation: ${V.missing.map(m => m.id).join(', ')} (voice.mjs translate)`);
  const dir = storeDir(slug, lang, !!o.mock), r = await ensureClips(V.items, lang, { ...o, dir });
  V.items.forEach(it => { it.ref.dur = it.dur; it.ref.hash = it.hash; });
  const spec = { lang, ...(V.title ? { title: V.title } : {}), ...(V.headline ? { headline: V.headline } : {}), beats: V.beats };
  return { spec, store: dir, mock: !!o.mock, made: r.made, reused: r.reused, calls: r.calls, items: V.items.map(({ ref, ...x }) => x) };
}
