// node tools/apidoc.mjs      writes docs/api.md: every export of the kit (kit/src), module by module, with its
// signature and the first sentence of its doc comment. Run it after changing the kit's exports.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { KIT } from './lib.mjs';

const SRC = path.join(KIT, 'kit', 'src');
const index = fs.readFileSync(path.join(SRC, 'index.ts'), 'utf8');
const mods = [...index.matchAll(/export \* from '\.\/([^']+)'/g)].map(m => m[1]);
const firstSentence = s => (s || '').replace(/\s+/g, ' ').trim().split(/(?<=\.)\s/)[0];
const docOf = (node, sf) => {
  const r = ts.getLeadingCommentRanges(sf.text, node.pos) || [];
  const c = r.filter(x => sf.text.slice(x.pos, x.pos + 3) === '/**').pop();
  if (c) return firstSentence(sf.text.slice(c.pos + 3, c.end - 2).replace(/^\s*\*\s?/gm, ''));
  // else the // comment lines directly above (not section rules like /* ---- */), or a trailing // on the first line
  const lines = r.filter(x => sf.text.slice(x.pos, x.pos + 2) === '//').map(x => sf.text.slice(x.pos + 2, x.end).trim());
  const last = r.length && sf.text.slice(r[r.length - 1].pos, r[r.length - 1].pos + 2) === '//' ? lines : [];
  if (last.length && !/^[-=*\s]+$/.test(last.join(''))) return firstSentence(last.join(' '));
  const start = node.getStart(sf), eol = sf.text.indexOf('\n', start);
  const tail = (ts.getTrailingCommentRanges(sf.text, eol > 0 ? eol - 1 : start) || []).concat(ts.getTrailingCommentRanges(sf.text, sf.text.lastIndexOf(';', eol) + 1 || start) || []);
  const t = tail.find(x => sf.text.slice(x.pos, x.pos + 2) === '//');
  return t ? firstSentence(sf.text.slice(t.pos + 2, t.end).trim()) : '';
};
const clip = (s, n = 220) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
let md = '# Kit API reference\n\nGenerated from `kit/src` by `node tools/apidoc.mjs`. Import the kit in a topic as\n`import * as K from \'isometric-explainers/kit\'` (or `\'../../kit/src\'` inside this package) and call `K.<name>`.\n`docs/building-a-world.md` explains how the pieces fit; `kit/README.md` has the longer notes.\n';
// the handful a world uses most (counted across examples/), grouped by job; the full tables follow
const START = [
  ['Camera and placing', ['cam', 'camAt', 'camLerp', 'scr', 'A', 'FR', 'setLOD']],
  ['Shapes in the world (metres or schematic units)', ['box', 'cyl', 'cylAxis', 'frustum', 'plate3', 'tube', 'loft', 'stage', 'ghost']],
  ['Flat shapes from projected points (pts.map(K.proj))', ['proj', 'poly', 'line']],
  ['Drawing at a camera', ['em', 'place', 'path', 'circle', 'arrowHead', 'monoText']],
  ['Colour (roles, never hex)', ['col', 'live', 'accent', 'page', 'markOn', 'textOn']],
  ['Invisible things and QA marks', ['mark', 'moving', 'action', 'keepClear', 'current', 'waveArcs', 'arcArrow', 'packet']],
  ['Labels and captions (timed by the beat\'s Clock)', ['label', 'tagItem', 'qtyItem', 'hair', 'capH', 'capV', 'bubble']],
  ['Time', ['seg', 'clamp', 'lerp', 'inOut', 'trap', 'integrator']],
];
const index_ = {};
let body = '';
for (const m of mods) {
  const file = path.join(SRC, m + '.ts');
  if (!fs.existsSync(file)) continue;
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.ES2020, true);
  const head = docOf(sf.statements[0] || sf, sf) || (sf.text.match(/^\/\*\*?([\s\S]*?)\*\//) || [, ''])[1];
  const rows = [];
  for (const st of sf.statements) {
    const exp = st.modifiers && st.modifiers.some(x => x.kind === ts.SyntaxKind.ExportKeyword);
    if (!exp) continue;
    const doc = docOf(st, sf);
    if (ts.isFunctionDeclaration(st) && st.name) {
      const sig = `${st.name.text}(${st.parameters.map(p => p.getText(sf)).join(', ')})${st.type ? ': ' + st.type.getText(sf) : ''}`;
      rows.push([st.name.text, 'function', clip(sig), doc]);
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        const name = d.name.getText(sf);
        let sig = d.type ? d.type.getText(sf) : '';
        if (!sig && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
          const f = d.initializer; sig = `(${f.parameters.map(p => p.getText(sf)).join(', ')})${f.type ? ': ' + f.type.getText(sf) : ''}`;
        }
        rows.push([name, 'const', clip(sig ? `${name}: ${sig}` : name), doc]);
      }
    } else if ((ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) && st.name) {
      rows.push([st.name.text, 'type', clip(st.getText(sf).replace(/^export\s+/, ''), 260), doc]);
    } else if (ts.isClassDeclaration(st) && st.name) {
      rows.push([st.name.text, 'class', st.name.text, doc]);
    }
  }
  for (const r of rows) index_[r[0]] = index_[r[0]] || { mod: m, sig: r[2], doc: r[3] };
  if (!rows.length) continue;
  body += `\n## ${m}\n\n${firstSentence(head) ? firstSentence(head) + '\n\n' : ''}| Name | Kind | Signature | What it does |\n|---|---|---|---|\n`;
  for (const [n, k, s, d] of rows) body += `| \`${n}\` | ${k} | \`${s.replace(/\|/g, '\\|').replace(/`/g, "'")}\` | ${d.replace(/\|/g, '\\|')} |\n`;
}
md += '\n## Start here\n\nThe functions a world uses most, by job. Each links to its module table below.\n';
for (const [job, names] of START) {
  md += `\n**${job}**\n\n`;
  for (const n of names) {
    const e = index_[n];
    if (!e) throw new Error(`apidoc: START lists ${n}, which the kit does not export`);
    md += `- [\`${n}\`](#${e.mod}) ${e.doc || ''}\n`;
  }
}
md += body;
fs.mkdirSync(path.join(KIT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(KIT, 'docs', 'api.md'), md);
console.log(`wrote docs/api.md (${Object.keys(index_).length} exports)`);
