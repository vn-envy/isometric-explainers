// The topic's paperwork rules, in one place (post.mjs, make.mjs, ledger.mjs, selftest and qa.mjs --static all call
// topicProblems; qa.mjs prints them as two check lines, `paperwork` and `paperwork-placeholders`, the QA v3 rules):
//   - topic.json `sources`: at least 3 (the long cut's depth), each with a real title (publisher and work, 12+
//     characters) and a real http(s) URL; no scaffold placeholder survives; no title looks like a web address
//     (titles are printed in the post copy, which never carries a URL);
//   - a series topic's `trend` (kind "daily"): what is trending, where (at least one place) and when it was seen;
//   - the `post` block: a YouTube title under 70 characters, a hook and 1-3 lines that are not the scaffold's,
//     3-5 hashtags, and nothing that looks like a URL or a handle anywhere in it;
//   - a topic window override (topic.json `windows`, lib.mjs windowOverride) names the cut, its range within what
//     the platforms take, who decided it, when and why;
//   - a palette need (topic.json `palette`, lib.mjs paletteNeeds): {needsColour, why} when the captions name colours;
//   - post.shortsTitle (optional, the YouTube Shorts title): at most 100 characters;
//   - a daily topic's world.ts sets no episode `number` (the examples' 01 and 02 are never published);
//   - script.md exists; a series topic's keeps none of the scaffold's placeholders (the "(what is trending" line,
//     "..." table cells, the "[S1] ..." source line);
//   - world.ts, long.ts and short.ts import only the kit and their own folder, and no audio files (the sound is
//     synthesized by the kit, so every video's audio is licence-free).
// Since QA v3 (placeholderProblems; tools/qa.mjs QA_SINCE 'paperwork-placeholders'), no placeholder or pointer is left:
//   - in a source: no title or URL says PLACEHOLDER (any case); no URL on a reserved example or test domain
//     (example.com, .org, .net and their subdomains; .example, .test, .invalid, .localhost), on localhost or on a bare
//     IP address;
//   - in the post copy and in world.ts's on-screen text (text: / short:): no text that starts with TODO, TBD, TBC,
//     FIXME or PLACEHOLDER (any case), says PLACEHOLDER, TODO or FIXME in capitals, or says lorem ipsum (placeholderIn;
//     "a todo list" in a real sentence passes);
//   - in world.ts: none of the scaffold's three captions, its "THE PART" label, its "16 m" size label or its "1 → 2"
//     hand-off (tools/new-topic.mjs; the selftest scaffolds a topic, so these lists cannot drift from it);
//   - in script.md: none of the scaffold's placeholders (any topic; and the short cut's "The beats it keeps, in order,
//     ..." line), and every caption cell of its tables (every column headed "Caption...") holds the caption itself
//     (captionCellProblems): not empty, not "...", not a placeholder, not a cell that only points elsewhere.
import fs from 'node:fs';
import path from 'node:path';
import { readJSON, URL_RE, windowOverride, paletteNeeds, KIT, KIT_IMPORT } from './lib.mjs';

export const SCAFFOLD = ['Primary or authoritative source', 'Source 2', 'Source 3 (the long cut needs three)', 'One line that makes a scroller stop.', 'One short line.', 'Another short line.', 'https://...'];
const isScaffold = s => SCAFFOLD.some(p => String(s || '').trim() === p || String(s || '').startsWith(p));
const REAL_URL = /^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i;
/** text nobody wrote yet, or '': it is TODO, TBD, TBC, FIXME or PLACEHOLDER (any case) alone or before a colon, a
 *  bracket or a dash ("tbd: the label", "TODO - write it"), says PLACEHOLDER, TODO or FIXME in capitals anywhere, or
 *  says lorem ipsum. The word in a real sentence ("A todo list for the robot", "Todo-list apps", "The placeholder bit
 *  holds the slot") is not one; returns the placeholder found */
export function placeholderIn(s) {
  s = String(s ?? '');
  const m = /^\W*(todo|tbd|tbc|fixme|placeholder)(?=\W*$|\s*[:(]|\s+[-–—]\s)/i.exec(s) || /\b(PLACEHOLDER|TODO|FIXME)\b/.exec(s) || /lorem ipsum/i.exec(s);
  return m ? m[1] || m[0] : '';
}
/** the captions `explainer new` writes into world.ts (tools/new-topic.mjs; their first words) */
export const SCAFFOLD_CAPTIONS = ['Say what the machine does, in one plain sentence', 'One beat, one idea: what this part does and why', 'A recap line: one short sentence per chapter.'];
/** the scaffold's other on-screen text in world.ts (tools/new-topic.mjs), matched with its item id or its place, so a
 *  topic's own "16 m" label passes: [pattern, what] */
export const SCAFFOLD_LABELS = [[/\btext\s*:\s*['"`]THE PART['"`]/, 'the label "THE PART"'], [/\bid\s*:\s*['"`]size['"`]\s*,\s*text\s*:\s*['"`]16 m['"`]/, 'the size label "16 m"'], [/\bhand\s*:\s*\{\s*text\s*:\s*['"`]1 → 2['"`]/, 'the hand-off "1 → 2"']];
/** the scaffold's placeholders left in script.md (tools/new-topic.mjs): v1, the ones a series topic was always held
 *  to (the why-now line, "..." table cells with their lines, the "[S1] ..." source line); v3, the short cut's line */
function scriptScaffold(s) {
  const dots = s.split(/\r?\n/).flatMap((l, i) => (l.includes('|') && /(^|\|)\s*\.\.\.\s*(\||$)/.test(l) ? [i + 1] : []));
  return {
    v1: [/\(what is trending/.test(s) && 'the "Why now: (what is trending ..." line', dots.length && `"..." table cells (line${dots.length > 1 ? 's' : ''} ${dots.join(', ')})`, /\*\*\[S1\]\*\* \.\.\./.test(s) && 'the "[S1] ..." source line'].filter(Boolean),
    v3: [/The beats it keeps, in order, with their `short` captions\./.test(s) && 'the Short cut section\'s "The beats it keeps, in order, ..." line'].filter(Boolean),
  };
}
const scaffoldMsg = (left, daily) => `script.md still has the scaffold's placeholders (${left.join(', ')}): fill them in${!daily && left.some(w => /what is trending/.test(w)) ? ' (a topic that is not a series day may delete the why-now line instead)' : ''}`;
/** why a source URL is no real source, or '': a reserved example or test domain (example.com, .org, .net and their
 *  subdomains; .example, .test, .invalid, .localhost), localhost, or a bare IP address */
export function badSourceHost(url) {
  let h; try { h = new URL(String(url)).hostname.toLowerCase().replace(/\.$/, ''); } catch { return ''; }
  if (/(^|\.)example\.(com|org|net)$/.test(h) || /(^|\.)(example|test|invalid|localhost)$/.test(h)) return `${h} is a reserved example or test address`;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.startsWith('[')) return `${h} is an IP address`;
  return '';
}
/** the caption cells of script.md's tables: each must hold the caption as it reads on screen, so it can be checked
 *  against its sources. A table is a header row with a pipe, then its |---| rule (leading and trailing pipes optional);
 *  its caption cells are those of every column headed "Caption...", "Long caption" or "Short caption". Flagged: a cell
 *  that is empty, "..." (o.dots false: left to the scaffold rule, which names their lines), or a placeholder
 *  (placeholderIn); or one that only points elsewhere: a whole cell such as "see above", "as below", "same as the long
 *  cut", "see `site`", "ditto", "idem", "unchanged", "n/a", "to come"; any cell naming a topic file ("(see world.ts)");
 *  a cell wrapped whole in brackets that starts like a pointer or holds no sentence ("(see beat 3)", "(tbc)"). A
 *  caption that only starts with such a word ("See the lid trap the smog.", "Same as before: the wheel turns.") is a
 *  caption. A row of the `hold` beat, or a cell that says it has no caption, is exempt */
export function captionCellProblems(md, o = {}) {
  const P = [], lines = String(md).split(/\r?\n/), cells = l => l.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map(c => c.trim());
  const RULE = l => l.includes('|') && l.includes('-') && /^[\s|:-]+$/.test(l), HEAD = /^((long|short|x)( cut)?\s+)?captions?\b/i;
  const REF = /^(?:(?:see|cf\.?|as|as in|as on|as for|same as|idem|ditto|unchanged)(?:\s+(?:above|below|before|earlier|(?:in\s+)?(?:the\s+)?(?:long|short|x)(?:\s+cut)?))?|n\/?a|tbc|to come)$/i;
  const PREFIX = /^(see|cf\.?|as (above|below|before|in|for|on)|same as|ditto|idem)\b/i, FILE = /\b(world|long|short)\.ts\b|\btopic\.json\b|\bscript\.md\b/i;
  let cols = null;   // null: not in a table; else the caption columns of the table this line is in ([]: none)
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('|')) { cols = null; continue; }
    if (cols === null) {
      if (!RULE(lines[i + 1] || '')) continue;   // a pipe in prose, not a table's header row
      cols = cells(lines[i]).flatMap((x, k) => (HEAD.test(x) ? [k] : [])); i++;
      continue;
    }
    const c = cells(lines[i]), beat = (c.find(x => /^`[^`]+`/.test(x)) || '').replace(/^`([^`]+)`.*$/, '$1');
    if (beat === 'hold') continue;
    for (const k of cols) {
      const cell = c[k] ?? '';
      if (/\bno caption\b|\bcaptionless\b/i.test(cell) || (o.dots === false && cell === '...')) continue;
      // the caption's words: code spans and [S1] references out, wrapping brackets, emphasis and end punctuation off
      const bare = cell.replace(/`[^`]*`/g, '').replace(/\[[^\]]*\]/g, '').replace(/^[\s(*_]+|[\s)*_.,:;!?]+$/g, '');
      const wrapped = /^\(.*\)$|^\[.*\]$/.test(cell), sentence = /[.!?…]\W*$/.test(cell);
      const why = !/[\p{L}\p{N}]/u.test(bare) || placeholderIn(bare) ? 'is empty or a placeholder'
        : FILE.test(cell) || REF.test(bare) || (wrapped && (PREFIX.test(bare) || !sentence)) ? 'points elsewhere instead of holding the caption' : '';
      if (why) P.push(`script.md line ${i + 1}${beat ? ` (\`${beat}\`)` : ''}: the caption cell ${why} ("${cell}"): write the caption as it reads on screen, so it can be checked against its sources`);
    }
  }
  return P;
}

/** every problem with a topic folder's topic.json, script.md and imports; [] when it is ready to publish.
 *  o.placeholders false: without the QA v3 rules (placeholderProblems), which qa.mjs reports on a line of their own */
export function topicProblems(dir, o = {}) {
  const P = [], tj = path.join(dir, 'topic.json');
  if (!fs.existsSync(tj)) return ['no topic.json'];
  let T; try { T = readJSON(tj); } catch (e) { return ['topic.json does not parse: ' + e.message]; }
  // a series topic (kind "daily") must say what was trending; any other topic may (kind "topic", the default)
  const daily = T.kind === 'daily';
  const src = Array.isArray(T.sources) ? T.sources : [];
  if (src.length < 3) P.push(`topic.json has ${src.length} source(s): the long cut needs at least 3 (publisher and title, plus its URL)`);
  src.forEach((s, i) => {
    if (!s || isScaffold(s.title) || [...String(s.title || '')].length < 12) P.push(`source ${i + 1}: give its publisher and title ("${s?.title ?? ''}")`);
    if (!s || isScaffold(s.url) || !REAL_URL.test(String(s.url || ''))) P.push(`source ${i + 1}: its url is not a real http(s) address ("${s?.url ?? ''}")`);
    if (s && URL_RE.test(String(s.title || ''))) P.push(`source ${i + 1}: the title looks like a web address; name the publisher instead ("${s.title}")`);
  });
  if (daily) {
    const tr = T.trend || {};
    if (!tr.what || String(tr.what).trim().length < 10) P.push('topic.json trend.what: say what is trending (one sentence)');
    if (!Array.isArray(tr.where) || !tr.where.filter(Boolean).length) P.push('topic.json trend.where: list where it is trending (e.g. "YouTube", "Reddit r/space", "news")');
    if (!tr.seen || !String(tr.seen).trim()) P.push('topic.json trend.seen: when it was seen trending (dates)');
  }
  const post = T.post || {};
  const title = post.youtubeTitle || '';
  if (!title || [...title].length >= 70) P.push(`post.youtubeTitle must be 1-69 characters (is ${[...title].length})`);
  if (!post.hook || isScaffold(post.hook)) P.push('post.hook: write the line that makes a scroller stop (the scaffold\'s is still there)');
  const lines = Array.isArray(post.lines) ? post.lines : [];
  if (!lines.length || lines.length > 3 || lines.some(isScaffold)) P.push('post.lines: one to three real lines (no scaffold text)');
  const tags = Array.isArray(post.hashtags) ? post.hashtags : [];
  if (tags.length < 3 || tags.length > 5 || tags.some(h => !/^#[a-z0-9]+$/i.test(h))) P.push(`post.hashtags: 3-5 hashtags like #howitworks (has ${tags.length})`);
  if (URL_RE.test(JSON.stringify(post))) P.push('the post block contains something that looks like a URL, a domain or a handle');
  if (post.shortsTitle !== undefined && (!String(post.shortsTitle).trim() || [...String(post.shortsTitle)].length > 100)) P.push(`post.shortsTitle must be 1-100 characters (is ${[...String(post.shortsTitle)].length})`);
  // a topic window (a publisher decision for this topic's length) must say who decided it, when and why
  P.push(...windowOverride(T).problems);
  // a topic whose captions name colours says so (palette.needsColour): the picker and make.mjs keep it in colour
  P.push(...paletteNeeds(T).problems);
  // the examples' episode numbers (01, 02) are never published: a daily topic that copies one tells viewers they
  // missed episodes. Numbering starts only when the publisher numbers the published series (then drop this rule)
  const wts = path.join(dir, 'world.ts');
  if (daily && fs.existsSync(wts) && /\bnumber\s*:\s*['"`]\d+/.test(fs.readFileSync(wts, 'utf8'))) P.push('world.ts sets an episode `number`: leave it out (the title card reads HOW IT WORKS); the published series is not numbered');
  const sm = path.join(dir, 'script.md');
  if (!fs.existsSync(sm)) P.push('no script.md');
  else if (daily) { const left = scriptScaffold(fs.readFileSync(sm, 'utf8')).v1; if (left.length) P.push(scaffoldMsg(left, true)); }
  P.push(...importProblems(dir));
  if (o.placeholders !== false) P.push(...placeholderProblems(dir, T));
  return o.only ? P.filter(o.only) : P;
}
/** the QA v3 paperwork rules (tools/qa.mjs QA_SINCE 'paperwork-placeholders'): every placeholder or pointer left in a
 *  topic folder's topic.json, world.ts and script.md; [] when none is (a missing topic.json is topicProblems' to say) */
export function placeholderProblems(dir, T = null) {
  const P = [];
  if (!T) { try { T = readJSON(path.join(dir, 'topic.json')); } catch { return P; } }
  const daily = T.kind === 'daily';
  // a source the first rules reject (the scaffold's, a short title, no http URL) is reported there, not twice
  (Array.isArray(T.sources) ? T.sources : []).forEach((s, i) => {
    if (!s) return;
    if (!isScaffold(s.title) && [...String(s.title || '')].length >= 12 && /placeholder/i.test(String(s.title))) P.push(`source ${i + 1}: the title is a placeholder ("${s.title}"): give the publisher and title of the page you took the facts from`);
    if (isScaffold(s.url) || !REAL_URL.test(String(s.url || ''))) return;
    if (/placeholder/i.test(String(s.url))) P.push(`source ${i + 1}: the url is a placeholder ("${s.url}"): give the address of the page you took the facts from`);
    else { const bad = badSourceHost(s.url); if (bad) P.push(`source ${i + 1}: the url points at no real source (${bad}: "${s.url}"): give the address of the page you took the facts from`); }
  });
  const strs = []; JSON.stringify(T.post || {}, (k, v) => { if (typeof v === 'string') strs.push(v); return v; });
  const pw = strs.find(s => placeholderIn(s)); if (pw !== undefined) P.push(`the post block still has a placeholder ("${pw}"): write the real copy`);
  // world.ts: the scaffold's on-screen text, or on-screen text (text: / short:) nobody wrote yet
  const wts = path.join(dir, 'world.ts'), ws = fs.existsSync(wts) ? fs.readFileSync(wts, 'utf8') : '';
  const caps = SCAFFOLD_CAPTIONS.filter(c => ws.includes(c)), scaf = [...(caps.length ? [`${caps.length} caption${caps.length > 1 ? 's' : ''} ("${caps[0]} ...")`] : []), ...SCAFFOLD_LABELS.filter(([re]) => re.test(ws)).map(([, w]) => w)];
  if (scaf.length) P.push(`world.ts still has the scaffold's on-screen text (${scaf.join(', ')}): write the topic's own captions and labels`);
  const ph = [...ws.matchAll(/\b(?:text|short)\s*:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g)].map(m => m[2]).filter(s => placeholderIn(s));
  if (ph.length) P.push(`world.ts: ${ph.length} on-screen text(s) still a placeholder ("${ph[0]}"): write the words that go on screen`);
  // script.md: the scaffold's placeholders (a series topic's v1 ones are topicProblems' own), then the caption cells
  // ("..." cells are named once, with the scaffold's placeholders)
  const sm = path.join(dir, 'script.md');
  if (fs.existsSync(sm)) {
    const s = fs.readFileSync(sm, 'utf8'), sc = scriptScaffold(s), left = daily ? sc.v3 : [...sc.v1, ...sc.v3];
    if (left.length) P.push(scaffoldMsg(left, daily));
    P.push(...captionCellProblems(s, { dots: false }));
  }
  return P;
}
/** a topic may import the kit and its own folder only, and no audio files */
export function importProblems(dir) {
  const P = [];
  dir = path.resolve(dir);
  for (const f of fs.readdirSync(dir).filter(f => /\.(ts|js|mjs|json)$/.test(f))) {
    const s = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of s.matchAll(/(?:import|from)\s*(?:[^'"]*?from\s*)?['"]([^'"]+)['"]/g)) {
      const spec = m[1];
      if (spec === KIT_IMPORT) continue;
      if (!spec.startsWith('.')) { P.push(`${f}: imports "${spec}" (a topic imports only the kit, '${KIT_IMPORT}', and its own files)`); continue; }
      const abs = path.resolve(dir, spec), kit = path.join(KIT, 'kit');
      if (!(abs.startsWith(dir + path.sep) || abs === dir || abs.startsWith(kit + path.sep) || abs === kit)) P.push(`${f}: imports "${spec}", outside the kit and the topic's folder`);
    }
    if (/public\/sfx|story\.mp3|envato/i.test(s)) P.push(`${f}: mentions an audio file: the kit synthesizes all sound`);
  }
  return P;
}
