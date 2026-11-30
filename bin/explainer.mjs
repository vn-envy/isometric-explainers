#!/usr/bin/env node
// explainer <command> [arguments]: one entry point for every tool in tools/. Run `explainer help` for the list and
// `explainer help <command>` (or `explainer <command> --help`) for one command's notes and every option.
// Each command runs tools/<file> with the same arguments, from the package root, and exits with its code. A tool that
// exits 2 met a usage error: after its message this prints the command's full usage. The tool runs with
// EXPLAINER_CLI=<command> set, so a tool can leave the usage line to this file: it does so only when the variable names
// its own command (process.env.EXPLAINER_CLI === 'stills'), since every process a tool starts inherits the variable.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// command: [tool file, usage forms (every option; one string per form), what it does]
const COMMANDS = {
  doctor:   ['doctor.mjs', [''], 'check this machine can render: Node, packages, Chromium, ffmpeg, fonts, brand; renders one test still'],
  new:      ['new-topic.mjs', ['<slug> "How a <thing> <verb>s *word*"'],
    'scaffold topics/<slug>/ (world.ts, long.ts, short.ts, topic.json, script.md) that already renders, and print the next commands'],
  timeline: ['timeline.mjs', ['<slug> [--cut long|short|x|all] [--json]'],
    'each cut\'s length against its window, the chapters and every beat\'s timings, worked out from the words (no rendering)'],
  stills:   ['stills.mjs', ['<slug> --cut long|short|x --palette <name> [--times t1,t2 | --at t | --beats | --every s [--from t --to t]] [--grid] [--keep] [--out dir]'],
    'PNG stills of a cut straight from the page (default --beats, into out/stills/<slug>/): look at them while you build. --grid draws a 100 px grid with pixel coordinates, the text-safe area and the 9:16 platform UI zones on the stills. A run first deletes the older stills of the same cut and palette in the folder; --keep keeps them'],
  qa:       ['qa.mjs', ['--static <slug> [--cut long|short|x] [--palette <name>|<a,b,...>|all] [--every-frame] [--current]', '<run dir>'],
    'the QA gates. --static: no render, seconds: pacing, layout and paperwork on sampled frames of both cuts (and the X trim when the short has xDrop beats), in colour-light unless --palette. --palette all runs it in each of the eight palettes, one summary line per palette; a comma list runs those. --every-frame runs the frame checks on every frame, plus an approximate frozen-stretches check (about 15-40 s a cut). --current holds a published topic to today\'s rules. <run dir>: a made run, every frame and the MP4s'],
  preview:  ['build.mjs', ['<slug>'], 'build the topic into one HTML page to open in a browser: out/.build/<slug>/explainer.html?cut=short&palette=mono-dark&t=12'],
  palettes: ['pick-palettes.mjs', ['[<slug>] [--date YYYY-MM-DD] [--ledger file] [--json]', '--list', '--check [--ledger file]'],
    'pick the two palettes for a day (series rules; prints the make options), --list the eight with the colour ramp each role takes, or --check the ledger\'s history against the rules'],
  make:     ['make.mjs', ['<slug> [--palette-16x9 <name> --palette-9x16 <name>] [--only long|short] [--date YYYY-MM-DD] [--workers 4] [--keep] [--reuse] [--force] [--lang hi|bn|te [--dry]]'],
    'render, mix, encode and QA both cuts into out/<date>-<slug>/ (10-20 minutes). It runs the static QA first (sampled and every frame) and stops on a failure unless --force. Give both palettes or neither (neither: colour-light for 16:9, colour-dark for 9:16); with --only, give that cut\'s palette or none. --keep keeps the picture-only video; --reuse (with --keep) skips re-rendering an unchanged cut'],
  post:     ['post.mjs', ['<run dir> [--check]'], 'write post.md (copy for every channel) and chapters.txt from topic.json and check them; --check checks a hand-edited post.md as it is'],
  deliver:  ['deliver.mjs', ['<run dir> [--to dir] [--cut long|short]'],
    'copy the finished files of a QA-green run (MP4s, contact sheets, post copy, chapters) into one folder (default out/deliver/<date>-<slug>); --cut: one cut only'],
  sheet:    ['sheet.mjs', ['<run dir> --cut long|short|x'], 'a contact sheet (one still per beat, every chapter card) of a made cut'],
  ledger:   ['ledger.mjs', ['list', 'seen "<topic words>"', 'add --run <run dir>'], 'series mode: the published days, whether a topic was done (exits 1 if seen), and recording a delivered day'],
  sync:     ['sync.mjs', ['[--remote origin] [--dry] [--local-only]'], 'series mode: bring in published days (ledger entries, topics, voice clips) from every git branch; --dry prints what would change; --local-only writes the stamp without fetching'],
  selftest: ['selftest.mjs', ['[--quick] [--all] [--series] [--voice]'],
    'check the kit, the examples, the QA and the tools. --quick skips the layout QA in the seven other palettes; --all also checks published topics; --series first needs today\'s sync; --voice tests only the narration step against a mock'],
};
const WIDTH = 112;

/** split a usage form at its top-level spaces (a [bracketed group] or a "quoted" title stays in one piece) */
function pieces(form) {
  const out = []; let cur = '', depth = 0, q = false;
  for (const ch of form) {
    if (ch === '"') q = !q; else if (!q && ch === '[') depth++; else if (!q && ch === ']') depth--;
    if (ch === ' ' && !depth && !q) { if (cur) out.push(cur); cur = ''; } else cur += ch;
  }
  return cur ? [...out, cur] : out;
}
/** words wrapped to WIDTH: the first line after `first`, the others after `rest` */
function wrap(words, first, rest) {
  const lines = []; let cur = first, fresh = true;
  for (const w of words) {
    if (!fresh && cur.length + 1 + w.length > WIDTH) { lines.push(cur); cur = rest + w; } else cur += (fresh ? '' : ' ') + w;
    fresh = false;
  }
  return [...lines, cur].join('\n');
}
/** a command's usage forms as full commands, one per form, wrapped */
const usage = (k, pad = '') => COMMANDS[k][1].map(f => wrap([`explainer ${k}`, ...pieces(f)], pad, pad + '    ')).join('\n');
const what = (k, pad = '') => wrap(COMMANDS[k][2].split(' '), pad, pad);

function help() {
  const w = Math.max(...Object.keys(COMMANDS).map(k => k.length)), pad = ' '.repeat(w + 4);
  console.log('explainer <command> [arguments]          explainer help <command>: its notes and every option\n');
  for (const k of Object.keys(COMMANDS)) console.log(`  ${k.padEnd(w)}  ${what(k, pad).trimStart()}\n${usage(k, pad)}\n`);
  console.log('The workflow: explainer doctor -> explainer new -> (write world.ts, script.md, topic.json; explainer timeline for the');
  console.log('lengths) -> explainer stills / explainer qa --static until green -> explainer palettes -> explainer make ->');
  console.log('explainer deliver. See SKILL.md.');
}
/** one command's notes: the comment block at the top of its tool, with `node tools/<file>` written as `explainer <cmd>` */
function notes(k) {
  const lines = [];
  for (const l of fs.readFileSync(path.join(ROOT, 'tools', COMMANDS[k][0]), 'utf8').split('\n')) { if (!l.startsWith('//')) break; lines.push(l.replace(/^\/\/ ?/, '')); }
  let s = lines.join('\n');
  for (const [c, [f]] of Object.entries(COMMANDS)) s = s.split(`node tools/${f}`).join(`explainer ${c}`);
  // drop each `(or: explainer ...)` aside: the usage above already lists every form the command takes
  return s.replace(/[ \t]*\(or: explainer [^)\n]*\)/g, '');
}
function commandHelp(k) {
  console.log(`${usage(k)}\n\n${what(k)}\n\nNotes (tools/${COMMANDS[k][0]}):\n${notes(k).replace(/^/gm, '  ')}`);
}

const HELP = ['help', '--help', '-h'];
const [cmd, ...rest] = process.argv.slice(2);
if (!cmd || HELP.includes(cmd)) {
  // `explainer help stills`, `explainer --help stills` and `explainer -h stills` are the same; `help help` is the general help
  const k = HELP.includes(rest[0]) ? undefined : rest[0];
  if (k && !COMMANDS[k]) { console.error(`explainer: unknown command "${k}": one of ${Object.keys(COMMANDS).join(', ')}`); process.exit(2); }
  k ? commandHelp(k) : help();
  process.exit(0);
}
const spec = COMMANDS[cmd];
if (!spec) { console.error(`explainer: unknown command "${cmd}"\n`); help(); process.exit(2); }
if (rest.includes('--help') || rest.includes('-h')) { commandHelp(cmd); process.exit(0); }
const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', spec[0]), ...rest], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, EXPLAINER_CLI: cmd } });
if (r.status === 2) console.error(`usage: ${usage(cmd, '       ').trimStart()}\nexplainer help ${cmd}: its notes and every option`);
process.exit(r.status ?? 1);
