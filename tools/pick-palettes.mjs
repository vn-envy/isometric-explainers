// node tools/pick-palettes.mjs [<slug>] [--date YYYY-MM-DD] [--ledger file] [--json]
// node tools/pick-palettes.mjs --check [--ledger file]          verify the ledger's history keeps the rules
// node tools/pick-palettes.mjs --list                            the eight palettes and the colour ramp each role takes
//   (a scene names a role: structure, ground, water, air, power, signal; roles on one ramp look alike in that palette,
//   e.g. in colour-light and colour-dark structure, water and air are all blue: tell them apart by form or a label)
// Chooses today's two palettes (one for the 16:9 long cut, one for the 9:16 short cut) from palettes.json and the
// ledger of published days:
//   1. the two cuts use different palettes;
//   2. no palette that appeared yesterday (in either cut) appears today: never the same palette two days running;
//   3. a mono palette (mono-light / mono-dark) appears on at least two days of every seven: if the six days before
//      today have fewer than two mono days, today includes one;
//   4. otherwise the least recently used palettes win (ties broken by a hash of the date, so a rerun picks the same).
// A topic whose captions name colours (topic.json `palette.needsColour`, pass its slug) is made in COLOUR palettes
// only (colour-light, colour-dark: a grey aurora under a caption saying "green" misleads): rule 3 moves to the next
// days (the picker then owes a mono day), rule 2 still holds, and when yesterday used one of the two colour palettes
// both cuts take the other (rule 1 gives way: each channel still sees a change from the day before). If yesterday
// used both, it stops: make the topic another day (--date) or ask the publisher.
// Prints e.g. --palette-16x9 blue-dark --palette-9x16 mono-light (ready to paste into make.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { args, KIT, PALETTES, today, log, COLOUR_PALETTES, paletteNeeds, isMain } from './lib.mjs';

const NAMES = Object.keys(PALETTES.palettes);
const isMono = p => PALETTES.palettes[p]?.kind === 'mono';
const day = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5);
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const readLedger = (f = path.join(KIT, 'ledger.json')) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { version: 1, days: [] });
const used = e => [e.palettes?.['16x9'], e.palettes?.['9x16']].filter(Boolean);

export function pick(ledger, date = today(), o = {}) {
  const D = day(date), days = (ledger.days || []).filter(e => day(e.date) < D).sort((a, b) => day(a.date) - day(b.date));
  const yesterday = days.filter(e => day(e.date) === D - 1).flatMap(used);
  const monoDays = days.filter(e => day(e.date) >= D - 6 && used(e).some(isMono)).length;
  const needMono = monoDays < 2;
  const last = new Map(NAMES.map(n => [n, -1e9]));
  days.forEach(e => used(e).forEach(p => last.set(p, Math.max(last.get(p), day(e.date)))));
  const why = [];
  const ok = NAMES.filter(n => !yesterday.includes(n));
  if (yesterday.length) why.push(`not yesterday's ${yesterday.join(' / ')}`);
  const rank = list => list.slice().sort((a, b) => last.get(a) - last.get(b) || (hash(date + a) - hash(date + b)));
  if (o.needsColour) {
    // the subject's colours are the explanation: colour palettes only, never yesterday's
    const free = rank(ok.filter(n => COLOUR_PALETTES.includes(n)));
    if (!free.length) throw new Error(`this topic needs colour, but yesterday used both colour palettes (${COLOUR_PALETTES.join(', ')}): make it another day (--date) or ask the publisher`);
    why.push(`the topic needs colour (topic.json palette.needsColour)${needMono ? `: the mono day this week moves to the next days (${monoDays} so far)` : ''}`);
    if (free.length === 1) { why.push(`only ${free[0]} is free after yesterday: both cuts use it`); return { '16x9': free[0], '9x16': free[0], why, rule: 'needs-colour' }; }
    // both free: which one takes the long cut alternates with the date
    const [a, b] = free, long = hash(date) & 1 ? b : a;
    return { '16x9': long, '9x16': long === a ? b : a, why, rule: 'needs-colour' };
  }
  let first, second;
  if (needMono) {
    first = rank(ok.filter(isMono))[0];
    why.push(`mono needed: ${monoDays} mono day(s) in the last six`);
  }
  const rest = rank(ok.filter(n => n !== first));
  if (!first) first = rest.shift();
  // two different palettes, and not both mono (one mono cut a day is enough)
  second = rest.find(n => n !== first && !(isMono(n) && isMono(first))) || rest.find(n => n !== first);
  // the mono pick goes on the cut that used mono least recently (alternate which aspect carries it)
  const lastMonoLong = days.filter(e => isMono(e.palettes?.['16x9'])).length, lastMonoShort = days.filter(e => isMono(e.palettes?.['9x16'])).length;
  let long = first, short = second;
  if (isMono(first) && lastMonoLong > lastMonoShort) { long = second; short = first; }
  if (!isMono(first) && (hash(date) & 1)) { long = second; short = first; }
  why.push('least recently used first');
  return { '16x9': long, '9x16': short, why };
}
/** check a history against the rules: returns a list of violations */
export function checkHistory(ledger) {
  const days = (ledger.days || []).slice().sort((a, b) => day(a.date) - day(b.date)), bad = [];
  days.forEach((e, i) => {
    const u = used(e), colourDay = e.paletteRule === 'needs-colour';
    // a topic that needs colour may use one colour palette for both cuts (when yesterday took the other), never a
    // mono or accent palette
    if (u.length === 2 && u[0] === u[1] && !(colourDay && COLOUR_PALETTES.includes(u[0]))) bad.push(`${e.date}: both cuts use ${u[0]}`);
    if (colourDay && u.some(p => !COLOUR_PALETTES.includes(p))) bad.push(`${e.date}: a topic that needs colour uses ${u.filter(p => !COLOUR_PALETTES.includes(p)).join(' / ')}`);
    const y = days.find(x => day(x.date) === day(e.date) - 1);
    if (y) used(y).forEach(p => { if (u.includes(p)) bad.push(`${e.date}: ${p} again after ${y.date}`); });
    const span = days.filter(x => day(x.date) > day(e.date) - 7 && day(x.date) <= day(e.date));
    if (day(e.date) - day(days[0].date) >= 6 && span.filter(x => used(x).some(isMono)).length < 2) bad.push(`${e.date}: fewer than two mono days in the week ending here`);
    if (days.slice(0, i).some(x => x.slug === e.slug)) bad.push(`${e.date}: topic ${e.slug} repeats`);
  });
  return bad;
}

/** --list: each palette with the ramp each role takes (palettes.json), then which roles share a ramp */
export function listPalettes() {
  const roles = PALETTES.roles, P = PALETTES.palettes, rows = [['palette', 'kind', 'mode', ...roles, 'accent', 'label']];
  for (const n of NAMES) rows.push([n, P[n].kind, P[n].mode, ...roles.map(r => P[n].roles[r]), P[n].accent || '-', P[n].label]);
  const w = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length)));
  const L = [`The ${NAMES.length} palettes (palettes.json). A scene names a role; each palette maps the role to a colour ramp.`, ''];
  rows.forEach((r, j) => { L.push(r.map((c, i) => i === r.length - 1 ? c : c.padEnd(w[i])).join('  ')); if (!j) L.push(w.map(x => '-'.repeat(x)).join('  ')); });
  // which roles share a ramp, palettes with the same answer on one line
  const say = n => {
    const by = {}; roles.forEach(r => (by[P[n].roles[r]] ||= []).push(r));
    const shared = Object.entries(by).filter(([, rs]) => rs.length > 1);
    const s = shared.map(([ramp, rs]) => rs.length === roles.length ? `every role is ${ramp}${ramp === 'mono' ? ' (greys)' : ''}` : `${rs.slice(0, -1).join(', ')} and ${rs.at(-1)} share ${ramp}`).join('; ') || 'no two roles share a ramp';
    return s + (P[n].accent ? `; ${P[n].accent} takes the lit part, live phenomena, caption and plate rims, hot and go` : '');
  };
  const groups = new Map(); NAMES.forEach(n => { const s = say(n); groups.set(s, [...(groups.get(s) || []), n]); });
  L.push('', 'Roles on one ramp look alike in that palette: tell them apart by form (shape, dashes, rings), a label or the lit state.');
  for (const [s, ns] of groups) L.push(`  ${ns.join(', ')}: ${s}`);
  L.push('', 'Pick the two for a day: explainer palettes [<slug>]. See a cut in one: explainer stills <slug> --cut long --palette <name>');
  return L.join('\n');
}

if (isMain(import.meta.url)) {
  const a = args();
  if (a.list) { log(listPalettes()); process.exit(0); }
  const L = readLedger(a.ledger);
  if (a.check) { const bad = checkHistory(L); log(bad.length ? bad.join('\n') : `ledger ok: ${L.days.length} day(s)`); process.exit(bad.length ? 1 : 0); }
  const slug = a._[0] || a.topic, needs = slug ? paletteNeeds(slug) : { needsColour: false };
  const r = pick(L, a.date || today(), { needsColour: needs.needsColour });
  if (a.json) log(JSON.stringify(r, null, 1));
  else { log(`--palette-16x9 ${r['16x9']} --palette-9x16 ${r['9x16']}`); log('  ' + r.why.join('; ')); if (slug && !needs.needsColour) log(`  (${slug} does not need colour: every palette was allowed)`); }
}
