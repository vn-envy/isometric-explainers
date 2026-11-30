// node tools/selftest.mjs [--quick] [--all] [--series] [--voice]      (or: explainer selftest)
// The kit's quick test (about a minute, no video). With --series (a daily series run from fresh clones), first the
// day's memory: tools/sync.mjs must have run today (its stamp in out/.sync.json). Then it
// type-checks the kit and every topic, builds the examples and the topics not yet published (--all: every topic in
// topics/, which grows by one a day), checks each topic's paperwork (rules.mjs: sources, trend, post copy, imports
// only from the kit), then for each topic and cut:
//   - the full static QA in colour-light: the pacing QA on the timeline (length window, chapters, reading time, 0.6 s
//     text gaps, beat order, glyphs, the camera at rest at every text appearance) and the layout QA (safe areas,
//     overlaps, captions off moving parts, WCAG AA contrast, minimum text size) on frames sampled at every text;
//   - in every other palette: the layout QA on a sample of moments, and three rendered screenshots that must not be
//     blank (a real render through Chromium, so a palette that breaks drawing fails here);
//   - the X trim (cut x, the short minus its xDrop beats): the full static QA;
//   - the long cut clearly slower than the short (seconds per character >= 1.15x);
// then the pre-render gate's own parts: the every-frame QA (qa.mjs everyFrameQA) on four seconds of the first example
// (its report, the progress line it leaves out of a frame's key); a fresh `explainer new` scaffold in a scratch home
// (the paperwork rules name every piece of its text; a chip its world draws with no scheduled event is measured as the
// full QA measures it); the frozen-stretch rule on made-up frame keys; and the paperwork rules on a copy of an
// example's topic.json and script.md with placeholders, example-domain URLs and caption cells that point elsewhere put
// in, and real captions that only start like a pointer, which must pass (the v3 rules HELD for a day published under v2);
// a published topic (--all) is held to the QA version its day shipped with (ledger.json qaVersion, tools/qa.mjs): a
// check added since is printed as HELD, not failed;
// plus the palette picker over 60 simulated days against its rules and the ledger. --voice runs only the narration step
// against the local MOCK Sarvam server (tools/voice-selftest.mjs; it needs the voice test topic in topics/).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { args, chromium, openPage, allTopics, PALETTES, KIT, readJSON, writeJSON, log, today, windowsFor } from './lib.mjs';
import { buildScene } from './build.mjs';
import { staticQA, layoutQA, crossQA, everyFrameQA, paperworkQA, frozenRuns, PROGRESS_RE, FROZEN_SECS, publishedDay, QA_VERSION, QA_SINCE, Report } from './qa.mjs';
import { pick, checkHistory, readLedger } from './pick-palettes.mjs';
import { topicProblems, placeholderProblems } from './rules.mjs';
import { readStamp } from './sync.mjs';
import { voiceSelftest } from './voice-selftest.mjs';

const a = args(), t0 = Date.now(), fails = [];
const ok = (cond, what) => { if (!cond) fails.push(what); log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); return cond; };
if (a.voice) {
  await voiceSelftest(ok);
  log(`\nselftest --voice: ${fails.length ? fails.length + ' FAILED' : 'all passed'} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  fails.forEach(f => log('  - ' + f));
  process.exit(fails.length ? 1 : 0);
}

// the day's memory: earlier days live on other branches; sync.mjs must have brought them in today
const stamp = readStamp(), ledger = readLedger();
if (a.series) {
  ok(!!stamp && stamp.date === today() && stamp.ok, `sync: tools/sync.mjs ran today (${stamp ? `stamp ${stamp.date}${stamp.localOnly ? ', LOCAL ONLY' : `, ${stamp.branches} branches read`}` : 'no stamp: run node tools/sync.mjs first'})`);
  if (stamp?.localOnly) log('WARN sync was local only: the ledger may miss earlier days; say so in the delivery message');
}
const lastDay = ledger.days.length ? ledger.days[ledger.days.length - 1].date : null;
if (lastDay) { const gap = Math.round((Date.parse(today()) - Date.parse(lastDay)) / 864e5); if (gap > 1) log(`WARN the last published day is ${lastDay}, ${gap} days ago: if a day was missed, say so in the delivery message`); }
const published = new Set(ledger.days.map(d => d.slug));

const tsc = spawnSync(process.execPath, [path.join(KIT, 'node_modules/typescript/bin/tsc'), '-p', KIT], { encoding: 'utf8' });
ok(tsc.status === 0, 'typescript: kit and topics type-check' + (tsc.status ? '\n' + (tsc.stdout || tsc.stderr).slice(0, 2000) : ''));

// the examples and today's work (topics not yet in the ledger); --all checks every published topic too
const topics = allTopics().filter(t => a.all || t.kind === 'examples' || !published.has(t.slug)), palettes = Object.keys(PALETTES.palettes);
log(`     topics: ${topics.map(t => t.slug).join(', ')}${a.all ? '' : ` (published topics skipped: ${allTopics().filter(t => t.kind === 'topics' && published.has(t.slug)).length}; --all checks them)`}`);
for (const tp of topics) {
  const b0 = Date.now();
  const r = await buildScene(tp.slug).then(x => x, e => ({ error: e.message }));
  if (!ok(!r.error, `${tp.slug}: builds (${r.kb || 0} KB)${r.error ? ' ' + r.error : ''}`)) continue;
  // a published topic (--all) is held to the QA version its day shipped with (ledger.json qaVersion): checks added
  // since run and are printed as HELD, never failed; its published MP4s are not re-rendered to pass them
  const pub = publishedDay(tp.slug, ledger), old = pub && pub.qaVersion < QA_VERSION;
  const hold = R => (old ? R.holdTo(pub.qaVersion, `published ${pub.date}`) : R);
  if (old) log(`     ${tp.slug}: published ${pub.date} under QA v${pub.qaVersion} (current v${QA_VERSION}): newer checks are HELD, not failed`);
  // the paperwork: >= 3 real sources, the trend (daily topics), real post copy, imports from the kit only, and (QA v3)
  // no placeholder or pointer left in topic.json, script.md or world.ts
  const paper = hold(paperworkQA(tp.slug, tp.dir));
  let heldN = paper.held.length;
  ok(!paper.failures.length, `${tp.slug}: topic paperwork (sources, trend, post copy, kit-only imports, no placeholder left)${paper.failures.length ? ': ' + paper.failures.map(f => f.detail).join('; ') : ''}`);
  const browser = await chromium(), cutInfo = {};
  try {
    for (const cut of ['long', 'short']) {
      for (const pal of palettes) {
        const [p, info] = await openPage(browser, tp.slug, cut, pal);
        if (pal === 'colour-light') {
          cutInfo[cut] = info;
          const R = hold(await staticQA(p, info, cut)); heldN += R.held.length; R.failures.forEach(f => fails.push(`${tp.slug} ${cut} ${pal}: ${f.id}: ${f.detail}`)); log(R.text());
          const W = windowsFor(tp.dir);
          ok(JSON.stringify(info.target) === JSON.stringify(W[cut]), `${tp.slug} ${cut}: the kit's window ${JSON.stringify(info.target)} is the tools' ${JSON.stringify(W[cut])}${W.notes[cut] ? ` (${W.notes[cut]})` : ''}`);
        }
        else if (!a.quick) {
          const times = info.events.filter((e, i) => i % 3 === 0).map(e => +((e.at + e.until) / 2).toFixed(2));
          const R = hold(await layoutQA(p, info, times, `${tp.slug} ${cut} ${pal} layout`)); heldN += R.held.length;
          R.failures.forEach(f => fails.push(`${R.name}: ${f.id}: ${f.detail}`));
          log(`${R.failures.length ? 'FAIL' : 'ok  '} ${R.name}: ${times.length} moments${R.failures.length ? ' ' + R.failures.map(f => f.id + ' ' + f.detail).join('; ') : ''}`);
        }
        // three real screenshots: the title, the middle, the end card; none may be blank or throw
        for (const t of [info.titleCard.at + .8, info.duration / 2, info.duration - .5]) {
          await p.evaluate(x => window.render(x), t);
          const png = await p.screenshot({ type: 'jpeg', quality: 60 });
          if (png.length < 15000) fails.push(`${tp.slug} ${cut} ${pal}: frame at ${t.toFixed(1)} s looks blank (${png.length} bytes)`);
        }
        if (p._errors.length) fails.push(`${tp.slug} ${cut} ${pal}: page errors ${p._errors.join(' | ')}`);
        await p.close();
      }
      log(`ok   ${tp.slug} ${cut}: ${palettes.length} palettes rendered`);
    }
    const X = hold(crossQA(cutInfo.long, cutInfo.short)); X.failures.forEach(f => fails.push(`${tp.slug}: ${f.id}: ${f.detail}`)); log(X.text());
    // the X trim (the short cut minus its xDrop beats) must pass the same static QA, so the day it is needed it works
    const [px, ix] = await openPage(browser, tp.slug, 'x', 'colour-light');
    if (ix.xDrop?.length) { const R = hold(await staticQA(px, ix, 'x')); heldN += R.held.length; R.failures.forEach(f => fails.push(`${tp.slug} x: ${f.id}: ${f.detail}`)); log(R.text()); }
    await px.close();
  } finally { await browser.close(); }
  if (heldN) log(`WARN ${tp.slug}: ${heldN} check(s) newer than its QA v${pub.qaVersion} HELD (published ${pub.date}; a new render of it must pass them)`);
  log(`     ${tp.slug}: ${((Date.now() - b0) / 1000).toFixed(0)} s`);
}

// the every-frame QA (the pre-render gate make runs on whole cuts): four seconds of the first example's long cut, every
// frame; its key leaves out the fill width of the header's progress line, which must still be the one track-and-fill
// pair PROGRESS_RE finds (a 4 px bar the world draws is not taken for it)
const ex = topics.find(t => t.kind === 'examples');
if (ex) {
  const browser = await chromium();
  try {
    const [p, info] = await openPage(browser, ex.slug, 'long', 'colour-light'), mid = Math.round(info.duration * 15) / 30;
    const R = await everyFrameQA(p, info, 'long', { from: mid, to: mid + 4 }), ids = R.checks.map(c => c.id);
    const want = ['safe-area', 'overlap', 'contrast', 'mark-contrast', 'leader-crosses-text', 'item-during-action', 'reading-time-measured', 'frozen-stretches-approx'];
    ok(R.frames === 120 && want.every(k => ids.includes(k)) && !p._errors.length, `every-frame QA: ${ex.slug} long ${mid.toFixed(2)}-${(mid + 4).toFixed(2)} s, ${R.frames} frames in ${R.seconds.toFixed(1)} s, ${R.checks.length} checks (${R.failures.map(f => f.id).join(', ') || 'none failed'})${p._errors.length ? '; page errors ' + p._errors.join(' | ') : ''}`);
    const svg = await p.evaluate(t => window.frameSVG(t), mid), bars = svg.match(PROGRESS_RE) || [];
    const gauge = '<rect x="40" y="60" width="12" height="4" rx="2" fill="#336699" opacity="1"/><rect x="40" y="70" width="30" height="4" rx="2" fill="#336699"/>', gb = gauge.match(PROGRESS_RE) || [];
    ok(bars.length === 1 && !gb.length, `every-frame QA: a story frame has the header's progress line where PROGRESS_RE looks for it (${bars.length} of 1 track-and-fill pair; if the kit's header changed, update PROGRESS_RE in tools/qa.mjs), and a 4 px bar the world draws is not taken for it (${gb.length})`);
    await p.close();
  } finally { await browser.close(); }
}
// a topic as `explainer new` scaffolds it, in a scratch EXPLAINER_HOME: the paperwork rules name every piece of the
// scaffold's text (so SCAFFOLD_CAPTIONS, SCAFFOLD_LABELS and scriptScaffold in rules.mjs keep step with new-topic.mjs);
// then, with a chip the world draws for one second (a text with no scheduled event), the every-frame QA measures it as
// the full QA does (frames.json keeps no words): its 8 px text is caught, and no reading time is asked of it
{
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-new-')), slug = 'selftest-scaffold', env = { ...process.env, EXPLAINER_HOME: home };
  try {
    const nt = spawnSync(process.execPath, [path.join(KIT, 'tools', 'new-topic.mjs'), slug, 'How a test rig *turns*'], { encoding: 'utf8', env });
    const dir = path.join(home, 'topics', slug), Q = nt.status === 0 ? placeholderProblems(dir) : [];
    const w = Q.find(p => /^world\.ts still has the scaffold's/.test(p)) || '', s = Q.find(p => /^script\.md still has the scaffold's/.test(p)) || '';
    const miss = [[/\b3 captions\b/.test(w), 'its 3 captions'], ...['"THE PART"', '"16 m"', '"1 → 2"'].map(x => [w.includes(x), x]), ...['what is trending', '"..." table cells', '[S1] ...', 'The beats it keeps'].map(x => [s.includes(x), x])].filter(([y]) => !y).map(([, x]) => x);
    ok(nt.status === 0 && !miss.length, `paperwork rules: a fresh \`explainer new\` scaffold has every piece of its text named${nt.status ? ': new-topic.mjs failed: ' + (nt.stderr || nt.stdout).slice(0, 300) : miss.length ? '; not named (match SCAFFOLD_CAPTIONS, SCAFFOLD_LABELS and scriptScaffold in tools/rules.mjs to tools/new-topic.mjs): ' + miss.join(', ') : ''}`);
    const wf = path.join(dir, 'world.ts'), ws = nt.status === 0 ? fs.readFileSync(wf, 'utf8') : '', i = ws.indexOf('  return s;\n}');
    if (ok(i > 0, 'every-frame QA: the scaffold\'s draw() takes a chip the world draws')) {
      fs.writeFileSync(wf, ws.slice(0, i) + "  if (t > 15 && t < 16) s += K.chip(300, 850, 'MOTOR ON', K.accent('structure'), { id: 'blip', kind: 'chip', size: 8 });\n" + ws.slice(i));
      const q = spawnSync(process.execPath, [path.join(KIT, 'tools', 'qa.mjs'), '--static', slug, '--cut', 'long', '--every-frame'], { encoding: 'utf8', env }), out = q.stdout || '';
      const ef = out.indexOf('every frame (') >= 0 ? out.slice(out.indexOf('every frame (')) : '', line = id => (new RegExp(`^\\s*(ok  |FAIL) ${id}: .*$`, 'm').exec(ef) || [''])[0].trim();
      const rt = line('reading-time-measured'), ms = line('min-size');
      ok(/^ok/.test(rt) && /^FAIL.*\bblip\b/.test(ms), `every-frame QA: a text with no scheduled event (a chip the world draws for 1 s, its text 8 px) is seen (${ms.slice(0, 80) || 'no min-size line'}) and measured as the full QA measures it, with no reading time asked (${rt || 'no every-frame report: ' + (q.stderr || out).slice(-300)})`);
    }
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
}
// the frozen-stretch rule: a frame repeated for FROZEN_SECS or more is flagged, from its first frame to the first that
// differs; a frame short of it is not; inside a hold (+- 0.5 s) it is deliberate
{
  const fz = (keys, holds = []) => frozenRuns(keys, 30, { duration: keys.length / 30, holds }), moving = (n, p) => Array.from({ length: n }, (_, i) => p + i);
  const six = [...moving(30, 'a'), ...Array(FROZEN_SECS * 30 + 1).fill('still'), ...moving(30, 'b')], under = [...moving(30, 'a'), ...Array(FROZEN_SECS * 30).fill('still'), ...moving(30, 'b')];
  const r6 = fz(six), ru = fz(under), rh = fz(six, [[.6, 7.6]]);
  ok(r6.length === 1 && Math.abs(r6[0][0] - 1) < 1e-9 && Math.abs(r6[0][1] - (1 + (FROZEN_SECS * 30 + 1) / 30)) < 1e-9 && !ru.length && !rh.length, `frozen-stretches-approx: a frame repeated ${FROZEN_SECS} s is flagged (${JSON.stringify(r6.map(x => x.map(v => +v.toFixed(2))))}), ${(FROZEN_SECS - 1 / 30).toFixed(2)} s is not (${ru.length}), and inside a hold it is deliberate (${rh.length})`);
}
// the paperwork rules: a real topic passes; placeholders, example-domain and local URLs, and caption cells that point
// elsewhere are caught, and ordinary captions that only start like a pointer are not (a copy of the first example's
// topic.json and script.md; a world.ts only where a case writes one, with no imports)
if (ex) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'explainer-rules-'));
  try {
    const T0 = readJSON(path.join(ex.dir, 'topic.json')), md0 = fs.readFileSync(path.join(ex.dir, 'script.md'), 'utf8');
    const probs = (T, md = md0, ws = null) => {
      writeJSON(path.join(tmp, 'topic.json'), T); fs.writeFileSync(path.join(tmp, 'script.md'), md);
      if (ws === null) fs.rmSync(path.join(tmp, 'world.ts'), { force: true }); else fs.writeFileSync(path.join(tmp, 'world.ts'), ws);
      return topicProblems(tmp);
    };
    const base = probs(T0);
    ok(!base.length, `paperwork rules: ${ex.slug}'s topic.json and script.md pass${base.length ? ': ' + base.join('; ') : ''}`);
    const src = (k, v) => { const T = structuredClone(T0); T.sources[0][k] = v; return probs(T); };
    const cases = [['title', 'PlaceHolder: the main source'], ['url', 'https://www.nasa.gov/placeholder-page'], ['url', 'https://example.com/report'], ['url', 'https://data.example.org/x'],
      ['url', 'https://example.net'], ['url', 'http://dev.localhost/notes'], ['url', 'http://localhost:8080/notes'], ['url', 'http://192.168.1.20/paper.pdf'], ['url', 'http://[::1]/x']];
    const missed = cases.filter(([k, v]) => !src(k, v).some(p => /^source 1: (the (title|url) (is a placeholder|points at no real source)|its url is not a real)/.test(p))).map(([k, v]) => `${k} ${v}`);
    ok(!missed.length, `paperwork rules: ${cases.length} placeholder or no-real-source source entries caught${missed.length ? '; missed: ' + missed.join(', ') : ''}`);
    // caption cells: flagged when empty, a placeholder or only a pointer, in every Caption column, with or without outer
    // pipes; must pass: real captions that start like a pointer, a wrapped sentence, the hold row, a captionless row;
    // a "..." cell is named once, with the scaffold's placeholders (and its line)
    const flag = ['(see world.ts)', '', 'as above', 'see `site`', '(tbc)', 'TODO: write it', 'Same as the long cut.'];
    const pass = ['Seen from the Sun, the bend swings it the way the planet moves.', 'See the lid trap the smog.', 'See how the blades turn.', 'Unchanged for a billion years.', 'As on Earth, so on Mars.', 'Same as before: the wheel turns.',
      'Idem: the pump repeats the cycle.', 'Cf. the heart: two pumps in one.', '(The rotor turns once every four seconds.)', 'A todo list for the robot arm.', 'The placeholder bit holds the slot until data arrives.'];
    const table = '\n| Beat | Caption | On screen | Sources |\n|---|---|---|---|\n' + flag.map((c, i) => `| \`f${i}\` | ${c} | x | [S1] |\n`).join('') + pass.map((c, i) => `| \`p${i}\` | ${c} | x | [S1] |\n`).join('') +
      '| `hold` | (none) | x | |\n| `c0` | (no caption: the camera holds) | x | |\n| `d0` | ... | x | [S1] |\n' +
      '\n| Beat | Caption (long) | Caption (short) |\n|---|---|---|\n| `f7` | The wheel turns once a second. | (see world.ts) |\n\nBeat | Caption | Sources\n---|---|---\n`f8` | as below | [S1]\n';
    const P2 = probs(T0, md0 + table), got = P2.filter(p => /the caption cell/.test(p)).map(p => /\(`([\w-]+)`\)/.exec(p)?.[1]), want = [...flag.map((_, i) => 'f' + i), 'f7', 'f8'];
    const dots = P2.some(p => /scaffold's placeholders \("\.\.\." table cells \(line \d+\)\)/.test(p));
    ok(JSON.stringify(got) === JSON.stringify(want) && dots, `paperwork rules: caption cells that are empty, a placeholder or only a pointer are caught (every Caption column, tables with or without outer pipes); ${pass.length} real captions that start like a pointer, the hold row and a captionless row pass; a "..." cell is named once (flagged: ${got.join(', ') || 'none'}; want ${want.join(', ')}${dots ? '' : '; the "..." cell was not named with the scaffold\'s placeholders'})`);
    // on-screen text and the post copy: a placeholder and the scaffold's size label are caught; the word in a real
    // sentence and a topic's own "16 m" label pass
    const T1 = structuredClone(T0), T2 = structuredClone(T0); T1.post.lines = ['A todo list for the robot arm.']; T2.post.hook = 'TODO: the hook';
    const P3 = probs(T1, md0, "const a = { text: 'A todo list for the robot arm.' }, b = { short: 'The placeholder bit holds the slot.' }, c = { text: 'TBD' }, d = { id: 'len', text: '16 m' }, e = { id: 'size', text: '16 m' };\n"), P4 = probs(T2);
    const okW = P3.some(p => /^world\.ts: 1 on-screen text\(s\) still a placeholder \("TBD"\)/.test(p)) && P3.some(p => /scaffold's on-screen text \(the size label "16 m"\)/.test(p)) && !P3.some(p => /post block/.test(p)) && P4.some(p => /post block still has a placeholder \("TODO: the hook"\)/.test(p));
    ok(okW, `paperwork rules: a placeholder on screen ("TBD") or in the post copy ("TODO: the hook") and the scaffold's "16 m" size label are caught; "a todo list" in a real line and a topic's own "16 m" label pass${okW ? '' : ': ' + [...P3, ...P4].join('; ')}`);
    // QA versions: a day published under v2 is held to the v1 paperwork (two sources fail) but not to the v3 rules
    // (a pointer caption cell is HELD)
    const T3 = structuredClone(T0); T3.sources = T3.sources.slice(0, 2); probs(T3, md0 + '\n| Beat | Caption |\n|---|---|\n| `x` | (see world.ts) |\n');
    const HP = paperworkQA(ex.slug, tmp).holdTo(2, 'test'), hf = HP.failures.map(f => f.id).join(), hh = HP.held.map(f => f.id).join();
    ok(hf === 'paperwork' && hh === 'paperwork-placeholders', `QA versions: the paperwork of a day published under v2 fails a v1 rule (failed: ${hf || 'none'}) and holds the v3 ones (held: ${hh || 'none'})`);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}


// the palette picker over 60 days keeps its rules; the real ledger does too
const L = { days: [] };
for (let i = 0; i < 60; i++) { const d = new Date(Date.parse('2027-01-01T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), pk = pick(L, d); L.days.push({ date: d, slug: 'sim-' + i, palettes: { '16x9': pk['16x9'], '9x16': pk['9x16'] } }); }
const bad = checkHistory(L);
ok(!bad.length, `palette picker: 60 simulated days keep the rules${bad.length ? ': ' + bad.slice(0, 3).join('; ') : ''}`);
// ... and with a topic that needs colour every fifth day (an aurora, a rainbow): colour palettes only on those days, the
// mono quota made up on the days after
const LC = { days: [] };
for (let i = 0; i < 60; i++) {
  const d = new Date(Date.parse('2027-03-01T00:00:00Z') + i * 864e5).toISOString().slice(0, 10), nc = i % 5 === 2, pk = pick(LC, d, { needsColour: nc });
  LC.days.push({ date: d, slug: 'simc-' + i, palettes: { '16x9': pk['16x9'], '9x16': pk['9x16'] }, ...(pk.rule ? { paletteRule: pk.rule } : {}) });
}
const badC = checkHistory(LC), colourOk = LC.days.filter(e => e.paletteRule).every(e => ['16x9', '9x16'].every(k => PALETTES.palettes[e.palettes[k]].kind === 'colour'));
ok(!badC.length && colourOk, `palette picker: 60 days with a colour-only topic every fifth day keep the rules${badC.length ? ': ' + badC.slice(0, 3).join('; ') : ''}${colourOk ? '' : ' (a colour-only day got a mono or accent palette)'}`);
const realBad = checkHistory(readLedger());
ok(!realBad.length, `ledger.json keeps the rules${realBad.length ? ': ' + realBad.join('; ') : ''}`);
// the published-topic rule: every day records the QA version it shipped with, and a report held to an older version
// keeps a newer check's failure as HELD (not a failure) while an older check still fails
const noVer = ledger.days.filter(d => !Number.isInteger(d.qaVersion) || d.qaVersion < 1 || d.qaVersion > QA_VERSION);
ok(!noVer.length, `ledger.json: every published day records its QA version (1-${QA_VERSION})${noVer.length ? ': missing or out of range on ' + noVer.map(d => d.date + ' ' + d.slug).join(', ') : ''}`);
const newer = Object.keys(QA_SINCE).find(k => QA_SINCE[k] === QA_VERSION), HR = new Report('hold');
HR.check('overlap', false, 'a v1 check'); if (newer) HR.check(newer, false, `a v${QA_VERSION} check`); HR.check('contrast', true); HR.holdTo(QA_VERSION - 1, 'test');
ok(HR.failures.length === 1 && HR.failures[0].id === 'overlap' && HR.held.length === (newer ? 1 : 0), `QA versions: a topic held to QA v${QA_VERSION - 1} keeps a v${QA_VERSION} check (${newer || 'none'}) as HELD and still fails a v1 one`);

const secs = (Date.now() - t0) / 1000;
log(`\nselftest: ${fails.length ? fails.length + ' FAILED' : 'all passed'} in ${secs.toFixed(0)} s`);
fails.forEach(f => log('  - ' + f));
process.exit(fails.length ? 1 : 0);
