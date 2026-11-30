// node tools/sarvam-mock.mjs [--port 8788]      a local MOCK of Sarvam's REST API, for tests and dry runs (no key, no
// network, no cost). It follows the documented contract (apis.json, 16 Oct 2026) and is stricter than it on purpose:
//   POST /text-to-speech  {text, language_code, speaker, model, pace, temperature, speech_sample_rate,
//                          output_audio_codec, dict_id?} with header api-subscription-key
//       -> 200 {request_id, audios: [base64 WAV]}: 16-bit mono PCM at speech_sample_rate, DETERMINISTIC (seeded by
//          the text), a speech-like tone whose length scales with the text and the pace AT THE RATES THE REAL SPIKE
//          MEASURED (16 Oct 2026, code points per audible second at pace 0.9: hi shubh 15.4, ...; +-10 % per text, as
//          real takes of one voice vary), with 0-0.19 s of near-silence before and 0.13-0.34 s after (the spike's
//          range for hi shubh on v3), so the trim and our own lead-in pad are exercised
//       the kit must send every parameter explicitly: a missing one is a 400 here (Sarvam would fall back to a
//       default); pitch / loudness on v3 are 400 (v3 does not support them); output_audio_codec "opus" is 400 (as the
//       docs note for v3); speakers are checked against the model's list
//   POST /translate       {input, source_language_code, target_language_code, model, mode, ...}
//       -> 200 {request_id, translated_text, source_language_code}: a fixture if one matches the input, else a
//          deterministic placeholder in the target script that misses every glossary term (to test the post-check)
//   errors use Sarvam's envelope {error: {message, code, request_id}}: no key -> 403 invalid_api_key_error (the exact
//   response api.sarvam.ai gave without a key on 16 Oct 2026)
// Test control (never on the real API): POST /__mock/plan {route, responses: [{status, code, message, times, bare,
// hang, drop}]} queues error responses for the next calls (bare: no error envelope; hang: no answer for that many ms;
// drop: the connection cut after the request arrived); GET /__mock/log lists requests (route, whether a key was sent, its length,
// the body without the key); POST /__mock/reset.
import http from 'node:http';
import crypto from 'node:crypto';
import { args, log, isMain } from './lib.mjs';

const V3 = ['shubh', 'aditya', 'ritu', 'priya', 'neha', 'rahul', 'pooja', 'rohan', 'simran', 'kavya', 'amit', 'dev', 'ishita', 'shreya', 'ratan', 'varun', 'manan', 'sumit', 'roopa', 'kabir', 'aayan', 'ashutosh', 'advait', 'anand', 'tanya', 'tarun', 'sunny', 'mani', 'gokul', 'vijay', 'shruti', 'suhani', 'mohit', 'kavitha', 'rehan', 'soham', 'rupali'];
const LANG = ['bn-IN', 'en-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'od-IN', 'pa-IN', 'ta-IN', 'te-IN'];
const RATES = [8000, 16000, 22050, 24000, 32000, 44100, 48000];
const SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const rid = () => '20261016_mock-' + crypto.randomBytes(6).toString('hex');
/** code points per audible second at pace 0.9, by language and voice, as the real spike measured them on bulbul:v3
 *  (docs/strategy/indic-voiceovers-spike-2026-10-16.md 3.5); a voice it did not measure gets its language's slowest
 *  measured rate, so a dry run never comes out shorter than the real one is likely to */
export const MOCK_CPS = { 'hi-IN|shubh': 15.4, 'hi-IN|priya': 11.6, 'bn-IN|rehan': 12.4, 'bn-IN|roopa': 12.6, 'te-IN|shubh': 14.8, 'te-IN|neha': 10.6, 'hi-IN': 11.6, 'bn-IN': 12.4, 'te-IN': 10.6 };
const seeded = (text, salt) => crypto.createHash('sha256').update(salt + '|' + text).digest().readUInt32LE(0) / 4294967296;
/** seconds of speech the mock makes for a text: its code points at the measured rate of the voice, scaled by the pace
 *  (pace 0.9 is the rate as measured), and +-10 % per text (seeded, so the same text is always the same length) */
export const mockSpeechSecs = (text, pace = .9, lang = 'hi-IN', speaker = 'shubh') => {
  const cps = MOCK_CPS[`${lang}|${speaker}`] ?? MOCK_CPS[lang] ?? 11;
  return [...text].length / (cps * pace / .9) * (1 + .1 * (2 * seeded(text, 'rate') - 1));
};
/** the near-silence before and after the speech: 0-0.19 s and 0.13-0.34 s (hi shubh's range in the spike), seeded */
export const mockSilence = text => ({ lead: +(.19 * seeded(text, 'lead')).toFixed(4), tail: +(.13 + .21 * seeded(text, 'tail')).toFixed(4) });

/** a deterministic speech-like WAV: syllable-rate bursts of a voiced tone (harmonics of 110-170 Hz), seeded by the text */
export function mockWav(text, rate, pace = .9, lang = 'hi-IN', speaker = 'shubh') {
  const h = crypto.createHash('sha256').update(text).digest();
  let s = h.readUInt32LE(0) || 1; const R = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const speech = mockSpeechSecs(text, pace, lang, speaker), q = mockSilence(text), N = Math.round((q.lead + speech + q.tail) * rate), a0 = Math.round(q.lead * rate), a1 = a0 + Math.round(speech * rate);
  const pcm = Buffer.alloc(N * 2), f0 = 110 + 60 * R(), syl = 4 + 1.5 * R();
  let ph = 0, nz = 1;
  // syllable envelope: a new random level and pitch drift at every syllable
  const sylLen = Math.round(rate / syl), levels = Array.from({ length: Math.ceil((a1 - a0) / sylLen) + 1 }, () => .25 + .55 * R()), drift = levels.map(() => .9 + .2 * R());
  for (let i = 0; i < N; i++) {
    nz = (Math.imul(nz, 1103515245) + 12345) >>> 0;
    let v = ((nz / 4294967296) - .5) * 2e-4;                                     // a -80 dB floor, never digital silence
    if (i >= a0 && i < a1) {
      const k = Math.floor((i - a0) / sylLen), u = ((i - a0) % sylLen) / sylLen, env = Math.sin(Math.PI * u) ** 2 * levels[k];
      const edge = Math.min(1, (i - a0) / (.01 * rate), (a1 - i) / (.04 * rate));
      ph += 2 * Math.PI * f0 * drift[k] / rate;
      v += .32 * env * edge * (Math.sin(ph) + .5 * Math.sin(2 * ph) + .25 * Math.sin(3 * ph) + .12 * Math.sin(5 * ph));
    }
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2);
  }
  const hd = Buffer.alloc(44);
  hd.write('RIFF', 0); hd.writeUInt32LE(36 + pcm.length, 4); hd.write('WAVE', 8); hd.write('fmt ', 12); hd.writeUInt32LE(16, 16); hd.writeUInt16LE(1, 20); hd.writeUInt16LE(1, 22);
  hd.writeUInt32LE(rate, 24); hd.writeUInt32LE(rate * 2, 28); hd.writeUInt16LE(2, 32); hd.writeUInt16LE(16, 34); hd.write('data', 36); hd.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([hd, pcm]);
}
const PLACEHOLDER = { 'hi-IN': 'यह एक नकली अनुवाद है', 'bn-IN': 'এটি একটি নকল অনুবাদ', 'te-IN': 'ఇది ఒక నకిలీ అనువాదం', 'en-IN': 'this is a mock back-translation' };

export function startMock(o = {}) {
  const LOG = [], PLAN = {}, fixtures = o.fixtures || {};
  const send = (res, status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const err = (res, status, code, message) => send(res, status, { error: { message, code, request_id: rid() } });
  const server = http.createServer((req, res) => {
    let raw = ''; req.on('data', d => { raw += d; });
    req.on('end', () => {
      const route = req.url.split('?')[0];
      if (route === '/__mock/log') return send(res, 200, LOG);
      if (route === '/__mock/reset') { LOG.length = 0; for (const k of Object.keys(PLAN)) delete PLAN[k]; return send(res, 200, { ok: true }); }
      if (route === '/__mock/plan') { const p = JSON.parse(raw || '{}'); (PLAN[p.route] = PLAN[p.route] || []).push(...p.responses.flatMap(r => Array(r.times || 1).fill(r))); return send(res, 200, { ok: true, queued: PLAN[p.route].length }); }
      const key = req.headers['api-subscription-key'];
      let body = null; try { body = JSON.parse(raw); } catch { /* below */ }
      LOG.push({ route, method: req.method, key: !!key, keyLen: key ? String(key).length : 0, body });
      if (req.method !== 'POST' || !['/text-to-speech', '/translate'].includes(route)) return err(res, 404, 'not_found_error', `no route ${req.method} ${route}`);
      if (!key) return err(res, 403, 'invalid_api_key_error', 'Invalid or missing authentication credentials');
      const q = PLAN[route];
      if (q && q.length) {
        const r = q.shift();
        // hang: no answer for that long (the client's timeout fires first); drop: the connection is cut after the
        // request arrived; bare: a status with no error envelope (a gateway's plain-text 503)
        if (r.hang) { setTimeout(() => { if (!res.writableEnded) res.destroy(); }, r.hang); return; }
        if (r.drop) { req.socket.destroy(); return; }
        if (r.bare) { res.writeHead(r.status, { 'content-type': 'text/plain' }); res.end(r.message || 'Service Unavailable'); return; }
        return err(res, r.status, r.code, r.message || `mock ${r.code}`);
      }
      if (!body) return err(res, 400, 'invalid_request_error', 'body is not JSON');
      if (route === '/text-to-speech') {
        const need = ['text', 'language_code', 'speaker', 'model', 'pace', 'temperature', 'speech_sample_rate', 'output_audio_codec'].filter(k => body[k] === undefined || body[k] === null);
        if (need.length) return err(res, 400, 'invalid_request_error', `mock: send every parameter explicitly (missing ${need.join(', ')})`);
        if (typeof body.text !== 'string' || !body.text.length || [...body.text].length > 2500) return err(res, 422, 'unprocessable_entity_error', 'text must be 1-2500 characters');
        if (!LANG.includes(body.language_code)) return err(res, 422, 'unprocessable_entity_error', `language_code ${body.language_code} not supported`);
        if (body.model !== 'bulbul:v3') return err(res, 400, 'invalid_request_error', `mock serves bulbul:v3 only (got ${body.model})`);
        if (!V3.includes(body.speaker)) return err(res, 400, 'invalid_request_error', `speaker ${body.speaker} is not a bulbul:v3 speaker`);
        if (body.pitch !== undefined || body.loudness !== undefined) return err(res, 400, 'invalid_request_error', 'pitch and loudness are not supported on bulbul:v3');
        if (!(body.pace >= .5 && body.pace <= 2)) return err(res, 400, 'invalid_request_error', 'pace must be 0.5-2.0 on bulbul:v3');
        if (!(body.temperature >= .01 && body.temperature <= 1)) return err(res, 400, 'invalid_request_error', 'temperature must be 0.01-1.0');
        const rate = Number(body.speech_sample_rate);
        if (!RATES.includes(rate)) return err(res, 422, 'unprocessable_entity_error', `speech_sample_rate ${body.speech_sample_rate} not supported`);
        if (body.output_audio_codec === 'opus') return err(res, 400, 'invalid_request_error', 'opus is not supported on /text-to-speech for bulbul:v3');
        if (body.output_audio_codec !== 'wav') return err(res, 400, 'invalid_request_error', 'mock returns wav only');
        if (body.text.includes('[[quota]]')) return err(res, 429, 'insufficient_quota_error', 'Credits exhausted');
        return send(res, 200, { request_id: rid(), audios: [mockWav(body.text, rate, body.pace, body.language_code, body.speaker).toString('base64')] });
      }
      const need = ['input', 'source_language_code', 'target_language_code', 'model'].filter(k => body[k] === undefined);
      if (need.length) return err(res, 400, 'invalid_request_error', `mock: missing ${need.join(', ')}`);
      if (!['mayura:v1', 'sarvam-translate:v1'].includes(body.model)) return err(res, 400, 'invalid_request_error', `model ${body.model}`);
      if ([...body.input].length > (body.model === 'mayura:v1' ? 1000 : 2000)) return err(res, 400, 'invalid_request_error', 'input too long for the model');
      if (body.model === 'sarvam-translate:v1' && body.mode && body.mode !== 'formal') return err(res, 400, 'invalid_request_error', 'sarvam-translate:v1 supports formal mode only');
      // the request schema's enums (apis.json Sarvam_Model_API_TranslationRequest)
      if (body.mode !== undefined && !['formal', 'modern-colloquial', 'classic-colloquial', 'code-mixed'].includes(body.mode)) return err(res, 422, 'unprocessable_entity_error', `mode ${body.mode}`);
      if (body.speaker_gender !== undefined && !['Male', 'Female'].includes(body.speaker_gender)) return err(res, 422, 'unprocessable_entity_error', `speaker_gender ${body.speaker_gender}`);
      if (body.numerals_format !== undefined && !['international', 'native'].includes(body.numerals_format)) return err(res, 422, 'unprocessable_entity_error', `numerals_format ${body.numerals_format}`);
      if (body.output_script !== undefined && body.output_script !== null && !['roman', 'fully-native', 'spoken-form-in-native'].includes(body.output_script)) return err(res, 422, 'unprocessable_entity_error', `output_script ${body.output_script}`);
      if (body.model === 'sarvam-translate:v1' && body.output_script) return err(res, 400, 'invalid_request_error', 'sarvam-translate:v1 does not support transliteration (output_script)');
      const fx = fixtures[`${body.target_language_code}|${body.mode || 'formal'}|${body.input}`] ?? fixtures[`${body.target_language_code}|${body.input}`];
      return send(res, 200, { request_id: rid(), translated_text: fx ?? `${PLACEHOLDER[body.target_language_code] || PLACEHOLDER['hi-IN']} ${crypto.createHash('sha1').update(body.input).digest('hex').slice(0, 4).replace(/\d/g, '')}।`, source_language_code: body.source_language_code });
    });
  });
  return new Promise(resolve => server.listen(o.port || 0, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}`;
    const api = (route, body) => fetch(url + route, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
    resolve({ url, close: () => new Promise(r => server.close(r)), log: () => api('/__mock/log'), plan: (route, responses) => api('/__mock/plan', { route, responses }), reset: () => api('/__mock/reset', {}), LOG });
  }));
}

if (isMain(import.meta.url)) {
  const a = args(), m = await startMock({ port: Number(a.port || 8788) });
  log(`Sarvam MOCK on ${m.url} (POST /text-to-speech, POST /translate; /__mock/log, /__mock/plan, /__mock/reset). Ctrl-C to stop.`);
}
