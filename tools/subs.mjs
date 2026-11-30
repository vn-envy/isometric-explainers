// node tools/subs.mjs <run dir> --cut long|short|x
// Subtitles for a cut, per language, from the same timeline as the frames: <file base>.srt and .vtt beside the MP4.
// A narrated cut has one cue per spoken sentence, from its voice onset (frame-aligned) to the next sentence's onset
// (or the caption's end); an English cut has one cue per caption, from its first letter to the end of its reading
// hold. qa.mjs reads both files back and checks every cue against the timeline within one frame.
import fs from 'node:fs';
import path from 'node:path';
import { args, readJSON, log, fileBase, isMain } from './lib.mjs';

const pad = (n, w = 2) => String(n).padStart(w, '0');
/** 83.4567 -> 00:01:23,457 (SRT) / 00:01:23.457 (VTT): milliseconds, rounded */
export function stamp(t, sep = ',') { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60; return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`; }
/** the cues of a cut: [{a, b, text, id}] */
export function cuesOf(info) {
  const out = [];
  for (const b of info.beats.filter(x => x.text)) {
    if (b.voice) b.voice.on.forEach((a, k) => out.push({ id: `${b.id}#${k + 1}`, a, b: k + 1 < b.voice.on.length ? Math.min(b.voice.on[k + 1], b.readEnd) : b.readEnd, text: b.voice.text[k] }));
    else out.push({ id: b.id, a: b.textAt, b: b.readEnd, text: b.text });
  }
  return out;
}
export function writeSubs(dir, cut) {
  const info = readJSON(path.join(dir, 'timeline.json')), cues = cuesOf(info), base = path.join(path.dirname(dir), fileBase(info, cut));
  const srt = cues.map((c, i) => `${i + 1}\n${stamp(c.a)} --> ${stamp(c.b)}\n${c.text}\n`).join('\n');
  const vtt = `WEBVTT${info.lang ? `\nLanguage: ${info.lang}` : ''}\n\n` + cues.map((c, i) => `${i + 1}\n${stamp(c.a, '.')} --> ${stamp(c.b, '.')}\n${c.text}\n`).join('\n');
  fs.writeFileSync(base + '.srt', srt); fs.writeFileSync(base + '.vtt', vtt);
  return { srt: base + '.srt', vtt: base + '.vtt', cues: cues.length };
}
/** read an SRT or VTT back: [{a, b, text}] */
export function parseSubs(txt) {
  const out = [], re = /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s+-->\s+(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*\n([\s\S]*?)(?=\n\s*\n|\s*$)/g;
  for (const m of txt.matchAll(re)) out.push({ a: +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000, b: +m[5] * 3600 + +m[6] * 60 + +m[7] + +m[8] / 1000, text: m[9].trim() });
  return out;
}

if (isMain(import.meta.url)) {
  const a = args();
  if (!a._[0] || !a.cut) { console.error('usage: node tools/subs.mjs <run dir> --cut long|short|x'); process.exit(2); }
  const dir = path.resolve(a._[0], fs.existsSync(path.join(a._[0], a.cut, 'timeline.json')) ? a.cut : '.');
  const r = writeSubs(dir, a.cut); log(`${r.srt}\n${r.vtt}\n${r.cues} cues`);
}
