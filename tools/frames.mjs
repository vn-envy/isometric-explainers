// node tools/frames.mjs <slug> --cut long|short|x --palette <name> [--out dir] [--fps 30] [--workers 4] [--from s --to s]
// Renders every frame of a cut (window.render(t) is a pure function of t) with several Chromium pages in parallel and
// pipes them, in order, straight into x264: no frames are written to disk. Writes, in <out> (default
// out/<date>-<slug>/<cut>/):
//   video.mp4      the picture (H.264 High, yuv420p, closed GOP of half the frame rate, 2 B-frames; no sound yet)
//   timeline.json  the cut's timeline (beats, chapters, every scheduled text, cues, the music plan)
//   frames.json    per frame: every text box (id, box, size, colours), the moving regions (and which is a beat's
//                  action), the phenomenon marks with the colour beneath them, the leader lines, the keep-clear boxes
//                  (force arrowheads), the camera speed, and for a narrated cut each sentence's box (for qa.mjs)
//   stills/        full-size JPEGs at the contact sheet's moments (sheet.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { args, chromium, openPage, checkPalette, runDir, writeJSON, log, FFMPEG, CUTS, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';
import { sheetMoments } from './sheet.mjs';

/** x264 settings per cut: YouTube's 1080p30 guidance (High, 2 B-frames, closed GOP = fps / 2); flat graphics need far
 *  less than its 8 Mbps, so CRF with a cap: 16:9 <= 12 Mbps, 9:16 <= 10 Mbps (Reels / TikTok / X re-encode anyway). */
export const X264 = {
  long: ['-crf', '18', '-maxrate', '12M', '-bufsize', '24M'],
  short: ['-crf', '19', '-maxrate', '10M', '-bufsize', '20M'],
  x: ['-crf', '19', '-maxrate', '10M', '-bufsize', '20M'],
};

export async function renderCut(slug, cut, palette, o = {}) {
  checkPalette(palette);
  if (!CUTS[cut]) throw new Error(`cut must be long, short or x, got ${cut}`);
  const fps = Number(o.fps || 30), W = Number(o.workers || 4);
  const out = o.out || path.join(runDir(slug, o.date), cut);
  if (!o.noBuild) await buildScene(slug);
  fs.mkdirSync(path.join(out, 'stills'), { recursive: true });
  const b = await chromium();
  const t0 = Date.now();
  try {
    // a narrated language renders with its narration (o.voice: the spec built from the stored clips) and records
    // what the run is (o.extra: dry, the clip store) in timeline.json
    const po = { fps, ...(o.voice ? { voice: o.voice } : {}) };
    const [p0, info] = await openPage(b, slug, cut, palette, po);
    writeJSON(path.join(out, 'timeline.json'), { ...info, fps, ...(o.extra || {}) });
    const N = Math.round(info.duration * fps);
    const from = Math.max(0, Math.round(Number(o.from || 0) * fps)), to = Math.min(N, o.to ? Math.round(Number(o.to) * fps) : N);
    const stillAt = new Map(sheetMoments(info).map(m => [Math.round(m.t * fps), m]));
    const pages = [p0];
    for (let i = 1; i < W; i++) pages.push((await openPage(b, slug, cut, palette, po))[0]);
    const vf = path.join(out, 'video.mp4');
    const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', ...X264[cut], '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', String(Math.round(fps / 2)), '-bf', '2', '-flags', '+cgop',
      '-r', String(fps), '-movflags', '+faststart', '-an', vf], { stdio: ['pipe', 'inherit', 'pipe'] });
    let ffErr = ''; ff.stderr.on('data', d => { ffErr += d; });
    const ffDone = new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('x264 failed: ' + ffErr.slice(-2000)))));
    const buf = new Map(), reg = new Array(to - from);
    let next = from, written = from, wake = null;
    const AHEAD = W * 6;
    const write = async () => {
      while (buf.has(written)) {
        const jpg = buf.get(written); buf.delete(written); written++;
        if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
      }
    };
    let writing = Promise.resolve();
    await Promise.all(pages.map(async p => {
      for (;;) {
        const i = next++; if (i >= to) break;
        while (i - written > AHEAD) await new Promise(r => { wake = r; setTimeout(r, 30); });
        const t = i / fps;
        const r = await p.evaluate(t2 => window.render(t2), t);
        const jpg = await p.screenshot({ type: 'jpeg', quality: 95 });
        reg[i - from] = [i, r.cam, r.texts.map(x => [x.id, x.kind, x.x, x.y, x.w, x.h, +x.size.toFixed(1), x.fg, x.bg, x.op]), r.moving.map(m => [m.kind, m.x, m.y, m.w, m.h, m.action ? 1 : 0]), (r.marks || []).map(m => [m.id, m.fg, m.bg, m.op]), (r.leaders || []).map(l => [l.id, l.x0, l.y0, l.x1, l.y1, l.part ? 1 : 0]), (r.keep || []).map(m => [m.kind, m.x, m.y, m.w, m.h])];
        // a narrated caption's sentences (their boxes, for the onset check on the final MP4): column 7
        if (r.subs) reg[i - from].push(r.subs.map(x => [x.id, x.x, x.y, x.w, x.h]));
        const st = stillAt.get(i);
        if (st) fs.writeFileSync(path.join(out, 'stills', `${st.name}.jpg`), jpg);
        buf.set(i, jpg);
        writing = writing.then(write);
        if (wake) { const w = wake; wake = null; w(); }
        const done = i - from + 1;
        if (done % 600 === 0) log(`  ${slug} ${cut}: ${done}/${to - from} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
    }));
    await writing; await write();
    ff.stdin.end();
    await ffDone;
    const errs = pages.flatMap(p => p._errors);
    if (errs.length) throw new Error('page errors while rendering: ' + errs.slice(0, 5).join(' | '));
    fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ fps, from, to, cols: ['i', 'cam', 'texts[id,kind,x,y,w,h,size,fg,bg,op]', 'moving[kind,x,y,w,h,action]', 'marks[id,fg,bg,op]', 'leaders[id,x0,y0,x1,y1,part]', 'keep[kind,x,y,w,h]', ...(o.voice ? ['subs[id,x,y,w,h] (narrated)'] : [])], frames: reg }));
    const secs = (Date.now() - t0) / 1000;
    log(`  ${slug} ${cut} ${palette}: ${to - from} frames in ${secs.toFixed(0)} s (${((to - from) / secs).toFixed(1)} fps)`);
    return { info, out, video: vf, frames: to - from, seconds: secs };
  } finally { await b.close(); }
}

if (isMain(import.meta.url)) {
  const a = args();
  if (!a._[0] || !a.cut || !a.palette) { console.error('usage: node tools/frames.mjs <slug> --cut long|short|x --palette <name> [--out dir] [--workers 4]'); process.exit(2); }
  await renderCut(a._[0], a.cut, a.palette, a);
}
