// node tools/identity.mjs dump --out <file.json> [--slugs a,b] [--cuts long,short,x] [--palettes colour-light,mono-dark] [--every 1] [--workers 4]
// node tools/identity.mjs compare <before.json> <after.json>
// The proof that the voice step changes NOTHING when voice is off: for each topic and cut (English, no voice), the
// sha256 of the timeline (window.timeline(): every time, text event, cue and the music plan), and of the SVG source of
// every frame (window.frameSVG(t): the complete picture) and of the QA registry window.render(t) returns (every 10th
// frame). Run `dump` on the kit before a change (a worktree of the old commit with this file copied in) and after
// it, then `compare`: any difference is listed by topic, cut and frame. Frames are compared as their SVG source, so
// identical sources render identical pixels in the same browser.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { args, chromium, openPage, allTopics, log, writeJSON, readJSON, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';

const sha = s => crypto.createHash('sha256').update(s).digest('hex');

async function dump(o) {
  const slugs = o.slugs ? String(o.slugs).split(',') : allTopics().map(t => t.slug);
  const cuts = o.cuts ? String(o.cuts).split(',') : ['long', 'short', 'x'];
  const every = Number(o.every || 1), W = Number(o.workers || 4), out = { every, topics: {} };
  const palettes = o.palettes ? String(o.palettes).split(',') : ['colour-light'];
  for (const slug of slugs) {
    await buildScene(slug);
    const b = await chromium();
    try {
      out.topics[slug] = {};
      for (const pal of palettes) for (const cut of cuts) {
        const pages = [], key = pal === 'colour-light' ? cut : `${cut}@${pal}`;
        let info = null;
        for (let i = 0; i < W; i++) { const [p, inf] = await openPage(b, slug, cut, pal); pages.push(p); info = info || inf; }
        const tl = JSON.stringify(info), N = Math.round(info.duration * 30), frames = new Array(Math.ceil(N / every)), regs = {};
        let next = 0;
        await Promise.all(pages.map(async p => {
          for (;;) {
            const k = next++; if (k * every >= N) break;
            const t = (k * every) / 30;
            const svg = await p.evaluate(x => window.frameSVG(x), t);
            frames[k] = sha(svg).slice(0, 24);
            if (k % 10 === 0) regs[k] = sha(JSON.stringify(await p.evaluate(x => window.render(x), t))).slice(0, 24);
          }
        }));
        for (const p of pages) await p.close();
        out.topics[slug][key] = { duration: info.duration, timeline: sha(tl), timelineBytes: tl.length, frames: frames.length, framesSha: sha(frames.join('')), frameList: frames, regs };
        log(`  ${slug} ${key}: ${info.duration.toFixed(2)} s, timeline ${sha(tl).slice(0, 16)}, ${frames.length} frames ${sha(frames.join('')).slice(0, 16)}`);
      }
    } finally { await b.close(); }
  }
  writeJSON(o.out, out);
  return out;
}

function compare(a, b) {
  const diffs = [];
  let frames = 0, checked = 0;
  for (const slug of Object.keys(a.topics)) for (const cut of Object.keys(a.topics[slug])) {
    const x = a.topics[slug][cut], y = b.topics?.[slug]?.[cut];
    checked++;
    if (!y) { diffs.push(`${slug} ${cut}: missing after`); continue; }
    if (x.timeline !== y.timeline) diffs.push(`${slug} ${cut}: timeline differs (${x.timelineBytes} vs ${y.timelineBytes} bytes)`);
    if (x.frames !== y.frames) diffs.push(`${slug} ${cut}: ${x.frames} vs ${y.frames} frames`);
    const bad = x.frameList.map((h, i) => (h !== y.frameList[i] ? i : -1)).filter(i => i >= 0);
    if (bad.length) diffs.push(`${slug} ${cut}: ${bad.length} frame(s) differ, first at frame ${bad[0] * a.every}`);
    const rb = Object.keys(x.regs).filter(k => x.regs[k] !== y.regs[k]);
    if (rb.length) diffs.push(`${slug} ${cut}: QA registry differs at ${rb.length} sampled frame(s), first ${rb[0]}`);
    frames += x.frames;
  }
  return { ok: !diffs.length, diffs, checked, frames };
}

if (isMain(import.meta.url)) {
  const a = args();
  if (a._[0] === 'dump' && a.out) { await dump(a); process.exit(0); }
  if (a._[0] === 'compare' && a._[1] && a._[2]) {
    const r = compare(readJSON(a._[1]), readJSON(a._[2]));
    log(r.ok ? `IDENTICAL: ${r.checked} cuts, ${r.frames} frames (SVG source), their timelines (times, texts, cues, music plan) and sampled QA registries` : `DIFFERENT:\n  ${r.diffs.join('\n  ')}`);
    process.exit(r.ok ? 0 : 1);
  }
  console.error('usage: node tools/identity.mjs dump --out f.json [--slugs a,b] [--cuts long,short,x] | compare a.json b.json');
  process.exit(2);
}
