// Shared helpers for the explainer tools: paths, arguments, the browser, ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');          // the package root
/** the git work tree the package sits in (for series mode's sync), or the package itself */
export const REPO = (() => { const r = spawnSync('git', ['-C', KIT, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : KIT; })();
/** the workspace: where your topics and renders live. $EXPLAINER_HOME, or the package itself (topics/, out/ here) */
export const HOME = process.env.EXPLAINER_HOME ? path.resolve(process.env.EXPLAINER_HOME) : KIT;
export const TOPICS = path.join(HOME, 'topics');
export const OUT = process.env.EXPLAINER_OUT ? path.resolve(process.env.EXPLAINER_OUT) : path.join(HOME, 'out');
/** the bare import a topic may use for the kit, wherever the topic lives (build.mjs maps it to kit/src) */
export const KIT_IMPORT = 'isometric-explainers/kit';

/** true when this module is the script node was started with (robust to spaces, symlinks and Windows paths) */
export function isMain(url) {
  try { return !!process.argv[1] && fs.realpathSync(fileURLToPath(url)) === fs.realpathSync(path.resolve(process.argv[1])); } catch { return false; }
}
/** the first existing file among candidates */
const firstFile = list => list.find(f => { try { return f && fs.statSync(f).isFile(); } catch { return false; } }) || null;
/** a command on PATH (resolved to a full path), or null */
function onPath(cmd) {
  const r = process.platform === 'win32' ? spawnSync('where', [cmd], { encoding: 'utf8' }) : spawnSync('sh', ['-c', `command -v ${cmd}`], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim().split(/\r?\n/)[0] : null;
}
/** Chromium or Chrome for rendering, found in this order: $CHROME; a Playwright-managed Chromium ($PLAYWRIGHT_BROWSERS_PATH,
 *  the default Playwright cache, /opt/pw-browsers; newest revision first); a system Chrome or Chromium. null if none. */
export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, path.join(home, '.cache', 'ms-playwright'), path.join(home, 'Library', 'Caches', 'ms-playwright'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'ms-playwright'), '/opt/pw-browsers'].filter(Boolean);
  const inRev = d => [path.join(d, 'chrome-linux64', 'chrome'), path.join(d, 'chrome-linux', 'chrome'), path.join(d, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
    path.join(d, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'), path.join(d, 'chrome-mac', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
    path.join(d, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'), path.join(d, 'chrome-win', 'chrome.exe'), path.join(d, 'chrome-win64', 'chrome.exe')];
  for (const root of roots) {
    let revs = []; try { revs = fs.readdirSync(root).filter(n => /^chromium-\d+$/.test(n)).sort((x, y) => Number(y.split('-')[1]) - Number(x.split('-')[1])); } catch { continue; }
    for (const r of revs) { const f = firstFile(inRev(path.join(root, r))); if (f) return f; }
  }
  const sys = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome'].map(onPath);
  return firstFile([...sys, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env['PROGRAMFILES(X86)'] && path.join(process.env['PROGRAMFILES(X86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')]);
}
/** ffmpeg, found as $FFMPEG, then on PATH, then in the usual install places. null if none. */
export function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  return onPath('ffmpeg') || firstFile(['/usr/local/bin/ffmpeg', '/opt/homebrew/bin/ffmpeg', '/usr/bin/ffmpeg']);
}
export const CHROME = findChrome() || '';
export const FFMPEG = findFfmpeg() || 'ffmpeg';
/** what stops a render before it starts: no browser, no ffmpeg (each line says how to fix it) */
export function preflight() {
  const out = [];
  if (!CHROME) out.push(SETUP_HINT.chrome);
  const r = spawnSync(FFMPEG, ['-hide_banner', '-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) out.push(SETUP_HINT.ffmpeg);
  return out;
}
export const SETUP_HINT = {
  chrome: 'No Chromium or Chrome found. Run: npx playwright install chromium   (or install Google Chrome, or set CHROME=/path/to/chrome)',
  ffmpeg: 'No ffmpeg found. Install it (macOS: brew install ffmpeg; Debian/Ubuntu: sudo apt-get install ffmpeg; Windows: winget install ffmpeg) or set FFMPEG=/path/to/ffmpeg',
};
/** the brand (brand.json, or the file named by $EXPLAINER_BRAND): the end card's name and tagline, the title card's
 *  eyebrow, the post copy's sign-off, and the mark (an SVG per theme, with a viewBox). Every field is optional.
 *  Looked up in $EXPLAINER_BRAND, then $EXPLAINER_HOME/brand.json, then the skill folder's brand.json. Mark paths are
 *  relative to the brand file and come back absolute. */
export function brand() {
  const f = process.env.EXPLAINER_BRAND ? path.resolve(process.env.EXPLAINER_BRAND)
    : [path.join(HOME, 'brand.json'), path.join(KIT, 'brand.json')].find(x => fs.existsSync(x)) || path.join(KIT, 'brand.json');
  const B = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  const dir = path.dirname(f), mark = B.mark ? Object.fromEntries(Object.entries(B.mark).map(([k, v]) => [k, path.resolve(dir, v)])) : null;
  return { name: B.name ?? '', tagline: B.tagline ?? '', eyebrow: B.eyebrow ?? 'HOW IT WORKS', signOff: B.signOff ?? '', mark, file: f };
}
export const ASPECTS = { '16x9': { width: 1920, height: 1080 }, '9x16': { width: 1080, height: 1920 } };
export const PALETTES = JSON.parse(fs.readFileSync(path.join(KIT, 'palettes.json'), 'utf8'));

/** --key value / --flag arguments plus positionals */
export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) { const k = a.slice(2); const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true; o[k] = v; }
    else o._.push(a);
  }
  return o;
}
/** the topic folder for a slug: topics/<slug> (daily work) or examples/<slug>; it holds world.ts, long.ts, short.ts */
export function sceneDir(slug) {
  for (const d of [path.join(TOPICS, slug), path.join(KIT, 'topics', slug), path.join(KIT, 'examples', slug)]) if (fs.existsSync(path.join(d, 'world.ts'))) return d;
  throw new Error(`no topic "${slug}": expected ${path.join(TOPICS, slug, 'world.ts')} (+ long.ts, short.ts), or examples/${slug}/world.ts. Create one with: explainer new ${slug} "How a ... *works*"`);
}
/** every topic slug (examples and daily topics) */
export function allTopics() {
  const out = [];
  const bases = [['examples', path.join(KIT, 'examples')], ['topics', TOPICS], ...(TOPICS !== path.join(KIT, 'topics') ? [['topics', path.join(KIT, 'topics')]] : [])];
  for (const [kind, d] of bases) { if (!fs.existsSync(d)) continue; for (const s of fs.readdirSync(d)) if (fs.existsSync(path.join(d, s, 'world.ts')) && !out.some(o => o.slug === s)) out.push({ slug: s, kind, dir: path.join(d, s) }); }
  return out;
}
/** the cuts: long = 16:9 (YouTube), short = 9:16 (Shorts, Reels, TikTok, X, LinkedIn), x = the short's X trim */
export const CUTS = { long: { aspect: '16x9', file: 'youtube-16x9' }, short: { aspect: '9x16', file: 'vertical-9x16' }, x: { aspect: '9x16', file: 'x-9x16' } };
export const X_LIMIT = 140;
/** THE length windows (s), stated once; the kit carries the same numbers (kit/src/pacing.ts WINDOWS, checked by
 *  selftest): long 4:40-5:20 (about 5 minutes, YouTube), short 2:00-2:50 (Shorts, Reels, TikTok; 2:00-2:20 also fits
 *  X), the X trim at most 2:20 */
export const WINDOWS = { long: [280, 320], short: [120, 170], x: [60, X_LIMIT] };
/** the windows per language (the kit's LANG_WINDOWS, the same numbers; selftest checks they match): a narrated cut
 *  cannot read faster than its voice, so the Indic windows run to 5:35 (long) and 2:55 (short; Shorts and Reels stop
 *  at 3:00); the X trim stays at 2:20 */
export const LANG_WINDOWS = {
  en: WINDOWS,
  hi: { long: [280, 335], short: [120, 175], x: [60, X_LIMIT] },
  bn: { long: [280, 335], short: [120, 175], x: [60, X_LIMIT] },
  te: { long: [280, 335], short: [120, 175], x: [60, X_LIMIT] },
};
/** the file name of a cut's deliverable: <slug>-youtube-16x9.mp4, or for a narrated language <slug>-hi-youtube-16x9.mp4,
 *  and a dry run (mock audio, never published) says so in the name: <slug>-hi-vertical-9x16-DRY-mock-audio.mp4 */
export const fileBase = (info, cut) => `${info.slug}${info.lang ? '-' + info.lang : ''}-${CUTS[cut].file}${info.dry ? '-DRY-mock-audio' : ''}`;
/** user-perceived characters (grapheme clusters; identical to code points for Latin text), as the kit counts them */
const SEG = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
export const glyphCount = s => (/[\u0300-\u036f\u0900-\u0dff\u200c\u200d\ufe00-\ufe0f\ud800-\udfff]/.test(s) ? [...SEG.segment(s)].length : [...s].length);
/** the platform ceilings a topic's own window can never pass: Shorts and Reels take 3:00; a long cut stays under 12 min */
const WINDOW_CAP = { long: [120, 720], short: [60, 180] };
/** a topic's recorded window override, checked: topic.json `windows` = { long: { range: [360, 420], decidedBy:
 *  "publisher", date: "YYYY-MM-DD", reason: "..." } }. The house windows stay the rule for every other topic; this is for
 *  one topic whose length the publisher decided, and QA (qa.mjs), the page (build.mjs) and the selftest all read it from
 *  here, so the decision lives in one file next to the topic. Returns { ranges, notes, problems }. */
export function windowOverride(T) {
  const out = { ranges: {}, notes: {}, problems: [] }, W = T && T.windows;
  if (W === undefined) return out;
  if (!W || typeof W !== 'object' || Array.isArray(W)) { out.problems.push('topic.json windows: an object like {"long": {"range": [360, 420], "decidedBy": "publisher", "date": "2026-10-16", "reason": "..."}}'); return out; }
  for (const [cut, o] of Object.entries(W)) {
    if (!WINDOW_CAP[cut]) { out.problems.push(`topic.json windows.${cut}: only the long and short cuts can have a topic window (the X trim's 2:20 is X's limit)`); continue; }
    const r = o && o.range, cap = WINDOW_CAP[cut];
    if (!Array.isArray(r) || r.length !== 2 || !r.every(Number.isFinite) || !(r[0] < r[1])) { out.problems.push(`topic.json windows.${cut}.range: [min, max] in seconds`); continue; }
    if (r[0] < cap[0] || r[1] > cap[1]) { out.problems.push(`topic.json windows.${cut}.range ${r.join('-')} s is outside what the platforms take (${cap.join('-')} s)`); continue; }
    if (!o.decidedBy || !String(o.decidedBy).trim()) out.problems.push(`topic.json windows.${cut}.decidedBy: who decided this length (the publisher)`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(o.date || ''))) out.problems.push(`topic.json windows.${cut}.date: when it was decided (YYYY-MM-DD)`);
    if (!o.reason || String(o.reason).trim().length < 10) out.problems.push(`topic.json windows.${cut}.reason: why this topic needs it (one sentence)`);
    if (out.problems.some(p => p.includes(`windows.${cut}.`))) continue;
    out.ranges[cut] = [r[0], r[1]];
    out.notes[cut] = `topic window ${r.join('-')} s, decided by ${o.decidedBy} on ${o.date} (house window ${WINDOWS[cut].join('-')} s)`;
  }
  return out;
}
/** the windows QA holds a topic's cuts to (slug, topic folder or a parsed topic.json) in a language: the house windows
 *  for the language (LANG_WINDOWS; English and no language: WINDOWS) plus a valid topic override, which is a publisher
 *  decision about the topic's cut and so holds for every language; `notes` says where a non-house window came from.
 *  The page applies the same rule (kit/src/pacing.ts windowOf(cut, lang)). */
export function windowsFor(topic, lang) {
  let T = topic;
  if (typeof topic === 'string') { const dir = fs.existsSync(path.join(topic, 'topic.json')) ? topic : (() => { try { return sceneDir(topic); } catch { return null; } })(); T = dir && fs.existsSync(path.join(dir, 'topic.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'topic.json'), 'utf8')) : {}; }
  const o = windowOverride(T || {}), H = (lang && LANG_WINDOWS[lang]) || WINDOWS;
  return { long: o.ranges.long || H.long, short: o.ranges.short || H.short, x: H.x, notes: o.notes, ranges: o.ranges };
}
/** anything that looks like a web address or a handle: a URL scheme, www., a dotted name with a 2+ letter ending
 *  (science.nasa.gov, esa.int, youtu.be/x, t.me/x) or an @handle. Used on the post copy, the source titles and every
 *  text the videos show */
export const URL_RE = /(https?:\/\/|www\.|[a-z0-9-]\.[a-z]{2,}(\/|\b)|(^|[\s(])@[a-z0-9_]{2,})/i;
export const buildDir = slug => path.join(OUT, '.build', slug);
export const pageUrl = slug => pathToFileURL(path.join(buildDir(slug), 'explainer.html')).href;
/** today's date where you are (YYYY-MM-DD; $EXPLAINER_TZ, e.g. Asia/Kolkata, to post for another time zone) */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: process.env.EXPLAINER_TZ || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
/** the output folder for a run: out/<date>-<slug>/ */
export const runDir = (slug, date = today()) => path.join(OUT, `${date}-${slug}`);
export function checkAspect(a) { if (!ASPECTS[a]) throw new Error(`aspect must be 16x9 or 9x16, got ${a}`); return a; }
export function checkPalette(p) { if (!PALETTES.palettes[p]) throw new Error(`unknown palette ${p}; one of ${Object.keys(PALETTES.palettes).join(', ')}`); return p; }
/** the colour palettes (kind "colour": colour-light, colour-dark): the only ones that keep every hue a subject names */
export const COLOUR_PALETTES = Object.keys(PALETTES.palettes).filter(p => PALETTES.palettes[p].kind === 'colour');
/** a topic's palette needs (topic.json `palette`): {needsColour: true, why: "..."} for a subject whose colours ARE the
 *  explanation (an aurora's green and red, a rainbow, a flame test): its captions name colours, so both cuts are made
 *  in colour palettes and the mono quota moves to another day. Accepts a parsed topic.json, a topic folder or a slug.
 *  Returns { needsColour, why, problems } */
export function paletteNeeds(topic) {
  let T = topic;
  if (typeof topic === 'string') { const dir = fs.existsSync(path.join(topic, 'topic.json')) ? topic : (() => { try { return sceneDir(topic); } catch { return null; } })(); T = dir && fs.existsSync(path.join(dir, 'topic.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'topic.json'), 'utf8')) : {}; }
  const P = T && T.palette, out = { needsColour: false, why: '', problems: [] };
  if (P === undefined) return out;
  if (!P || typeof P !== 'object' || Array.isArray(P) || typeof P.needsColour !== 'boolean') { out.problems.push('topic.json palette: {"needsColour": true, "why": "its captions name the colours it shows"}'); return out; }
  if (P.needsColour && (!P.why || String(P.why).trim().length < 10)) out.problems.push('topic.json palette.why: say why this topic needs colour (one sentence)');
  out.needsColour = P.needsColour; out.why = String(P.why || '');
  return out;
}

let pw = null;
export async function chromium() {
  if (!pw) pw = await import('playwright-core');
  if (!CHROME) throw new Error(SETUP_HINT.chrome);
  return pw.chromium.launch({ executablePath: CHROME, args: ['--disable-gpu', '--force-color-profile=srgb', '--autoplay-policy=no-user-gesture-required'] });
}
/** a page with the built explainer loaded for a cut and palette; returns [page, info] */
export async function openPage(browser, slug, cut, palette, o = {}) {
  if (!CUTS[cut]) throw new Error(`cut must be long, short or x, got ${cut}`);
  const { width, height } = ASPECTS[CUTS[cut].aspect];
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(pageUrl(slug) + '?still');
  // a narrated language: the narration (built from the stored clips by tools/voice.mjs) goes in with the cut
  const info = await p.evaluate(o2 => window.load(o2), { cut, palette, fps: o.fps || 30, ...(o.voice ? { lang: o.voice.lang, voice: o.voice } : {}) });
  if (errors.length) throw new Error(`page errors in ${slug}: ${errors.join(' | ')}`);
  p._errors = errors;
  return [p, info];
}
export function ffmpeg(argv, o = {}) {
  const r = spawnSync(FFMPEG, ['-hide_banner', ...argv], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error) throw new Error(r.error.code === 'ENOENT' ? `ffmpeg not found (${FFMPEG}). ${SETUP_HINT.ffmpeg}` : `ffmpeg failed to start: ${r.error.message}`);
  if (r.status !== 0 && !o.allowFail) throw new Error(`ffmpeg ${argv.join(' ')}\n${r.stderr.slice(-3000)}`);
  return o.stdout ? (r.stdout || '') + (r.stderr || '') : (r.stderr || '');
}
/** duration (s), size and streams of a media file, from ffmpeg -i (there is no ffprobe here) */
export function probe(file) {
  const e = ffmpeg(['-i', file], { allowFail: true });
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(e), v = /Stream #\d+:\d+[^:]*: Video: (\w+)[^\n]*?, (\w+)\([^)]*\)?[^\n]*?, (\d+)x(\d+)/.exec(e) || /Video: (\w+).*?(yuv\w+).*?(\d{3,4})x(\d{3,4})/.exec(e);
  const fps = /(\d+(?:\.\d+)?) fps/.exec(e), a = /Audio: (\w+)[^\n]*?(\d+) Hz/.exec(e), prof = /Video: h264 \((\w+)\)/.exec(e);
  return { duration: d ? (+d[1]) * 3600 + (+d[2]) * 60 + (+d[3]) : 0, vcodec: v && v[1], pix: v && v[2], width: v ? +v[3] : 0, height: v ? +v[4] : 0, fps: fps ? +fps[1] : 0,
    acodec: a && a[1], rate: a ? +a[2] : 0, profile: prof && prof[1], faststart: null, raw: e };
}
/** moov before mdat (faststart) */
export function isFaststart(file) {
  const fd = fs.openSync(file, 'r'), b = Buffer.alloc(1 << 16); fs.readSync(fd, b, 0, b.length, 0); fs.closeSync(fd);
  const m = b.indexOf('moov'), d = b.indexOf('mdat');
  return m >= 0 && (d < 0 || m < d);
}
export function log(...a) { console.log(...a); }
export function writeJSON(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n'); }
export function readJSON(f) { return JSON.parse(fs.readFileSync(f, 'utf8')); }
