// node tools/stills.mjs <slug> --cut long|short|x --palette <name>
//     [--times 3,12.5 | --at t | --beats | --every 2 [--from 0:40 --to 1:10]] [--grid] [--keep] [--out dir]   (or: explainer stills ...)
// Renders full-size PNG stills straight from the page (no video needed), to look at frames while writing a cut:
//   --times t1,t2       those times (seconds, or m:ss as chapters.txt gives them); --at t is the same
//   --beats             every beat at three moments: its caption just up, mid-hold, and just before it leaves (the
//                       default when no times are given)
//   --every s           one still every s seconds over [--from, --to] (watch the pacing across a chapter)
//   --grid              draw a guide on the stills (never on a video frame or in QA): a 100 px grid with its pixel
//                       coordinates every 200 px, the text-safe area (kit/src/frame.ts) as a dashed rectangle and, in
//                       9:16, the platform UI zones (top 12 %, bottom 22 %, right 12 %) shaded. Read where a label or a
//                       caption sits off it, then place it in world.ts.
//   --keep              keep the older stills of this cut and palette. By default a run first deletes them (only the
//                       files <cut>-<palette>-t*.png in the output folder), so the folder holds the latest run only.
//   --out dir           where to write (default out/stills/<slug>/)
// --palette defaults to colour-light. Files: <out>/<cut>-<palette>-t<time>.png (with --grid: ...-t<time>-grid.png).
// Prints each file with the camera speed and the ids of the texts on screen.
import fs from 'node:fs';
import path from 'node:path';
import { args, chromium, openPage, OUT, PALETTES, CUTS, log, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';

export const USAGE = 'node tools/stills.mjs <slug> --cut long|short|x --palette <name> [--times t1,t2 | --at t | --beats | --every s [--from t --to t]] [--grid] [--keep] [--out dir]';

/** the files a run of this cut and palette writes: <cut>-<palette>-t<time>.png and its --grid twin, nothing else */
const ours = (cut, palette) => new RegExp(`^${[cut, palette].map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('-')}-t\\d+(\\.\\d+)?(-grid)?\\.png$`);
/** delete the older stills of one cut and palette in a folder (never a sub-folder, never another name); returns how many
 *  are gone for good: a name in `again` (a file this run writes anew) is deleted but not counted */
export function clearStills(out, cut, palette, again = new Set()) {
  const re = ours(cut, palette); let n = 0;
  for (const e of fs.existsSync(out) ? fs.readdirSync(out, { withFileTypes: true }) : []) if (e.isFile() && re.test(e.name)) { fs.unlinkSync(path.join(out, e.name)); if (!again.has(e.name)) n++; }
  return n;
}

/** the guide --grid lays over a still (an SVG the size of the frame): a 100 px grid, pixel coordinates every 200 px on
 *  all four edges, the text-safe area (the page's own info.safe: kit/src/frame.ts) and, in 9:16, the platform UI zones
 *  (TikTok / Reels / Shorts: top 12 %, bottom 22 %, right 12 %; frame.ts derives the 9:16 safe area from them). Lines
 *  are drawn twice (a dark line under a light one) and labels sit on dark plates, so the guide reads on every palette. */
export function gridSVG(info) {
  const W = info.width, H = info.height, S = info.safe, vertical = info.aspect === '9x16', F = `font-family="'IBM Plex Mono', monospace" font-weight="500"`;
  const line = (x1, y1, x2, y2, o) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-opacity="${o * .55}" stroke-width="3"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ff4fa3" stroke-opacity="${o}" stroke-width="1"/>`;
  // a label on a dark plate; (x, y) is its anchor point, ax / ay where on the plate it sits (0 start, .5 centre, 1 end)
  const tag = (x, y, s, ax, ay, o = {}) => {
    const fs_ = o.size || 17, w = s.length * fs_ * .6 + 10, h = fs_ + 8, X = Math.min(Math.max(x - w * ax, 1), W - w - 1), Y = Math.min(Math.max(y - h * ay, 1), H - h - 1);
    return `<rect x="${X.toFixed(1)}" y="${Y.toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="4" fill="${o.bg || '#11141c'}" fill-opacity=".82"/><text x="${(X + 5).toFixed(1)}" y="${(Y + h - 6.5).toFixed(1)}" font-size="${fs_}" ${F} fill="${o.fg || '#ffffff'}">${s}</text>`;
  };
  let s = '';
  if (vertical) {
    // the platform UI zones, hatched: pictures may run under them, words may not
    const top = H * .12, bot = H * (1 - .22), right = W * (1 - .12);
    s += `<defs><pattern id="ui-hatch" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="18" height="18" fill="#ff7a00" fill-opacity=".1"/><rect width="4" height="18" fill="#ff7a00" fill-opacity=".3"/></pattern></defs>`;
    for (const [x, y, w, h] of [[0, 0, W, top], [0, bot, W, H - bot], [right, top, W - right, bot - top]]) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#ui-hatch)"/>`;
    s += tag(W / 2, top - 8, 'platform UI: top 12 %', .5, 1, { bg: '#7a3300' });
    s += tag(W / 2, bot + 80, 'platform UI: bottom 22 %', .5, 0, { bg: '#7a3300' });
    s += tag(right + 6, (top + bot) / 2, 'right', 0, 1, { bg: '#7a3300' }) + tag(right + 6, (top + bot) / 2 + 4, '12 %', 0, 0, { bg: '#7a3300' });
  }
  for (let x = 100; x < W; x += 100) s += line(x, 0, x, H, x % 200 ? .25 : .5);
  for (let y = 100; y < H; y += 100) s += line(0, y, W, y, y % 200 ? .25 : .5);
  // the text-safe area: a dashed rectangle, its corners in pixels
  const r = `x="${S.x0}" y="${S.y0}" width="${S.x1 - S.x0}" height="${S.y1 - S.y0}" fill="none"`;
  s += `<rect ${r} stroke="#000" stroke-opacity=".6" stroke-width="6"/><rect ${r} stroke="#22d3ee" stroke-width="3" stroke-dasharray="18 10"/>`;
  // its label goes just under the rectangle's bottom-left corner (only pictures sit there: words keep inside)
  s += tag(S.x0, S.y1 + 7, `${W}x${H} · text-safe area ${S.x0},${S.y0} to ${S.x1},${S.y1}`, 0, 0, { bg: '#0b4f5c' });
  // coordinates every 200 px on all four edges
  for (let x = 200; x < W; x += 200) s += tag(x, 2, String(x), .5, 0) + tag(x, H - 2, String(x), .5, 1);
  for (let y = 200; y < H; y += 200) s += tag(2, y, String(y), 0, .5) + tag(W - 2, y, String(y), 1, .5);
  s += tag(2, 2, '0,0', 0, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}

export async function stills(slug, cut, palette, times, o = {}) {
  if (!o.noBuild) await buildScene(slug);
  const out = o.out || path.join(OUT, 'stills', slug);
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium(), files = [];
  let removed = 0;
  try {
    const [p, info] = await openPage(b, slug, cut, palette);
    const T = (typeof times === 'function' ? times(info) : times).filter(t => t >= 0 && t <= info.duration);
    const name = t => `${cut}-${palette}-t${t.toFixed(2)}${o.grid ? '-grid' : ''}.png`;
    // only now, with something to write, the older stills of this cut and palette go (a run that fails keeps them)
    if (T.length && !o.keep) removed = clearStills(out, cut, palette, new Set(T.map(name)));
    // the guide is a layer of its own beside #stage, added to this page only: render(t) never sees it, so frames.mjs
    // and qa.mjs (their own pages) are untouched, and the texts each still reports are the clean frame's
    if (o.grid) await p.evaluate(svg => { const d = document.createElement('div'); d.id = 'stills-grid'; d.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:9'; d.innerHTML = svg; document.body.appendChild(d); }, gridSVG(info));
    for (const t of T) {
      const r = await p.evaluate(t2 => window.render(t2), t);
      const f = path.join(out, name(t));
      await p.screenshot({ path: f });
      files.push({ t, file: f, texts: r.texts, cam: r.cam });
    }
    if (p._errors.length) throw new Error('page errors: ' + p._errors.join(' | '));
    return { info, files, out, removed };
  } finally { await b.close(); }
}
/** seconds from "75", "75.5" or "1:15" (chapters.txt gives m:ss) */
export const secs = v => { const s = String(v).trim(), m = /^(\d+):(\d{1,2}(?:\.\d+)?)$/.exec(s); return m ? +m[1] * 60 + +m[2] : s === '' ? NaN : Number(s); };
export const beatMoments = info => info.beats.flatMap(b => b.text ? [b.textAt + .6, (b.textAt + b.readEnd) / 2, b.readEnd - .15] : [b.a + 1.5]);

if (isMain(import.meta.url)) {
  // a usage error exits 2; through `explainer stills` (EXPLAINER_CLI=stills; a tool that starts this one hands on its
  // own command's name) bin/explainer.mjs prints the full usage
  const bad = m => { console.error(m + (process.env.EXPLAINER_CLI === 'stills' ? '' : '\nusage: ' + USAGE)); process.exit(2); };
  // --grid, --keep and --beats are on/off: the word after one is never its value (`--grid wind-turbine` keeps the slug)
  const FLAGS = ['--grid', '--keep', '--beats'], argv = process.argv.slice(2), a = args(argv.filter(x => !FLAGS.includes(x)));
  for (const f of FLAGS) if (argv.includes(f)) a[f.slice(2)] = true;
  const known = new Set(['_', 'cut', 'palette', 'times', 'at', 'beats', 'every', 'from', 'to', 'grid', 'keep', 'out']);
  const unknown = Object.keys(a).filter(k => !known.has(k));
  if (unknown.length) bad(`stills: unknown option ${unknown.map(k => '--' + k).join(', ')}`);
  for (const k of ['cut', 'palette', 'times', 'at', 'every', 'from', 'to', 'out']) if (a[k] === true) bad(`stills: --${k} needs a value`);
  if (!a._[0]) bad('stills: which topic? give its slug first');
  if (a._.length > 1) bad(`stills: one slug, then options (got ${a._.join(' ')}); --grid, --keep and --beats take no value`);
  if (!CUTS[a.cut]) bad(a.cut === undefined ? 'stills: which cut? --cut long, short or x' : `stills: --cut ${a.cut}: use long, short or x`);
  const palette = a.palette === undefined ? 'colour-light' : a.palette;
  if (!PALETTES.palettes[palette]) bad(`stills: --palette ${palette}: use one of ${Object.keys(PALETTES.palettes).join(', ')} (explainer palettes --list)`);
  const modes = ['times', 'at', 'beats', 'every'].filter(k => a[k] !== undefined);
  if (modes.length > 1) bad(`stills: pick one of --times, --at, --beats, --every (got ${modes.map(k => '--' + k).join(', ')})`);
  if ((a.from !== undefined || a.to !== undefined) && a.every === undefined) bad('stills: --from / --to go with --every (e.g. --every 2 --from 1:59 --to 2:52)');
  let times;
  if (a.times !== undefined || a.at !== undefined) {
    const raw = String(a.times ?? a.at).split(','), T = raw.map(secs);
    const nan = raw.filter((_, i) => Number.isNaN(T[i]));
    if (nan.length) bad(`stills: --${modes[0]} ${nan.join(',')}: give seconds (12.5) or m:ss (1:59), comma-separated`);
    times = T;
  } else if (a.every !== undefined) {
    const s = Number(a.every), from = secs(a.from ?? 0), to = a.to === undefined ? null : secs(a.to);
    if (!(s > 0) || Number.isNaN(from) || Number.isNaN(to ?? 0)) bad('stills: --every needs seconds; --from / --to take seconds or m:ss (e.g. 1:59)');
    times = info => { const out = []; for (let t = from; t <= (to ?? info.duration) + 1e-9; t += s) out.push(+t.toFixed(2)); return out; };
  } else times = beatMoments;
  // a wrong slug, a build error in world.ts or a page error: the message says what and where, no stack trace
  const r = await stills(a._[0], a.cut, palette, times, { out: a.out, grid: !!a.grid, keep: !!a.keep }).catch(e => { console.error('stills: ' + e.message); process.exit(1); });
  if (!r.files.length) { console.error(`no stills: the times asked for are outside the cut (0-${r.info.duration.toFixed(1)} s); nothing was deleted`); process.exit(1); }
  if (r.removed) log(`removed ${r.removed} older still(s) of ${a.cut} ${palette} in ${r.out} (--keep keeps them)`);
  r.files.forEach(f => log(f.file, `cam ${f.cam.toFixed(1)} px/s`, f.texts.map(x => x.id).join(' | ')));
}
