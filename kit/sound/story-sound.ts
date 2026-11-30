/* The one type story-synth.ts imports from the product's lib/studio/story-sound.ts. story-synth.ts is kept a verbatim
 * copy of lib/studio/story-synth.ts (wip/p0-shares-exports, restored from cdcfd8d), so this file supplies its import. */
export type CueName = 'tick' | 'arrive' | 'depart' | 'land' | 'complete' | 'reveal';
export type CueEvent = { cue: CueName; at: number; n: number };
