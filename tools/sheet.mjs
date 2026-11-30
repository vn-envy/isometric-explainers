// node tools/sheet.mjs <run dir> --cut long|short|x
// The contact sheet for one cut: the title, every beat with its caption up, every chapter card, the hold and the end
// card, labelled with the beat, chapter and time. It uses the stills frames.mjs saved while rendering; when they are
// missing it renders them from the page. Writes <run dir>/<slug>-<cut>-sheet.jpg.
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { args, chromium, openPage, readJSON, KIT, log, fileBase, brand, isMain } from './lib.mjs';
import { buildScene } from './build.mjs';

const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** the moments a sheet shows: [{t, name, label, sub}] */
export function sheetMoments(info) {
  // a cut with its own title-card headline (the short cut's hook) is labelled with it
  const m = [{ t: info.titleCard.at + 1.2, name: '00-title', label: 'TITLE', sub: info.titleCard.headline ? info.titleCard.headline.replace(/\*/g, '') : info.title }];
  // a chapter tile is labelled with its YouTube chapter time (chapters.txt: the chapter's start rounded up), not the
  // thumbnail's moment, so the sheet and the description agree
  info.chapters.forEach((c, i) => { if (c.card) m.push({ t: c.card.textAt + 1.2, stamp: Math.ceil(c.at - 1e-3), name: `c${String(i + 1).padStart(2, '0')}-card`, label: `CHAPTER ${i + 1}`, sub: c.title }); });
  info.beats.forEach(b => {
    if (b.hold) { m.push({ t: b.a + Math.min(2.5, (b.b - b.a) / 2), name: 'zz-hold', label: 'FINAL HOLD', sub: 'everything running' }); return; }
    const lastItem = Math.max(b.textAt, ...b.items.map(x => x.at));
    m.push({ t: Math.min(b.readEnd - .3, Math.max(b.textAt + 2.2, lastItem + .6)), name: `b${String(b.n).padStart(2, '0')}-${b.id}`, label: `${String(b.n).padStart(2, '0')} · ${b.id.toUpperCase()} · ${b.chapter}`, sub: b.text });
  });
  m.push({ t: info.end.soonAt + 1.0, name: 'zz-end', label: 'END CARD', sub: [brand().name, brand().tagline].filter(Boolean).join(' · ') || 'end card' });
  return m.sort((a, b) => a.t - b.t);
}

export async function buildSheet(dir, cut, o = {}) {
  const info = readJSON(path.join(dir, 'timeline.json'));
  const moments = sheetMoments(info), sd = path.join(dir, 'stills');
  fs.mkdirSync(sd, { recursive: true });
  const missing = moments.filter(m => !fs.existsSync(path.join(sd, m.name + '.jpg')));
  const b = await chromium();
  try {
    if (missing.length) {
      if (!o.noBuild) await buildScene(info.slug);
      const vf = path.join(dir, 'voice.json'), voice = fs.existsSync(vf) ? readJSON(vf) : null;
      const [p] = await openPage(b, info.slug, cut, info.palette, voice ? { voice: voice.spec } : {});
      for (const m of missing) { await p.evaluate(t => window.render(t), m.t); await p.screenshot({ path: path.join(sd, m.name + '.jpg'), type: 'jpeg', quality: 92 }); }
      await p.close();
    }
    const vertical = info.aspect === '9x16', cols = vertical ? 6 : 5, cw = vertical ? 300 : 372, ch = vertical ? 533 : 209;
    const PG = JSON.parse(fs.readFileSync(path.join(KIT, 'palettes.json'), 'utf8')), pal = PG.palettes[info.palette], page = PG.pages[pal.page];
    const fonts = pathToFileURL(path.join(KIT, 'fonts', 'fonts.css')).href;
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${fonts}"><style>
body{margin:0;background:${page.bg};color:${page.muted};font-family:'IBM Plex Mono'}h1{font:400 40px 'Instrument Serif','Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Telugu';color:${page.ink};margin:26px 28px 4px}
.s{font:500 14px 'IBM Plex Mono';letter-spacing:2px;margin:0 28px 18px}.g{display:grid;grid-template-columns:repeat(${cols},${cw}px);gap:14px;padding:0 28px 28px}
.c img{width:${cw}px;height:${ch}px;display:block;border:1px solid ${page.track}}.c .l{font:500 12px 'IBM Plex Mono';letter-spacing:1px;margin-top:6px;color:${page.ink};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.c .t{font:400 12px Inter,'Noto Sans Devanagari','Noto Sans Bengali','Noto Sans Telugu';color:${page.muted};height:32px;overflow:hidden;margin-top:2px}</style>
<h1>${esc(info.title)} · ${cut === 'long' ? 'long cut' : cut === 'short' ? 'short cut' : 'X trim'}${info.lang ? ` · ${info.lang.toUpperCase()} narration${info.dry ? ' · DRY RUN, MOCK AUDIO' : ''}` : ''}</h1>
<div class="s">${info.aspect.replace('x', ':')} · ${info.width}×${info.height} · ${mmss(info.duration)} · ${info.palette.toUpperCase()} · ${info.chapters.length} CHAPTERS · ${info.beats.length - 1} BEATS</div>
<div class="g">${moments.map(m => `<div class="c"><img src="${pathToFileURL(path.join(sd, m.name + '.jpg')).href}"><div class="l">${esc(m.label)} · ${mmss(m.stamp ?? m.t)}</div><div class="t">${esc(m.sub || '')}</div></div>`).join('')}</div>`;
    fs.writeFileSync(path.join(dir, 'sheet.html'), html);
    const p = await b.newPage({ viewport: { width: 28 * 2 + cols * cw + (cols - 1) * 14, height: 800 }, deviceScaleFactor: 1 });
    await p.goto(pathToFileURL(path.join(dir, 'sheet.html')).href);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(200);
    const file = path.join(path.dirname(dir), `${fileBase(info, cut)}-sheet.jpg`);
    await p.screenshot({ path: file, fullPage: true, type: 'jpeg', quality: 86 });
    return { file, moments };
  } finally { await b.close(); }
}

if (isMain(import.meta.url)) {
  const a = args();
  if (!a._[0] || !a.cut) { console.error('usage: node tools/sheet.mjs <run dir> --cut long|short|x'); process.exit(2); }
  const dir = path.resolve(a._[0], fs.existsSync(path.join(a._[0], a.cut, 'timeline.json')) ? a.cut : '.');
  const r = await buildSheet(dir, a.cut);
  log(r.file);
}
