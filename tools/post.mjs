// node tools/post.mjs <run dir>            write chapters.txt and post.md from topic.json and the timelines, and check them
// node tools/post.mjs <run dir> --check    check post.md exactly as it is written (after a hand edit), change nothing
// The copy for every channel comes from the topic's topic.json "post" block: EDIT topic.json, then rerun this. If
// post.md was edited by hand since this tool wrote it, it is never overwritten: it is checked as written (the text
// that is actually sent), and the tool says so.
// Rules (exit 1 on any problem): the topic paperwork (rules.mjs: >= 3 real sources, the trend, a real hook and
// lines, 3-5 hashtags, no scaffold text); a YouTube title under 70 characters; chapters first at 0:00, >= 3, >= 10 s
// each; nothing anywhere in the copy that looks like a URL, a domain or a handle; the brand's sign-off (brand.json
// signOff) on every channel when one is set; the X post within 280 characters (accounts without Premium).
// Optional post fields: sourcesLine (the sources named by publisher, in place of every title), disclaimer (a
// not-affiliated line for a topic that names a brand: description, pinned comment, every vertical caption),
// disclaimerShort (the X post's), pinned (the suggested pinned comment), hashtagsX (X's 1-2), youtubeTitleAlt,
// shortsTitle (the YouTube Shorts title, at most 100 characters; default: the topic), notes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { args, readJSON, sceneDir, log, X_LIMIT, CUTS, URL_RE, fileBase, brand, isMain } from './lib.mjs';
import { topicProblems } from './rules.mjs';
import { loadTranslation, approvalState, LANGS } from './voice-lib.mjs';

export { URL_RE };
/** the sign-off at the end of every channel's copy (brand.json signOff; empty for none) */
export const SIGN = brand().signOff || '';
/** every narrated video says so, on every channel (Sarvam's terms; India's synthetic-media rules are with counsel) */
export const DISCLOSE = 'Narration: AI voice (Sarvam Bulbul)';
/** a narrated cut's posting note in place of the English one's "No AI label needed" */
export const AI_LABEL_NOTE = `AI voice: the narration is a synthetic voice (Sarvam Bulbul), and every channel's copy says so ("${DISCLOSE}"). The English cut's "no AI label needed" does not hold for it. Before the first narrated post, the publisher decides the platform labels (YouTube's altered or synthetic content setting, TikTok's AI-generated content label) and whether India's IT Rules 3(3) want an on-screen label (counsel's answer, the voice design's owner action 8); until then, turn the platform labels on.`;
export const X_CHARS = 280;
const ts = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
/** YouTube chapters: whole seconds, each ROUNDED UP to the next second after the chapter starts, so a click lands on its
 *  chapter card (a chapter starting at 131.95 s is 2:12, not 2:11, which would land in the last second of the last beat) */
export function chaptersTxt(info) { return info.chapters.map((c, i) => `${ts(i === 0 ? 0 : Math.ceil(c.at - 1e-3))} ${c.title}`).join('\n') + '\n'; }
const sha = s => crypto.createHash('sha1').update(s).digest('hex');
/** the publishers of the sources (the part of each title before its first comma or colon), for the short X line */
const publishers = sources => [...new Set(sources.map(s => String(s.title).split(/[,:(]/)[0].trim()))];
/** the X post: hook, a line, hashtags, a short sources line and the sign, within 280 characters (X counts characters) */
export function xPost(P, sources, extra = []) {
  const tags = (P.hashtagsX || P.hashtags || []).join(' '), pubs = publishers(sources), note = P.disclaimerShort || P.disclaimer || '';
  const build = (lines, n) => [P.hook || '', ...lines, '', tags, `Sources: ${pubs.slice(0, n).join(', ')}${pubs.length > n ? ' and others' : ''}.`, ...(note ? String(note).split('\n') : []), ...extra, SIGN].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
  for (const [lines, n] of [[(P.lines || []).slice(0, 1), 4], [(P.lines || []).slice(0, 1), 2], [[], 3], [[], 1]]) { const s = build(lines, n); if ([...s].length <= X_CHARS) return s; }
  return build([], 1);
}

/** check a post.md as written: URL / handle anywhere, the sign on every channel, the X section length, the title */
export function checkPostMd(md, o = {}) {
  const problems = [], body = md.replace(/^Files:.*$/m, '');
  body.split('\n').forEach((l, i) => { if (URL_RE.test(l)) problems.push(`post.md line ${i + 1} looks like a URL, a domain or a handle: "${l.trim().slice(0, 80)}"`); });
  const sections = md.split(/^##+ /m).slice(1);
  sections.filter(s => /^(YouTube|YouTube Shorts|Instagram Reels|TikTok|X|LinkedIn)\b/.test(s)).forEach(s => { if (SIGN && !s.includes(SIGN)) problems.push(`post.md "${s.split('\n')[0]}" has no "${SIGN}"`); });
  if (o.voiced) sections.filter(s => /^(YouTube|YouTube Shorts|Instagram Reels|TikTok|X|LinkedIn)\b/.test(s)).forEach(s => { if (!s.includes(DISCLOSE)) problems.push(`post.md "${s.split('\n')[0]}" does not disclose the AI narration ("${DISCLOSE}")`); });
  const x = /^### X\n([\s\S]*?)(?=^###? |\n?$(?![\s\S]))/m.exec(md);
  if (x) { const text = x[1].replace(/^\(.*\)$/m, '').trim(); if ([...text].length > X_CHARS) problems.push(`the X post is ${[...text].length} characters (X allows ${X_CHARS} without Premium)`); }
  const t = /^## YouTube \(16:9[^\n]*\n\n\*\*Title:\*\* (.*)/m.exec(md);
  if (t && [...t[1]].length >= 70) problems.push(`YouTube title is ${[...t[1]].length} characters (keep it under 70)`);
  const st = /^### YouTube Shorts\n\n\*\*Title:\*\* (.*)/m.exec(md);
  if (!st) problems.push('post.md: the YouTube Shorts section has no **Title:** line');
  else if ([...st[1]].length > 100) problems.push(`the YouTube Shorts title is ${[...st[1]].length} characters (at most 100)`);
  return problems;
}

export function writePost(run, o = {}) {
  const meta = readJSON(path.join(run, 'run.json')), dir = sceneDir(meta.slug), topic = readJSON(path.join(dir, 'topic.json'));
  let P = topic.post || {};
  const long = fs.existsSync(path.join(run, 'long', 'timeline.json')) ? readJSON(path.join(run, 'long', 'timeline.json')) : null;
  const short = fs.existsSync(path.join(run, 'short', 'timeline.json')) ? readJSON(path.join(run, 'short', 'timeline.json')) : null;
  const problems = topicProblems(dir);
  const file = path.join(run, 'post.md'), stampF = path.join(run, '.post.sha1');
  const handEdited = fs.existsSync(file) && fs.existsSync(stampF) && sha(fs.readFileSync(file, 'utf8')) !== fs.readFileSync(stampF, 'utf8').trim();
  const voiced = !!meta.lang;
  if (o.check || handEdited) {
    if (!fs.existsSync(file)) return { problems: ['no post.md yet: run post.mjs without --check'], file, checkedAsWritten: true };
    const md = fs.readFileSync(file, 'utf8');
    return { problems: [...problems, ...checkPostMd(md, { voiced })], file, checkedAsWritten: true, handEdited };
  }
  // a narrated language: the copy in that language where the topic's translation has it (it is part of what the
  // reviewer approves), the disclosure on every channel, and a dry run says it is not for publishing
  let PL = P, langNote = '';
  if (voiced) {
    const T = loadTranslation(meta.slug, meta.lang), tp = T.post || {};
    // the legal lines in the language AND in English (the English is the line a brand's lawyers read); a topic whose
    // English copy has a disclaimer and whose translation lacks one is a problem, never a silent drop
    const both = (k) => (tp[k]?.text && P[k] ? `${tp[k].text}\n${P[k]}` : P[k]);
    PL = { ...P, hook: tp.hook?.text || P.hook, lines: tp.lines ? tp.lines.map(l => l.text) : P.lines, youtubeTitle: tp.youtubeTitle?.text || P.youtubeTitle, youtubeTitleAlt: tp.youtubeTitle?.text ? null : P.youtubeTitleAlt,
      shortsTitle: tp.shortsTitle?.text || (T.title?.text ? T.title.text.replace(/\*/g, '') : P.shortsTitle),
      disclaimer: both('disclaimer'), disclaimerShort: both('disclaimerShort'), pinned: both('pinned'),
      // the English cut's "no AI label needed" holds for animation and synthesized music, never for a synthetic voice.
      // A translation note with `replaces` (a piece of one English note) stands in for that note: an English note about
      // what only the English cut shows is reworded for this one
      notes: [...(P.notes || []).filter(n => !/no ai label/i.test(n)).map(n => { const r = (tp.notes || []).find(x => x && x.replaces && n.includes(x.replaces)); return r ? r.en : n; }), AI_LABEL_NOTE, ...(tp.notes || []).filter(n => !(n && n.replaces)).map(n => (typeof n === 'string' ? n : n.en))] };
    (tp.notes || []).filter(x => x && x.replaces && !(P.notes || []).some(n => n.includes(x.replaces))).forEach(x => problems.push(`${meta.lang}: a poster note in the translation replaces "${x.replaces}", which no English note (topic.json post.notes) has any more: reword it again`));
    for (const k of ['hook', 'disclaimer', 'disclaimerShort', 'pinned']) {
      if (P[k] && !tp[k]?.text) problems.push(`${meta.lang}: the translation's post has no ${k} (topic.json post.${k} is set): add it to voice/${meta.lang}/translation.json post.${k}`);
      else if (P[k] && tp[k].en !== P[k]) problems.push(`${meta.lang}: post.${k} was translated from an older English text (topic.json changed): translate it again`);
    }
    (tp.lines || []).forEach((l, i) => { if ((P.lines || [])[i] !== undefined && l.en !== P.lines[i]) problems.push(`${meta.lang}: post line ${i + 1} was translated from an older English text (topic.json changed): translate it again`); });
    if ((P.lines || []).length && (tp.lines || []).length !== (P.lines || []).length) problems.push(`${meta.lang}: the translation's post has ${(tp.lines || []).length} line(s), topic.json post has ${(P.lines || []).length}`);
    const st = approvalState(meta.slug, meta.lang);
    langNote = meta.dry ? `**DRY RUN: the narration is MOCK audio from the local mock Sarvam server, for timing and layout only. Never publish these files.**` : st.ok ? `${LANGS[meta.lang].name} narration approved by ${st.A.by} on ${st.A.on}.` : `**NOT APPROVED: the ${LANGS[meta.lang].name} text is not signed off (${st.why}). Do not publish.**`;
    if (!meta.dry && !st.ok) problems.push(`${meta.lang}: not approved (${st.why})`);
  }
  const P0 = P; P = PL;
  const title = P.youtubeTitle || topic.topic, tags = P.hashtags || [];
  // the sources line: the topic's own (post.sourcesLine, publishers by name) or every source title
  const srcLine = P.sourcesLine ? `Sources: ${String(P.sourcesLine).replace(/^Sources:\s*/i, '').replace(/\.?$/, '.')}` : 'Sources: ' + topic.sources.map(s => s.title).join('; ') + '.';
  // a topic that names a brand carries a not-affiliated line (post.disclaimer): in the description, the pinned comment
  // and every vertical caption (the X post takes post.disclaimerShort when it is given)
  const dis = P.disclaimer || '';
  const chapters = long ? chaptersTxt(long) : '';
  if (long) {
    fs.writeFileSync(path.join(run, 'chapters.txt'), chapters);
    const ch = long.chapters, short10 = ch.filter((c, i) => (ch[i + 1] ? ch[i + 1].at : long.duration) - (i === 0 ? 0 : c.at) < 10);
    if (ch.length < 3 || short10.length) problems.push(`YouTube chapters: ${ch.length} (needs >= 3), under 10 s: ${short10.map(c => c.title).join(', ') || 'none'}`);
  }
  const overX = short && short.duration > X_LIMIT;
  // a YouTube Short needs its own title (at most 100 characters): post.shortsTitle, or the topic's name (a narrated
  // cut: the translation's post.shortsTitle, or its on-screen title)
  const shortsTitle = String(P.shortsTitle || topic.topic);
  if ([...shortsTitle].length > 100) problems.push(`the YouTube Shorts title is ${[...shortsTitle].length} characters (at most 100)`);
  const disclose = voiced ? ['', DISCLOSE] : [];
  const disLines = dis ? [...String(dis).split('\n'), ''] : [];
  const vertical = (channel, extra = '', head = []) => [`### ${channel}`, '', ...head, P.hook || '', ...(P.lines || []).slice(0, 3), '', tags.join(' '), '', srcLine, ...disclose, '', ...disLines, SIGN, extra ? '\n' + extra : ''].join('\n');
  const xName = short ? `${fileBase({ ...short, slug: meta.slug }, 'x')}.mp4` : `${meta.slug}-${CUTS.x.file}.mp4`;
  // which file goes on X is a note for the poster, never part of the post: it goes in the never-paste notes below
  const xNote = overX ? `X: the vertical cut is ${ts(short.duration)}, over X's 2:20 for accounts without Premium: post ${xName} there.` : `X: the vertical cut (${short ? ts(short.duration) : '-'}) fits X's 2:20 limit; post it as it is.`;
  const notes = [xNote, ...(P.notes || [])];
  const pinned = dis || P.pinned ? ['**Pinned comment (suggested):**', '', ...String(P.pinned || dis).split('\n'), ''] : [];
  const youtube = long || !voiced;
  const md = [`# ${topic.topic} · ${meta.date}${voiced ? ` · ${LANGS[meta.lang].name} narration` : ''}`, '', ...(langNote ? [langNote, ''] : []),
    `Files: ${Object.values(meta.files || {}).map(f => path.basename(f)).join(', ')}`, '',
    ...(youtube ? [`## YouTube (16:9 long cut, ${long ? ts(long.duration) : '-'})`, '', `**Title:** ${title}`, '', ...(P.youtubeTitleAlt ? [`(alternative title: ${P.youtubeTitleAlt})`, ''] : []), '**Description:**', '', P.hook || '', '', ...(P.lines || []), '',
      'Chapters:', chapters.trim(), '', srcLine, ...disclose, '', ...disLines, SIGN, '', `**Tags:** ${(P.tags || []).join(', ')}`, '', ...pinned] : []),
    `## Vertical (9:16 short cut, ${short ? ts(short.duration) : '-'})`, '', ...(youtube ? [] : pinned.length ? [pinned[0].replace(':**', ', YouTube Shorts:**'), ...pinned.slice(1)] : []),
    vertical('YouTube Shorts', '', [`**Title:** ${shortsTitle}`, '', '**Description:**', '']), vertical('Instagram Reels'), vertical('TikTok'),
    `### X\n\n${xPost(P, topic.sources, voiced ? [DISCLOSE] : [])}\n`,
    vertical('LinkedIn'), '',
    '## Notes for the poster: NEVER PASTE anything below this line', '', ...notes.map(n => `- ${n}`), ''].join('\n');
  P = P0;
  problems.push(...checkPostMd(md, { voiced }));
  fs.writeFileSync(file, md); fs.writeFileSync(stampF, sha(md) + '\n');
  return { problems, chapters, file };
}

if (isMain(import.meta.url)) {
  const a = args(); if (!a._[0]) { console.error('usage: node tools/post.mjs <run dir> [--check]'); process.exit(2); }
  const r = writePost(path.resolve(a._[0]), { check: !!a.check });
  log(r.file + (r.checkedAsWritten ? (r.handEdited ? ' (edited by hand: checked as written, not regenerated; delete it to regenerate from topic.json)' : ' (checked as written)') : ''));
  r.problems.forEach(p => log('  ! ' + p)); log(r.problems.length ? `${r.problems.length} problem(s): not ready to post` : 'post copy ok');
  process.exit(r.problems.length ? 1 : 0);
}
