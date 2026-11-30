/* The long cut: 16:9 for YouTube, about 5 minutes (4:40-5:20). SLOWER and deeper than the short cut: it reads at
 * 10 characters a second (the short at 12), holds every text longer, breathes after each reveal and moves its camera
 * slowly (kit/src/pacing.ts, profile 'long'). Six chapters, each with a chapter card and a YouTube chapter marker, one
 * idea per beat with the detail the short leaves out (the cube law, the gearbox ratio, the transformer, the storm), and
 * a recap that reopens each part. It is slower, not just longer: the kit times every beat from its words, so the cut
 * reaches 5 minutes with 10 story beats, not by adding more.
 * Library beats not in this cut: scale, betz, tip, window (each fine on its own; they did not fit a slower 5 minutes). */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'Wind in, electricity out', beats: [{ id: 'site', hand: false }] },
    { title: 'The wind', beats: [{ id: 'air', hand: false }, 'cube'] },
    { title: 'The blades', beats: ['lift'] },
    { title: 'Inside the nacelle', beats: [{ id: 'shaft', hand: false }, 'gearbox', 'gen'] },
    { title: 'To the grid', beats: ['trafo', 'tower'] },
    { title: 'Storms', beats: ['pitch'] },
    { title: 'Recap', beats: ['r-wind', 'r-gear', 'r-grid', 'r-year'] },
  ],
};
export default long;
