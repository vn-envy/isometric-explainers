/* The soundtrack, rendered offline in the page from the same timeline as the frames:
 *   - the product's SYNTHESIZED story cues (kit/sound/story-synth.ts: a verbatim copy of lib/studio/story-synth.ts from
 *     wip/p0-shares-exports, the set SOUND_SOURCE=synth selects, restored from cdcfd8d) on the timeline's cue list;
 *   - the kit's own synthesized music bed (kit/sound/bed.ts), different in every section, ducked under the cues.
 * No samples at all: the Envato sprite (public/sfx/story.mp3) is never used here, because its licence is unconfirmed
 * (LIC-1), and no downloaded music is used. Physics stays silent (no wind noise, hum or voice).
 *
 * It renders in 20 s windows: each window is its own OfflineAudioContext holding only the notes and cues that can
 * sound in it, plus a 14 s lead-in (so envelopes, filters and the cue compressor are in the same state as one long
 * render would have them) that is thrown away. One context for 5 minutes would hold thousands of nodes and render
 * far slower than real time.
 *
 *   await window.renderSound({stems: 'mix' | 'cues' | 'bed'}) -> {seconds, rate, peak, scale}
 *   window.soundChunk(i, seconds = 20) -> base64 of 16-bit stereo PCM for [i*seconds, (i+1)*seconds)
 * tools/mix.mjs stitches the chunks into a WAV and normalises the loudness to -14 LUFS with ffmpeg. */
import { synthCue, synthBus } from '../sound/story-synth';
import { planBed, scheduleBed, MusicPlan, NOTE_MAX } from '../sound/bed';

type Cue = { cue: string; at: number; n: number; gain: number; pan: number };
let PCM: Int16Array | null = null;
const RATE = 48000, WIN = 20, CUE_MAX = 3, BED_LEVEL = .32;

async function renderSound(o: { stems?: 'mix' | 'cues' | 'bed' } = {}) {
  const w: any = window, info = w.timeline();
  if (!info) throw new Error('call window.load() first');
  const cues: Cue[] = info.cues, plan: MusicPlan = info.music, seconds = info.duration, stems = o.stems || 'mix';
  const N = Math.ceil(seconds * RATE), L = new Float32Array(N), R = new Float32Array(N);
  const bed = planBed(plan, cues);
  for (let w0 = 0; w0 < seconds; w0 += WIN) {
    const w1 = Math.min(seconds, w0 + WIN), origin = Math.max(0, w0 - NOTE_MAX);
    const ctx = new OfflineAudioContext(2, Math.ceil((w1 - origin) * RATE) + 1, RATE);
    const master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    if (stems !== 'bed') {
      const bus = synthBus(ctx, master);
      for (const c of cues) {
        if (c.at < origin || c.at >= w1 || c.at < w0 - CUE_MAX - NOTE_MAX) continue;
        const g = ctx.createGain(); g.gain.value = c.gain;
        const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, c.pan || 0));
        g.connect(p); p.connect(bus);
        synthCue(ctx, g, { cue: c.cue as any, at: c.at - origin, n: c.n }, c.at - origin);
      }
    }
    if (stems !== 'cues') { const bg = ctx.createGain(); bg.gain.value = BED_LEVEL; bg.connect(master); scheduleBed(ctx, bg, bed, origin, w0, w1); }
    const buf = await ctx.startRendering();
    const cl = buf.getChannelData(0), cr = buf.getChannelData(1), s0 = Math.round((w0 - origin) * RATE), a = Math.round(w0 * RATE), b = Math.min(N, Math.round(w1 * RATE));
    for (let i = a; i < b; i++) { L[i] = cl[s0 + i - a] || 0; R[i] = cr[s0 + i - a] || 0; }
  }
  let peak = 0; for (let i = 0; i < N; i++) { const x = Math.abs(L[i]), y = Math.abs(R[i]); if (x > peak) peak = x; if (y > peak) peak = y; }
  const scale = peak > .97 ? .97 / peak : 1, fade = Math.floor(.4 * RATE);
  PCM = new Int16Array(N * 2);
  for (let i = 0; i < N; i++) {
    const f = (i > N - fade ? (N - i) / fade : 1) * scale;
    PCM[2 * i] = Math.round(Math.max(-1, Math.min(1, L[i] * f)) * 32767); PCM[2 * i + 1] = Math.round(Math.max(-1, Math.min(1, R[i] * f)) * 32767);
  }
  return { seconds: N / RATE, rate: RATE, peak, scale, frames: N, key: `${bed.tonic} ${bed.mode}`, notes: bed.notes.length };
}
function soundChunk(i: number, secs = 20) {
  if (!PCM) throw new Error('renderSound() first');
  const per = secs * RATE * 2, a = i * per, b = Math.min(PCM.length, a + per);
  if (a >= PCM.length) return '';
  const bytes = new Uint8Array(PCM.buffer, a * 2, (b - a) * 2);
  let bin = ''; for (let k = 0; k < bytes.length; k += 0x8000) bin += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
  return btoa(bin);
}
(window as any).renderSound = renderSound;
(window as any).soundChunk = soundChunk;
