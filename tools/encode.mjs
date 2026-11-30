// node tools/encode.mjs <run dir> --cut long|short|x
// The platform file for one cut: the picture frames.mjs encoded (H.264 High, yuv420p, closed GOP, copied as is) and
// the -14 LUFS mix (AAC-LC 320 kb/s, 48 kHz stereo: at 192 kb/s the synthesized ticks overshoot the true peak by
// up to 3 dB; YouTube recommends 384 kb/s), with the moov atom first (+faststart) for streaming uploads.
// Writes <run dir>/<slug>-youtube-16x9.mp4 (long), <slug>-vertical-9x16.mp4 (short) or <slug>-x-9x16.mp4 (X trim).
// node tools/encode.mjs --shrink <file.mp4> writes a smaller copy (<file>-small.mp4) when a channel or a file-size
// limit refuses the full file.
import fs from 'node:fs';
import path from 'node:path';
import { args, readJSON, ffmpeg, probe, isFaststart, log, fileBase, isMain } from './lib.mjs';
import { loudness } from './mix.mjs';

export function encodeCut(dir, cut) {
  const info = readJSON(path.join(dir, 'timeline.json'));
  const video = path.join(dir, 'video.mp4'), mix = path.join(dir, 'mix.wav');
  for (const f of [video, mix]) if (!fs.existsSync(f)) throw new Error(`missing ${f}: run frames.mjs and mix.mjs first`);
  const file = path.join(path.dirname(dir), `${fileBase(info, cut)}.mp4`);
  const enc = (gain = 0) => ffmpeg(['-y', '-loglevel', 'error', '-i', video, '-i', mix, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy',
    ...(gain ? ['-af', `volume=${gain.toFixed(2)}dB`] : []), '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2',
    '-t', String(info.duration), '-movflags', '+faststart', '-metadata', `title=${info.title}`, ...(info.lang ? ['-metadata:s:a:0', `language=${{ hi: 'hin', bn: 'ben', te: 'tel' }[info.lang] || info.lang}`, '-metadata', `comment=Narration: AI voice (Sarvam Bulbul)${info.dry ? '. DRY RUN: mock audio, not for publishing' : ''}`] : []), file]);
  enc();
  // AAC can overshoot the WAV's true peak on sharp synthesized transients: if the file's peak is above -1.2 dBTP, take
  // the difference off the whole mix once (a few tenths of a dB of loudness, well inside QA's +-1 LU)
  let L = loudness(file);
  if (L.TP > -1.2) { const g = -(L.TP + 1.3); enc(g); const L2 = loudness(file); log(`  true peak ${L.TP} dBTP after AAC: ${g.toFixed(2)} dB -> ${L2.I} LUFS, ${L2.TP} dBTP`); L = L2; }
  const pr = probe(file);
  log(`  ${path.basename(file)}: ${pr.width}x${pr.height} ${pr.vcodec} ${pr.profile} ${pr.pix} ${pr.fps} fps, ${pr.acodec} ${pr.rate} Hz, ${pr.duration.toFixed(2)} s, ${(fs.statSync(file).size / 1e6).toFixed(1)} MB, faststart ${isFaststart(file)}`);
  return { file, probe: pr, bytes: fs.statSync(file).size, loud: L };
}

/** a smaller copy of a delivered MP4 for a channel (or a file-size limit) that refuses the full one: same picture
 *  and sound, H.264 at a lower rate (CRF 26, at most 4 Mbps), the audio copied as is. Writes <name>-small.mp4 */
export function shrink(file) {
  const out = file.replace(/\.mp4$/, '-small.mp4');
  ffmpeg(['-y', '-loglevel', 'error', '-i', file, '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-maxrate', '4M', '-bufsize', '8M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '15', '-bf', '2', '-flags', '+cgop', '-c:a', 'copy', '-movflags', '+faststart', out]);
  const a = fs.statSync(file).size, b = fs.statSync(out).size;
  log(`  ${path.basename(out)}: ${(b / 1e6).toFixed(1)} MB (from ${(a / 1e6).toFixed(1)} MB), faststart ${isFaststart(out)}`);
  return { file: out, bytes: b };
}

if (isMain(import.meta.url)) {
  const a = args();
  if (a.shrink) { shrink(path.resolve(a.shrink === true ? a._[0] : a.shrink)); process.exit(0); }
  if (!a._[0] || !a.cut) { console.error('usage: node tools/encode.mjs <run dir> --cut long|short|x | --shrink <file.mp4>'); process.exit(2); }
  const dir = path.resolve(a._[0], fs.existsSync(path.join(a._[0], a.cut, 'timeline.json')) ? a.cut : '.');
  encodeCut(dir, a.cut);
}
