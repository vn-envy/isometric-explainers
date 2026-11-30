// node tools/sync.mjs [--remote origin] [--dry] [--local-only]
// Step 0 of every day. Each day starts from a FRESH CLONE, and each day pushes its ledger entry and its topic folder
// to a branch of its own. This brings the memory of every earlier day into this clone:
//   1. fetches every branch of the remote (refs only change; shallow clones fetch depth 1);
//   2. reads ledger.json on each branch and takes the union of the published days (one per
//      date + slug; a slug already here on another date is a re-dated or superseded copy: reported, not added), so the
//      palette picker and the topic check see every earlier day;
//   3. checks out each published day's topic folder (topics/<slug>) that is missing here from a branch that has it,
//      so `ledger.mjs seen` and the selftest can read them;
//   4. brings in every topic's voice/ folder (the narrated languages run a day behind the English pair, so a topic's
//      clips can live on a later day's branch): clip files (<sha256>.opus, content-addressed) missing here are checked
//      out, each manifest.json takes the union of its clips, and translation / review / approval files missing here
//      come from the branch that has them (a local one is never overwritten). A re-render then finds every stored clip
//      and makes 0 Sarvam calls;
//   5. writes ledger.json (if it grew) and out/.sync.json, the stamp selftest looks for: today's date, the branches
//      read, the days found. Without today's stamp the selftest fails, so a day never runs on a stale ledger.
// --local-only writes a stamp without fetching (no network): selftest then passes with a warning, and the delivery
// message must say that the ledger may be missing earlier days. --dry prints what would change.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { args, KIT, REPO, OUT, readJSON, writeJSON, today, log, isMain } from './lib.mjs';
import { checkHistory } from './pick-palettes.mjs';

const REL = path.relative(REPO, KIT).split(path.sep).join('/');            // the skill folder, relative to the git root
const git = (argv, o = {}) => {
  const r = spawnSync('git', ['-C', REPO, ...argv], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0 && !o.allowFail) throw new Error(`git ${argv.join(' ')}: ${(r.stderr || '').trim()}`);
  return r.status === 0 ? r.stdout : null;
};
export const STAMP = path.join(OUT, '.sync.json');
export function readStamp() { try { return readJSON(STAMP); } catch { return null; } }

export function sync(o = {}) {
  const remote = o.remote || 'origin', FILE = path.join(KIT, 'ledger.json'), local = readJSON(FILE);
  const stamp = { date: today(), at: new Date().toISOString(), remote, ok: false, localOnly: !!o.localOnly, branches: 0, withLedger: [], days: local.days.length, added: [], topicsRestored: [], voiceRestored: 0, voiceManifests: 0, warnings: [] };
  if (!o.localOnly) {
    const shallow = (git(['rev-parse', '--is-shallow-repository'], { allowFail: true }) || '').trim() === 'true';
    const f = spawnSync('git', ['-C', REPO, 'fetch', '--quiet', '--prune', ...(shallow ? ['--depth=1'] : []), remote, `+refs/heads/*:refs/remotes/${remote}/*`], { encoding: 'utf8' });
    if (f.status !== 0) throw new Error(`could not fetch ${remote}: ${(f.stderr || '').trim().slice(0, 400)} (no network? rerun with --local-only and say so in the delivery message)`);
    const refs = (git(['for-each-ref', '--format=%(refname)', `refs/remotes/${remote}/`]) || '').split('\n').filter(r => r && !r.endsWith('/HEAD'));
    stamp.branches = refs.length;
    const byKey = new Map(local.days.map(d => [`${d.date}|${d.slug}`, d])), where = new Map();
    for (const ref of refs) {
      const txt = git(['show', `${ref}:${REL}/ledger.json`], { allowFail: true });
      if (!txt) continue;
      let L; try { L = JSON.parse(txt); } catch { stamp.warnings.push(`${ref}: ledger.json does not parse`); continue; }
      stamp.withLedger.push(ref.replace(`refs/remotes/${remote}/`, ''));
      for (const d of L.days || []) {
        const k = `${d.date}|${d.slug}`;
        if (!where.has(d.slug)) where.set(d.slug, []);
        where.get(d.slug).push(ref);
        if (byKey.has(k)) continue;
        // a topic is one day: a slug the ledger already has on another date is an entry that was re-dated or superseded
        // (an old branch's copy); the one already here wins, and the other is reported, never added beside it
        const same = [...byKey.values()].find(x => x.slug === d.slug);
        if (same) { stamp.warnings.push(`${ref.replace(`refs/remotes/${remote}/`, '')}: ${d.slug} on ${d.date} not added (the ledger has it on ${same.date})`); continue; }
        byKey.set(k, d); stamp.added.push(`${d.date} ${d.slug}`);
      }
    }
    const days = [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || a.slug.localeCompare(b.slug));
    const dup = days.filter((d, i) => days.findIndex(x => x.date === d.date) !== i);
    dup.forEach(d => stamp.warnings.push(`two published days on ${d.date} (${days.filter(x => x.date === d.date).map(x => x.slug).join(', ')})`));
    // the topic folders of published days, so a topic is never repeated and its sources stay readable
    for (const d of days) {
      const dir = path.join(KIT, 'topics', d.slug);
      if (fs.existsSync(path.join(dir, 'world.ts'))) continue;
      const ref = (where.get(d.slug) || []).find(r => git(['cat-file', '-e', `${r}:${REL}/topics/${d.slug}/world.ts`], { allowFail: true }) !== null);
      if (!ref) { stamp.warnings.push(`${d.date} ${d.slug}: no branch has topics/${d.slug}`); continue; }
      if (!o.dry) git(['checkout', ref, '--', `${REL}/topics/${d.slug}`]);
      stamp.topicsRestored.push(`${d.slug} (from ${ref.replace(`refs/remotes/${remote}/`, '')})`);
    }
    // the voice folders of every topic, from every branch
    const VOICE = new RegExp(`^${REL}/topics/[^/]+/voice/[^/]+/[^/]+$`);
    for (const ref of refs) {
      const ls = (git(['ls-tree', '-r', '--name-only', ref, '--', `${REL}/topics`], { allowFail: true }) || '').split('\n').filter(f => VOICE.test(f));
      const topicHere = f => fs.existsSync(path.join(REPO, f.split('/voice/')[0], 'world.ts'));
      const missing = ls.filter(f => topicHere(f) && !fs.existsSync(path.join(REPO, f)));
      for (let i = 0; i < missing.length && !o.dry; i += 100) git(['checkout', ref, '--', ...missing.slice(i, i + 100)]);
      stamp.voiceRestored += missing.length;
      for (const f of ls.filter(x => x.endsWith('/manifest.json') && topicHere(x) && !missing.includes(x))) {
        const theirs = git(['show', `${ref}:${f}`], { allowFail: true }); if (!theirs) continue;
        let T, L; try { T = JSON.parse(theirs); L = readJSON(path.join(REPO, f)); } catch { stamp.warnings.push(`${ref}: ${f} does not parse`); continue; }
        const add = Object.keys(T.clips || {}).filter(h => !(h in (L.clips || {})));
        if (add.length) { L.clips = L.clips || {}; add.forEach(h => { L.clips[h] = T.clips[h]; }); if (!o.dry) writeJSON(path.join(REPO, f), L); stamp.voiceManifests++; }
      }
    }
    stamp.days = days.length;
    if (stamp.added.length && !o.dry) fs.writeFileSync(FILE, JSON.stringify({ ...local, days }, null, 1) + '\n');
    const bad = checkHistory({ days });
    if (bad.length) stamp.warnings.push('the synced ledger breaks a rule: ' + bad.slice(0, 3).join('; '));
  }
  stamp.ok = true;
  const L2 = o.dry ? local : readJSON(FILE), last = L2.days.length ? L2.days[L2.days.length - 1].date : null;
  stamp.lastDay = last;
  if (!o.dry) writeJSON(STAMP, stamp);
  return stamp;
}

if (isMain(import.meta.url)) {
  const a = args();
  try {
    const s = sync({ remote: a.remote, dry: !!a.dry, localOnly: !!a['local-only'] });
    log(`sync: ${s.localOnly ? 'LOCAL ONLY (no fetch): earlier days may be missing, say so in the delivery message' : `${s.branches} branches read, ${s.withLedger.length} with a ledger`}`);
    log(`  ledger: ${s.days} published day(s)${s.lastDay ? `, the last on ${s.lastDay}` : ''}${s.added.length ? `; added ${s.added.join(', ')}` : ''}`);
    if (s.topicsRestored.length) log(`  topics restored: ${s.topicsRestored.join(', ')}`);
    if (s.voiceRestored || s.voiceManifests) log(`  voice: ${s.voiceRestored} file(s) restored, ${s.voiceManifests} manifest(s) merged`);
    s.warnings.forEach(w => log('  ! ' + w));
  } catch (e) { console.error('sync FAILED: ' + e.message); process.exit(1); }
}
