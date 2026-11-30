/* The music bed: a soft ambient score synthesized by the kit itself, from the same timeline as the pictures.
 * No samples, no downloaded music, nothing anyone else owns: oscillators, filters and envelopes only.
 *
 * So that 5 minutes never loops audibly or drones, every section (the title, each chapter, the recap, the hold, the end
 * card) gets its own material, seeded by the topic's slug and the section number:
 *   - a chord progression from a seeded walk over the key's diatonic chords (a new chord every 5-8 s, never the same
 *     chord twice in a row, each chapter starting somewhere the last two did not), voiced with smooth voice leading;
 *   - a register and a brightness (the pads' low-pass) that change from section to section;
 *   - a pluck layer whose density and rhythm change by section (sparse in the opening, fuller in the recap), with a
 *     soft echo panned across;
 *   - a level that changes from chapter to chapter, and RESTS: under every chapter card and in one beat of most
 *     chapters the pads stop and only the plucks play, so the bed breathes (the level moves by 6 dB and more);
 *   - a bass note on each chord change only: a soft, decaying pluck an octave above the sub register (82-165 Hz, which
 *     phone speakers can play), never a held sine; the whole bed is high-passed at 75 Hz, so no sub-bass drone
 *     eats the loudness budget;
 *   - a faint filtered-noise swell into each new chapter; the hold resolves to the tonic and the end card lets the
 *     last chord ring out.
 * The bed ducks under the cues (about -6 dB under each arrive / depart / land / complete, -2 dB while a caption types),
 * so sound marks the moments and the music stays underneath. tools/mix.mjs measures the result (BED_LIMITS): under
 * 35 % of the energy at 20-120 Hz, and an RMS range (p5-p95) of at least 6 dB.
 *
 * planBed() turns the plan into a list of notes (pure, deterministic); scheduleBed() puts the notes that can sound in
 * a time window into an audio context, so long soundtracks render in short windows (sound.ts). */
export type Section = { a: number; b: number; kind: string; i: number };
export type MusicPlan = { slug: string; duration: number; sections: Section[]; typing: number[][]; rests?: number[][]; voice?: number[][] };
type Cue = { cue: string; at: number };
export type Note =
  | { k: 'pad'; a: number; b: number; f: number; peak: number; cut: number; pan: number; det: number[] }
  | { k: 'bass'; a: number; f: number; peak: number }
  | { k: 'pluck'; a: number; f: number; peak: number; pan: number }
  | { k: 'swell'; a: number; peak: number };
/** the longest any note sounds after it starts (a window renders this much lead-in) */
export const NOTE_MAX = 14;
export const DUCK_HZ = 40;
/** under narration the bed sits at this gain (about -8 dB), down 0.15 s before each sentence and back up over 0.5 s
 *  after it: a starting point chosen for a bed that is already quiet under the cues; qa.mjs measures the result (the
 *  voice at least VOICE_OVER_BED dB over the cues and the bed while it speaks). Re-set it by ear on real voices. */
export const VOICE_DUCK = .4;

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const SCALES: Record<string, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10] };
/** next-chord weights (scale degrees 0..5 = I ii iii IV V vi) */
const NEXT: Record<number, [number, number][]> = {
  0: [[3, 3], [5, 3], [1, 2], [4, 1.5], [2, 1]],
  1: [[4, 3], [3, 2], [5, 2], [0, 1]],
  2: [[5, 3], [3, 2.5], [1, 1]],
  3: [[0, 3], [4, 2.5], [1, 2], [5, 2]],
  4: [[0, 3], [5, 2.5], [3, 2]],
  5: [[3, 3], [1, 2.5], [4, 2], [2, 1.5], [0, 1]],
};
function pick(r: () => number, opts: [number, number][], avoid: number[] = []) {
  const o = opts.filter(([d]) => !avoid.includes(d)), list = o.length ? o : opts;
  const tot = list.reduce((s, [, w]) => s + w, 0); let x = r() * tot;
  for (const [d, w] of list) { x -= w; if (x <= 0) return d; }
  return list[list.length - 1][0];
}
/** voice leading: keep each voice near where it was (choose the octave of each target note closest to the old one) */
function lead(prev: number[], target: number[]) {
  const out = target.map((m, k) => {
    const p = prev[k] ?? m; let best = m, bd = 99;
    for (let o = -2; o <= 2; o++) { const c = m + 12 * o; if (c < 52 || c > 79) continue; const d = Math.abs(c - p); if (d < bd) { bd = d; best = c; } }
    return best;
  });
  return out.sort((a, b) => a - b).map((m, k, arr) => (k && m === arr[k - 1] ? m + 12 : m));
}

/** the whole score as notes, plus the bed's gain curve (fade in, ducking, fade out) at DUCK_HZ */
export function planBed(plan: MusicPlan, cues: Cue[]) {
  const R = rng(hash(plan.slug)), D = plan.duration, notes: Note[] = [];
  const tonic = [50, 51, 53, 55, 57, 52][Math.floor(R() * 6)];                       // D3 Eb3 F3 G3 A3 E3
  const mode = R() < .6 ? 'major' : R() < .5 ? 'lydian' : 'mixolydian', SC = SCALES[mode];
  const deg = (d: number, oct = 0) => tonic + SC[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
  let prevVoice: number[] = [deg(0, 1), deg(2, 1), deg(4, 1), deg(7, 1)], lastDeg = -1;
  const recentStarts: number[] = [];
  const rests = (plan.rests || []).filter(([a, b]) => b - a > 1.5);
  const inRest = (t: number) => rests.some(([a, b]) => t >= a && t < b);
  /** the parts of [a, b) outside the rests (pads stop for a rest and come back after it) */
  const outside = (a: number, b: number) => {
    let out: number[][] = [[a, b]];
    for (const [ra, rb] of rests) out = out.flatMap(([x, y]) => (rb <= x || ra >= y) ? [[x, y]] : [[x, Math.min(y, ra)], [Math.max(x, rb), y]].filter(([p, q]) => q - p > 1.2));
    return out;
  };
  plan.sections.forEach((sec, si) => {
    const r = rng(hash(plan.slug + ':' + sec.kind + ':' + sec.i)), len = sec.b - sec.a, kind = sec.kind;
    if (len < .3) return;
    const reg = kind === 'end' || kind === 'hold' ? 0 : [0, 2, -1, 1, -2, 1, 0, 2, -1][si % 9];
    const bright = kind === 'title' ? 900 : kind === 'recap' ? 1900 : kind === 'end' ? 1100 : 950 + 650 * r();
    const density = kind === 'title' ? .25 : kind === 'recap' ? .95 : kind === 'hold' ? .35 : kind === 'end' ? .15 : [.4, .6, .8, .5, .7, .45, .65][si % 7];
    // each chapter sits at its own level (about +-2.5 dB), so the bed moves with the story
    const level = kind === 'title' ? .8 : kind === 'end' ? .9 : kind === 'hold' ? .85 : [1, .7, 1.2, .8, 1.1, .65, 1.15, .9][si % 8];
    const chords: { d: number; a: number; b: number }[] = [];
    if (kind === 'hold' || kind === 'end') chords.push({ d: 0, a: sec.a, b: sec.b });
    else {
      let d = sec.i <= 1 ? 0 : pick(r, [[0, 2], [3, 2], [5, 2], [1, 1.5], [4, 1]], [lastDeg, ...recentStarts.slice(-2)]);
      recentStarts.push(d);
      let at = sec.a;
      while (at < sec.b - .5) {
        const dur = kind === 'title' ? Math.max(len, 3) : kind === 'recap' ? 4.5 + r() * 1.5 : 5.5 + r() * 2.5;
        const b = Math.min(sec.b, at + dur);
        chords.push({ d, a: at, b: sec.b - b < 2.5 ? sec.b : b });
        if (sec.b - b < 2.5) break;
        at = b; d = pick(r, NEXT[d], [d]);
      }
    }
    if (chords.length) lastDeg = chords[chords.length - 1].d;
    if (kind === 'chapter' || kind === 'recap') notes.push({ k: 'swell', a: sec.a, peak: .018 });
    chords.forEach(ch => {
      const fin = kind === 'end' ? Math.min(D - .05, ch.b + 2.5) : ch.b;
      const tones = [ch.d, ch.d + 2, ch.d + 4, ch.d + (r() < .5 ? 6 : 8)];
      const voice = lead(prevVoice, tones.map(x => deg(x + reg, 1)));
      prevVoice = voice;
      const det = [0, 5 + r() * 3, -(5 + r() * 3)];
      // pads sound outside the rests only; a rest lets the plucks carry the bed alone
      outside(ch.a, fin).forEach(([a, b]) => voice.forEach((m, k) => notes.push({ k: 'pad', a, b, f: midiHz(m), peak: (.032 - k * .003) * level, cut: bright * (1 + .08 * k), pan: (k - 1.5) * .25, det })));
      // in a rest only the top voice stays, as a whisper under the plucks
      rests.forEach(([ra, rb]) => { const a = Math.max(ch.a, ra), b = Math.min(fin, rb); if (b - a > 1.2) notes.push({ k: 'pad', a, b, f: midiHz(voice[voice.length - 1]), peak: .01, cut: bright, pan: .2, det }); });
      // the bass: one soft decaying note on the chord change, in the 82-165 Hz octave (no held sub-bass sine)
      let bm = deg(ch.d, -1); while (bm > 51) bm -= 12; while (bm < 40) bm += 12;
      if (!inRest(ch.a)) notes.push({ k: 'bass', a: ch.a, f: midiHz(bm), peak: .028 * level });
      const step = kind === 'recap' ? .62 : .78 + r() * .3, n = Math.floor((ch.b - ch.a - .4) / step);
      for (let j = 0; j < n; j++) {
        const at0 = ch.a + .3 + j * step, resting = inRest(at0);
        // in a rest the plucks carry the bed alone: every step plays (the level drops, it never goes silent)
        if (r() > (resting ? 1 : density)) continue;
        const at = at0 + (r() - .5) * .08, tone = tones[Math.floor(r() * tones.length)] + (r() < .3 ? 7 : 0);
        if (at > D - 1.5) break;
        const pan = j % 2 ? .32 : -.32, f = midiHz(deg(tone + reg, 2));
        const pk = .03 * (resting ? .9 : level);
        notes.push({ k: 'pluck', a: at, f, peak: pk, pan });
        if (resting || r() < .55) notes.push({ k: 'pluck', a: at + .42, f, peak: pk * .4, pan: -pan });
      }
    });
  });
  return { notes: notes.sort((x, y) => x.a - y.a), duck: duckCurve(plan, cues), tonic, mode };
}

/** schedule the notes that can sound in [from, to) into ctx, whose time 0 is `origin` */
export function scheduleBed(ctx: BaseAudioContext, dest: AudioNode, bed: ReturnType<typeof planBed>, origin: number, from: number, to: number) {
  const g = ctx.createGain(), hc = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
  hc.type = 'lowpass'; hc.frequency.value = 5200; hc.Q.value = .5;
  // no sub-bass: phone speakers cannot play it, and a drone there spends the loudness budget on nothing
  hp.type = 'highpass'; hp.frequency.value = 75; hp.Q.value = .707;
  g.connect(hp); hp.connect(hc); hc.connect(dest);
  const len = (ctx as OfflineAudioContext).length / ctx.sampleRate, i0 = Math.floor(origin * DUCK_HZ), n = Math.max(2, Math.ceil(len * DUCK_HZ) + 1), curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = bed.duck[Math.min(bed.duck.length - 1, i0 + i)];
  g.gain.setValueCurveAtTime(curve, 0, len);
  const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0), NR = rng(7);
  for (let i = 0; i < nd.length; i++) nd[i] = NR() * 2 - 1;
  for (const nt of bed.notes) {
    if (nt.a >= to || nt.a < from - NOTE_MAX) continue;
    const a = nt.a - origin;
    if (a < 0) continue;
    if (nt.k === 'pad') pad(ctx, g, nt.f, a, nt.b - origin, nt.peak, nt.cut, nt.pan, nt.det);
    else if (nt.k === 'bass') bass(ctx, g, nt.f, a, nt.peak);
    else if (nt.k === 'pluck') pluck(ctx, g, nt.f, a, nt.peak, nt.pan);
    else swell(ctx, g, nb, a, nt.peak);
  }
}
function env(g: GainNode, a: number, b: number, peak: number, att: number, rel: number) {
  g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(peak, a + att);
  g.gain.setValueAtTime(peak, Math.max(a + att, b)); g.gain.linearRampToValueAtTime(0, b + rel);
}
function pad(ctx: BaseAudioContext, dest: AudioNode, f: number, a: number, b: number, peak: number, cut: number, pan: number, det: number[]) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
  lp.type = 'lowpass'; lp.Q.value = .6;
  // the pad breathes: its filter opens and closes once over the chord
  lp.frequency.setValueAtTime(cut * .8, a); lp.frequency.linearRampToValueAtTime(cut * 1.25, (a + b) / 2); lp.frequency.linearRampToValueAtTime(cut * .85, b + 2);
  p.pan.value = pan;
  env(g, a, b, peak, 1.7, 2.4);
  g.connect(lp); lp.connect(p); p.connect(dest);
  const types: OscillatorType[] = ['sine', 'triangle', 'sine'];
  det.forEach((c, i) => { const o = ctx.createOscillator(); o.type = types[i]; o.frequency.value = f * Math.pow(2, c / 1200); const og = ctx.createGain(); og.gain.value = i === 1 ? .45 : 1; o.connect(og); og.connect(g); o.start(a); o.stop(b + 2.6); });
}
/** a soft bass pluck on a chord change: 20 ms attack, about 2.5 s decay, with its second and third harmonics so small
 *  speakers hear the pitch */
function bass(ctx: BaseAudioContext, dest: AudioNode, f: number, a: number, peak: number) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(peak, a + .02); g.gain.setTargetAtTime(0, a + .02, .8);
  g.connect(dest);
  [[1, 1], [2, .45], [3, .15]].forEach(([h, v]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * h; og.gain.value = v; o.connect(og); og.connect(g); o.start(a); o.stop(a + 4); });
}
function pluck(ctx: BaseAudioContext, dest: AudioNode, f: number, at: number, peak: number, pan: number) {
  const g = ctx.createGain(), lp = ctx.createBiquadFilter(), p = ctx.createStereoPanner();
  lp.type = 'lowpass'; lp.frequency.value = 4800; p.pan.value = pan;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + 1.5);
  g.connect(lp); lp.connect(p); p.connect(dest);
  [[1, 1], [2, .26], [3, .09], [4, .04]].forEach(([h, v]) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * h; og.gain.value = v; o.connect(og); og.connect(g); o.start(at); o.stop(at + 1.6); });
}
function swell(ctx: BaseAudioContext, dest: AudioNode, nb: AudioBuffer, at: number, peak: number) {
  const s = Math.max(0, at - 1.6), n = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = nb; n.loop = true; bp.type = 'bandpass'; bp.Q.value = .9;
  bp.frequency.setValueAtTime(300, s); bp.frequency.exponentialRampToValueAtTime(2200, Math.max(s + .1, at));
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(peak, Math.max(s + .05, at - .1)); g.gain.linearRampToValueAtTime(0, at + .5);
  n.connect(bp); bp.connect(g); g.connect(dest); n.start(s, (at * 3.7) % 1.5); n.stop(at + .6);
}
/** the bed's gain over time: fade in, duck under typing and cues, fade out at the very end */
function duckCurve(plan: MusicPlan, cues: Cue[]) {
  const hz = DUCK_HZ, n = Math.max(2, Math.ceil(plan.duration * hz) + 1), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = 1;
  plan.typing.forEach(([a, b]) => { for (let i = Math.floor((a - .1) * hz); i < Math.ceil((b + .3) * hz) && i < n; i++) if (i >= 0) out[i] = Math.min(out[i], .8); });
  for (const c of cues) {
    if (c.cue === 'tick') continue;
    const i0 = Math.floor(c.at * hz);
    // -6 dB: down in 50 ms ahead of the cue, back up with a 0.22 s time constant
    for (let i = Math.max(0, i0 - 2); i < Math.min(n, i0 + 24); i++) {
      const dt = (i - i0) / hz;
      const g = dt < 0 ? 1 - .45 * Math.max(0, 1 + dt / .05) : 1 - .45 * Math.exp(-dt / .22);
      out[i] = Math.min(out[i], Math.max(.55, g));
    }
  }
  (plan.voice || []).forEach(([a, b]) => {
    for (let i = Math.max(0, Math.floor((a - .15) * hz)); i < Math.min(n, Math.ceil((b + .5) * hz)); i++) {
      const t = i / hz, k = t < a ? (a - t) / .15 : t > b ? (t - b) / .5 : 0;
      out[i] = Math.min(out[i], VOICE_DUCK + (1 - VOICE_DUCK) * Math.min(1, Math.max(0, k)));
    }
  });
  for (let i = 0; i < n; i++) { const t = i / hz; out[i] *= Math.min(1, t / 1.5) * Math.min(1, Math.max(0, (plan.duration - t) / 1.2)); }
  return out;
}
