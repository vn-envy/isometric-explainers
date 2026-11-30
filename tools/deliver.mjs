// node tools/deliver.mjs out/<date>-<slug> [--to <folder>] [--cut long|short]      (default --to: out/deliver/<date>-<slug>)
// SKILL.md step 7: copies a QA-green run's finished files into one folder (default out/deliver/<date>-<slug>; never
// into the package's source folders, so deliverables are never committed by accident):
//   <slug>-youtube-16x9.mp4, <slug>-vertical-9x16.mp4 (+ <slug>-x-9x16.mp4 when the X trim was made),
//   <slug>-youtube-16x9-sheet.jpg, <slug>-vertical-9x16-sheet.jpg, post-copy.md (post.md as checked), chapters.txt
// then prints their absolute paths, one per line (hand them to whoever publishes). It refuses a run that is not QA green, a post copy
// with problems (post.mjs --check), a pair with a cut or a file missing, and a narrated run that is a --dry run (mock
// audio) or whose text is not approved. Voice is off by default: the daily delivery is the English pair.
// --cut long|short (SKILL.md step 10: one cut passed, the other did not): only that cut's files (the short's X trim too
// when its own checks passed) and the post copy, when every QA report of that cut is green.
import fs from 'node:fs';
import path from 'node:path';
import { args, readJSON, log, KIT, OUT, CUTS, fileBase, isMain } from './lib.mjs';
import { writePost } from './post.mjs';
import { approvalState, LANGS } from './voice-lib.mjs';

/** every QA report of one cut green (qa.json): its static, frames and file reports, by name */
function cutGreen(run, meta, cut) {
  const f = path.join(run, 'qa.json'), tl = path.join(run, cut, 'timeline.json');
  if (!fs.existsSync(f) || !fs.existsSync(tl)) return false;
  const q = readJSON(f), info = readJSON(tl), name = `${meta.slug}${meta.lang ? ' ' + meta.lang : ''} ${cut} (`, file = `${fileBase(info, cut)}.mp4`;
  const mine = (q.reports || []).filter(r => r.name.startsWith(name) || r.name.startsWith(file));
  return mine.length >= 2 && mine.every(r => r.checks.every(c => c.ok || c.held));
}

export function deliver(run, to, o = {}) {
  const meta = readJSON(path.join(run, 'run.json')), only = o.cut;
  if (only && !['long', 'short'].includes(only)) throw new Error('--cut: long or short');
  if (only ? !cutGreen(run, meta, only) : meta.qa !== 'green') throw new Error(`${path.basename(run)}${only ? ` ${only} cut` : ''} is not QA green (${meta.qa || 'no QA yet'}): fix it and re-make, never deliver it`);
  if (meta.dry) throw new Error(`${path.basename(run)} is a --dry run (MOCK audio): it is never delivered`);
  if (meta.lang) { const st = approvalState(meta.slug, meta.lang); if (!st.ok) throw new Error(`the ${LANGS[meta.lang]?.name || meta.lang} text is not approved (${st.why}): a narrated cut is delivered only after the publisher signs it off`); }
  const post = writePost(run, { check: true });
  if (post.problems.length) throw new Error(`post.md has ${post.problems.length} problem(s): ${post.problems.join('; ')}`);
  const dest = path.resolve(to);
  for (const src of ['kit', 'tools', 'examples', 'topics', 'bin', 'vendor', 'fonts']) { const d = path.join(KIT, src); if (dest === d || dest.startsWith(d + path.sep)) throw new Error(`--to ${dest} is inside the package's ${src}/ folder: deliver to out/ (the default) or a folder outside the package`); }
  // the cuts this run made (English: the pair, both required; a narrated run: what it made)
  let cuts = Object.keys(CUTS).filter(c => fs.existsSync(path.join(run, c, 'timeline.json')));
  if (only) cuts = cuts.filter(c => c === only || (only === 'short' && c === 'x' && cutGreen(run, meta, 'x')));
  else if (!meta.lang) for (const c of ['long', 'short']) if (!cuts.includes(c)) throw new Error(`the ${c} cut is missing: the day is the pair (--cut ${c === 'long' ? 'short' : 'long'} delivers the one that passed, SKILL.md step 10)`);
  const want = [];
  for (const c of cuts) {
    const info = readJSON(path.join(run, c, 'timeline.json')), base = fileBase(info, c);
    want.push([`${base}.mp4`, `${base}.mp4`]);
    if (c !== 'x') want.push([`${base}-sheet.jpg`, `${base}-sheet.jpg`]);
  }
  want.push(['post.md', 'post-copy.md']);
  if (cuts.includes('long')) want.push(['chapters.txt', 'chapters.txt']);
  const missing = want.filter(([f]) => !fs.existsSync(path.join(run, f))).map(([f]) => f);
  if (missing.length) throw new Error(`missing in ${run}: ${missing.join(', ')}`);
  fs.mkdirSync(dest, { recursive: true });
  const out = want.map(([f, name]) => { const p = path.join(dest, name); fs.copyFileSync(path.join(run, f), p); return p; });
  return { dest, files: out, meta };
}

if (isMain(import.meta.url)) {
  const a = args();
  if (!a._[0]) { console.error('usage: node tools/deliver.mjs out/<date>-<slug> [--to <folder>] [--cut long|short]'); process.exit(2); }
  if (!a.to || a.to === true) a.to = path.join(OUT, 'deliver', path.basename(path.resolve(a._[0])));
  try {
    const r = deliver(path.resolve(a._[0]), a.to, { cut: a.cut });
    log(`deliver: ${r.files.length} files for ${r.meta.slug} ${r.meta.date} in ${r.dest} (hand every one to the user):`);
    r.files.forEach(f => console.log(f));
  } catch (e) { console.error('deliver FAILED: ' + e.message); process.exit(1); }
}
