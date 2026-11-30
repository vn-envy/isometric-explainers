// node tools/timeline.mjs <slug> [--cut long|short|x|all] [--json]
// Prints each cut's computed timeline without rendering a frame: its length against the target, the chapters (with
// YouTube timestamps), and every beat with its times (camera move, caption words, reading time, hand-off). Use it while
// writing a cut: the kit derives every duration from the words, so this is where a cut gets too long or too short.
import { args, chromium, openPage, log, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';

export const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export async function timelines(slug, cuts = ['long', 'short'], palette = 'colour-light', o = {}) {
  if (!o.noBuild) await buildScene(slug);
  const b = await chromium(), out = {};
  try {
    for (const cut of cuts) { const [p, info] = await openPage(b, slug, cut, palette); out[cut] = info; await p.close(); }
  } finally { await b.close(); }
  return out;
}
export function describe(info) {
  const L = [];
  const tg = info.target ? ` (target ${mmss(info.target[0])}-${mmss(info.target[1])})` : '';
  L.push(`${info.slug} · ${info.cut} · ${info.aspect} · ${mmss(info.duration)} = ${info.duration.toFixed(1)} s${tg}`);
  info.warnings.forEach(w => L.push(`  ! ${w}`));
  L.push('  chapters:');
  info.chapters.forEach(c => L.push(`    ${mmss(c.at).padStart(5)}  ${c.title}  (${(c.end - c.at).toFixed(1)} s)`));
  L.push('  beats:            a   move  text   read  hold-end  b     words');
  info.beats.forEach(bt => L.push(`    ${String(bt.n).padStart(2)} ${bt.id.padEnd(10)} ${bt.a.toFixed(1).padStart(6)} ${bt.M.toFixed(1).padStart(4)} ${bt.textAt.toFixed(1).padStart(6)} ${bt.read.toFixed(1).padStart(5)} ${bt.readEnd.toFixed(1).padStart(7)} ${bt.b.toFixed(1).padStart(6)}  ${bt.text ? bt.text.slice(0, 60) : '(hold)'}`));
  return L.join('\n');
}

if (isMain(import.meta.url)) {
  const a = args(); if (!a._[0]) { console.error('usage: node tools/timeline.mjs <slug> [--cut long|short|x|all] [--json]'); process.exit(2); }
  const cuts = !a.cut || a.cut === 'all' ? ['long', 'short'] : [a.cut];
  const r = await timelines(a._[0], cuts, a.palette || 'colour-light');
  for (const c of cuts) log(a.json ? JSON.stringify(r[c], null, 1) : describe(r[c]));
}
