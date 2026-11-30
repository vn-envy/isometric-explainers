// node tools/doctor.mjs      (or: explainer doctor)
// Checks that this machine can make explainers, and says exactly what to do about anything missing:
// Node (20 or newer), the npm packages, a Chromium or Chrome (found automatically; $CHROME overrides), ffmpeg with
// libx264 ($FFMPEG overrides), the fonts, and the brand file. Then it builds an example and renders one still
// (out/doctor/), which proves the whole chain works. Exit 0 when everything passes.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KIT, OUT, CHROME, FFMPEG, SETUP_HINT, brand } from './lib.mjs';

let bad = 0;
const ok = (m) => console.log(`  ok    ${m}`);
const no = (m, fix) => { bad++; console.log(`  FAIL  ${m}\n        fix: ${fix}`); };
console.log('explainer doctor\n');

const major = Number(process.versions.node.split('.')[0]);
major >= 20 ? ok(`Node ${process.versions.node}`) : no(`Node ${process.versions.node} is too old`, 'install Node 20 or newer (https://nodejs.org)');

for (const m of ['esbuild', 'playwright-core', 'harfbuzzjs', 'wawoff2', 'typescript']) {
  fs.existsSync(path.join(KIT, 'node_modules', m)) ? ok(`package ${m}`) : no(`package ${m} is not installed`, `run: npm install   (in ${KIT})`);
}

if (!CHROME) no('no Chromium or Chrome', SETUP_HINT.chrome);
else {
  try {
    const pw = await import('playwright-core');
    const b = await pw.chromium.launch({ executablePath: CHROME, args: ['--disable-gpu'] });
    ok(`browser ${CHROME} (${b.version()})`); await b.close();
  } catch (e) {
    const linux = process.platform === 'linux' ? '\n    On Linux this is usually missing system libraries: run  sudo npx playwright install-deps chromium' : '';
    no(`browser ${CHROME} does not start (${String(e.message).split('\n')[0]})`, SETUP_HINT.chrome + linux);
  }
}

const ff = spawnSync(FFMPEG, ['-hide_banner', '-encoders'], { encoding: 'utf8' });
if (ff.error || ff.status !== 0) no(`ffmpeg not found or not runnable (${FFMPEG})`, SETUP_HINT.ffmpeg);
else if (!/libx264/.test(ff.stdout)) no(`ffmpeg ${FFMPEG} has no libx264 encoder`, 'install an ffmpeg build with libx264 (the usual packages have it)');
else ok(`ffmpeg ${FFMPEG} (libx264)`);

fs.existsSync(path.join(KIT, 'fonts', 'fonts.css')) ? ok('fonts (Inter, IBM Plex Mono, Instrument Serif; OFL)') : no('fonts/fonts.css is missing', 'restore the fonts/ folder from the package');
const B = brand();
const marks = ['light', 'dark'].filter(k => B.mark && B.mark[k]);
const missing = marks.filter(k => !fs.existsSync(B.mark[k]));
missing.length ? no(`brand mark file missing: ${missing.map(k => B.mark[k]).join(', ')}`, `fix the paths in ${B.file} (relative to that file), or remove "mark"`) : ok(`brand "${B.name || '(no name)'}"${B.tagline ? ` · ${B.tagline}` : ''}`);

if (!bad) {
  const out = path.join(OUT, 'doctor');
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(KIT, 'tools', 'stills.mjs'), 'wind-turbine', '--cut', 'short', '--palette', 'colour-light', '--times', '20', '--out', out], { cwd: KIT, encoding: 'utf8' });
  if (r.status === 0) ok(`rendered a test still in ${((Date.now() - t0) / 1000).toFixed(1)} s: ${path.relative(process.cwd(), out)}/`);
  else no('the test render failed', `read the error below, then run: explainer stills wind-turbine --cut short --palette colour-light --times 20\n${(r.stderr || r.stdout || '').split('\n').slice(-8).join('\n')}`);
}
console.log(bad ? `\n${bad} problem(s): fix them and run explainer doctor again.` : '\nAll good: this machine can make explainers. Next: explainer new <slug> "How a ... *works*" (see SKILL.md).');
process.exit(bad ? 1 : 0);
