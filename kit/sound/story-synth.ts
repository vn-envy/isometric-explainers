/** The synthesized story sounds: no samples, nothing anyone can extract, so they may go into anything a customer
 *  makes. Restored from cdcfd8d, where exports used them because the sample library's licence does not cover sound
 *  inside end-user-made videos. They are the only set unless SOUND_SOURCE=licensed (see story-sound.ts). */
import type {CueEvent} from './story-sound';

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext) {
 let b = noises.get(ctx);
 if (!b) {
  b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  // Seeded, so every export of the same project sounds the same.
  const d = b.getChannelData(0); let s = 1;
  for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; }
  noises.set(ctx, b);
 }
 return b;
}
function envelope(ctx: BaseAudioContext, dest: AudioNode, when: number, peak: number, attack: number, decay: number) {
 const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(peak, when + attack); g.gain.exponentialRampToValueAtTime(.0001, when + attack + decay); g.connect(dest); return g;
}
function tone(ctx: BaseAudioContext, dest: AudioNode, when: number, type: OscillatorType, from: number, to: number, glide: number, peak: number, decay: number) {
 const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(from, when); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, when + glide);
 o.connect(envelope(ctx, dest, when, peak, .004, decay)); o.start(when); o.stop(when + decay + .05);
}
function hiss(ctx: BaseAudioContext, dest: AudioNode, when: number, length: number, from: number, to: number, q: number, gain: GainNode) {
 const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(); n.buffer = noise(ctx); n.loop = true;
 f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, when); f.frequency.exponentialRampToValueAtTime(to, when + length);
 n.connect(f); f.connect(gain); gain.connect(dest); n.start(when, (when * 7.3) % .5); n.stop(when + length + .05);
}

/** The synthesized set, modelled on the studio's clips: soft key ticks, a two-note pop, an airy swipe, a bubble
 *  landing, a small chime, and a riser for a video's title card. */
export function synthCue(ctx: BaseAudioContext, dest: AudioNode, e: CueEvent, when = e.at) {
 const v = Math.abs(e.n);
 switch (e.cue) {
  case 'tick': {
   const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(.075, when + .001); g.gain.exponentialRampToValueAtTime(.0001, when + .038);
   hiss(ctx, dest, when, .04, 3000 + (v * 431) % 1400, 2600, 1.4, g);
   tone(ctx, dest, when, 'sine', 1700 + (v * 97) % 300, 1500, .01, .018, .012);
   break;
  }
  case 'arrive': { const k = [1, 1.122, .891][v % 3]; tone(ctx, dest, when, 'sine', 1320 * k, 1320 * k, 0, .09, .22); tone(ctx, dest, when + .07, 'sine', 1760 * k, 1760 * k, 0, .07, .3); break; }
  case 'depart': {
   const g = ctx.createGain(); g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(.2, when + .14); g.gain.exponentialRampToValueAtTime(.0001, when + .6);
   hiss(ctx, dest, when, .6, 450, 2600, .9, g); tone(ctx, dest, when, 'sine', 520, 780, .35, .025, .45);
   break;
  }
  case 'land': { tone(ctx, dest, when, 'sine', 760, 380, .06, .1, .1); tone(ctx, dest, when + .09, 'sine', 980, 520, .05, .06, .09); break; }
  case 'complete': { [1046.5, 1318.5, 1568].forEach((f, i) => { tone(ctx, dest, when + i * .085, 'triangle', f, f, 0, .07, 1.1); tone(ctx, dest, when + i * .085, 'sine', f / 2, f / 2, 0, .04, .9); }); break; }
  case 'reveal': {
   const g = ctx.createGain(); g.gain.setValueAtTime(.0001, when); g.gain.exponentialRampToValueAtTime(.16, when + 2.1); g.gain.linearRampToValueAtTime(0, when + 2.35);
   hiss(ctx, dest, when, 2.35, 220, 3200, .8, g); tone(ctx, dest, when + .2, 'sine', 160, 480, 2.1, .03, 2.1);
   break;
  }
 }
}

/** The bus the synthesized set was mixed for: these voices are quieter than the sprite, so they get more lift. */
export function synthBus(ctx: BaseAudioContext, dest: AudioNode = ctx.destination) {
 const bus = ctx.createDynamicsCompressor(), out = ctx.createGain();
 bus.threshold.value = -18; bus.ratio.value = 3; bus.attack.value = .003; bus.release.value = .15; out.gain.value = 2.8;
 bus.connect(out); out.connect(dest);
 return bus;
}
