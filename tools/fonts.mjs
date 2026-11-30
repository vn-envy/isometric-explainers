// The committed font subsets, read the way the browser reads them: their character maps (glyph coverage) and
// HarfBuzz shaping of every Indic text against them (no dotted circle U+25CC, which HarfBuzz inserts for a broken
// cluster: a vowel sign or virama with no letter to sit on). The woff2 files are decoded with wawoff2 (Google's woff2,
// MIT) and shaped with harfbuzzjs (HarfBuzz, MIT): the same shaping engine Chromium uses.
//   const F = await indicFonts();   F.check(text) -> { script, missing: [chars], dotted: n }
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { KIT } from './lib.mjs';

const require = createRequire(import.meta.url);
/** the Indic faces: the script subset and the family's Latin subset (fonts/fonts.css registers both under one family) */
export const FACES = {
  deva: { family: 'Noto Sans Devanagari', files: ['noto-sans-devanagari-devanagari-400-normal.woff2', 'noto-sans-devanagari-latin-400-normal.woff2'], re: /[ऀ-ॿ]/ },
  beng: { family: 'Noto Sans Bengali', files: ['noto-sans-bengali-bengali-400-normal.woff2', 'noto-sans-bengali-latin-400-normal.woff2'], re: /[ঀ-৿]/ },
  telu: { family: 'Noto Sans Telugu', files: ['noto-sans-telugu-telugu-400-normal.woff2', 'noto-sans-telugu-latin-400-normal.woff2'], re: /[ఀ-౿]/ },
};
/** which Indic script a text is in (Bengali and Telugu first: they share Devanagari's danda), or null */
export function scriptOf(s) { for (const k of ['beng', 'telu', 'deva']) if (FACES[k].re.test(s)) return k; return null; }

/** the code points a sfnt's cmap maps to a glyph (formats 4 and 12) */
export function cmapOf(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = dv.getUint16(4);
  let cmap = -1;
  for (let i = 0; i < n; i++) { const r = 12 + i * 16; if (String.fromCharCode(buf[r], buf[r + 1], buf[r + 2], buf[r + 3]) === 'cmap') cmap = dv.getUint32(r + 8); }
  if (cmap < 0) throw new Error('font has no cmap');
  const out = new Set(), subs = dv.getUint16(cmap + 2);
  for (let i = 0; i < subs; i++) {
    const pid = dv.getUint16(cmap + 4 + i * 8), eid = dv.getUint16(cmap + 6 + i * 8), off = cmap + dv.getUint32(cmap + 8 + i * 8), fmt = dv.getUint16(off);
    if (!(pid === 0 || (pid === 3 && (eid === 1 || eid === 10)))) continue;
    if (fmt === 4) {
      const segX2 = dv.getUint16(off + 6), ends = off + 14, starts = ends + segX2 + 2, deltas = starts + segX2, ranges = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = dv.getUint16(ends + s * 2), start = dv.getUint16(starts + s * 2), delta = dv.getInt16(deltas + s * 2), ro = dv.getUint16(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g;
          if (ro === 0) g = (c + delta) & 0xffff;
          else { const ga = ranges + s * 2 + ro + (c - start) * 2; g = dv.getUint16(ga); if (g) g = (g + delta) & 0xffff; }
          if (g) out.add(c);
        }
      }
    } else if (fmt === 12) {
      const ng = dv.getUint32(off + 12);
      for (let gI = 0; gI < ng; gI++) { const b = off + 16 + gI * 12, s0 = dv.getUint32(b), s1 = dv.getUint32(b + 4), g0 = dv.getUint32(b + 8); for (let c = s0; c <= s1; c++) if (g0 + (c - s0)) out.add(c); }
    }
  }
  return out;
}

/** the Latin subset's unicode-range (fonts/fonts.css): characters the browser takes from the Latin file */
const LATIN_RANGE = u => u <= 0xff || u === 0x131 || u === 0x152 || u === 0x153 || u === 0x2bb || u === 0x2bc || u === 0x2c6 || u === 0x2da || u === 0x2dc || u === 0x304 || u === 0x308 || u === 0x329 || (u >= 0x2000 && u <= 0x206f) || u === 0x20ac || u === 0x2122 || u === 0x2191 || u === 0x2193 || u === 0x2212 || u === 0x2215 || u === 0xfeff || u === 0xfffd;
const DOTTED = '◌';
let CACHE = null;
/** load every Indic face: cmaps of both subsets, and a HarfBuzz font of the script subset */
export async function indicFonts() {
  if (CACHE) return CACHE;
  const wawoff = require('wawoff2'), hb = await import('harfbuzzjs');
  const faces = {};
  for (const [k, f] of Object.entries(FACES)) {
    const sfnt = [];   // one at a time: the woff2 decoder is a single wasm instance
    for (const fl of f.files) sfnt.push(Buffer.from(await wawoff.decompress(fs.readFileSync(path.join(KIT, 'fonts', fl)))));
    const cover = new Set(); sfnt.forEach(b => cmapOf(b).forEach(c => cover.add(c)));
    const own = cmapOf(sfnt[0]);
    const main = sfnt[0], blob = new hb.Blob(main.buffer.slice(main.byteOffset, main.byteOffset + main.byteLength)), face = new hb.Face(blob, 0), font = new hb.Font(face);
    const glyphs = t => { const b = new hb.Buffer(); b.addText(t); b.guessSegmentProperties(); hb.shape(font, b); return b.getGlyphInfos().map(x => x.codepoint); };
    const dotted = glyphs(DOTTED)[0];
    faces[k] = { ...f, cover, own, glyphs, dotted, bytes: f.files.map(fl => fs.statSync(path.join(KIT, 'fonts', fl)).size) };
  }
  /** a text drawn in its script's face: characters no subset covers, and the dotted circles HarfBuzz inserts */
  const check = (text, script = scriptOf(text)) => {
    if (!script) return { script: null, missing: [], dotted: 0 };
    const F = faces[script], missing = [...new Set([...text].filter(c => !/\s/.test(c) && !F.cover.has(c.codePointAt(0))))];
    // the browser shapes each run of one font on its own: the script subset's characters (its unicode-range, never
    // the Latin range) form runs that HarfBuzz shapes separately, so a vowel sign after a Latin letter or a space
    // starts a run with a mark and gets its dotted circle, exactly as on screen
    const inScript = c => { const u = c.codePointAt(0); return F.own.has(u) && !LATIN_RANGE(u); };
    const runs = []; let cur = '';
    for (const c of text) { if (inScript(c)) cur += c; else if (cur) { runs.push(cur); cur = ''; } }
    if (cur) runs.push(cur);
    const want = [...text].filter(c => c === DOTTED).length, got = runs.reduce((n, r) => n + F.glyphs(r).filter(g => g === F.dotted).length, 0);
    return { script, missing, dotted: Math.max(0, got - want) };
  };
  CACHE = { faces, check };
  return CACHE;
}
