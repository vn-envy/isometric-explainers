// node tools/build.mjs <slug>
// Bundles a topic (world.ts + long.ts + short.ts in topics/<slug>/ or examples/<slug>/) with the kit (esbuild, one
// IIFE) and writes out/.build/<slug>/explainer.html: the shape engine vendor/isogen.js inlined unmodified, the brand
// (brand.json: name, tagline, eyebrow, mark), the fonts (fonts/, OFL), a topic window if topic.json records one, and
// the bundle.
// Open the html in a browser for a live preview: explainer.html?cut=short&palette=mono-dark&t=12
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { KIT, KIT_IMPORT, args, sceneDir, buildDir, log, windowsFor, brand, isMain } from './lib.mjs';

export async function buildScene(slug) {
  const dir = sceneDir(slug), out = buildDir(slug);
  fs.mkdirSync(out, { recursive: true });
  const entry = `import * as K from '${KIT_IMPORT}';\nimport world from './world';\nimport long from './long';\nimport short from './short';\nK.mount(world, { long, short });\n`;
  const r = await build({ stdin: { contents: entry, resolveDir: dir, sourcefile: `${slug}-entry.ts`, loader: 'ts' }, bundle: true, format: 'iife', target: 'es2020', write: false, logLevel: 'silent', loader: { '.json': 'json' }, legalComments: 'none', alias: { [KIT_IMPORT]: path.join(KIT, 'kit', 'src', 'index.ts') } })
    .catch(e => { throw new Error(`build ${slug} failed:\n` + (e.errors || []).map(x => `  ${x.location ? x.location.file + ':' + x.location.line + ' ' : ''}${x.text}`).join('\n')); });
  if (r.warnings.length) log('build warnings:', r.warnings.map(w => w.text).join('; '));
  const js = r.outputFiles[0].text;
  const isogen = fs.readFileSync(path.join(KIT, 'vendor', 'isogen.js'), 'utf8');
  const B = brand(), marks = {}, viewBox = {};
  for (const k of ['light', 'dark']) {
    const f = B.mark && B.mark[k]; if (!f) continue;
    const svg = fs.readFileSync(f, 'utf8'), vb = (svg.match(/viewBox="([^"]+)"/) || [])[1];
    if (!vb) throw new Error(`brand mark ${f}: the <svg> needs a viewBox`);
    marks[k] = svg.replace(/<\?xml[^>]*>/, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, '');
    viewBox[k] = vb;
  }
  const fonts = pathToFileURL(path.join(KIT, 'fonts', 'fonts.css')).href;
  // a publisher-decided window for this topic (topic.json windows, checked by lib.mjs): the page fits and reports against
  // it, QA reads the same record; every other topic gets the house windows
  const ranges = windowsFor(dir).ranges, win = Object.keys(ranges).length ? `<script>window.__WINDOWS=${JSON.stringify(ranges)};</script>\n` : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${slug}</title>
<link rel="stylesheet" href="${fonts}">
<style>html,body{margin:0;overflow:hidden}#stage svg{display:block}</style></head>
<body><div id="stage"></div>
<script>/* vendor/isogen.js (unmodified) */\n${isogen}\n</script>
<script>window.__MARKS=${JSON.stringify(marks)};window.__MARK_VIEWBOX=${JSON.stringify(viewBox)};window.__BRAND=${JSON.stringify({ name: B.name, tagline: B.tagline, eyebrow: B.eyebrow })};</script>
${win}<script>/* ${path.relative(KIT, dir)} + kit */\n${js}\n</script>
</body></html>`;
  fs.writeFileSync(path.join(out, 'explainer.html'), html);
  return { html: path.join(out, 'explainer.html'), kb: Math.round(html.length / 1024) };
}

if (isMain(import.meta.url)) {
  const a = args(); if (!a._[0]) { console.error('usage: node tools/build.mjs <slug>'); process.exit(2); }
  const r = await buildScene(a._[0]);
  log('built', path.relative(process.cwd(), r.html), r.kb + ' KB');
}
