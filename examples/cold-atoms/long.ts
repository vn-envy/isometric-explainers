/* The long cut: 16:9 for YouTube, 4:40-5:20 (about 5 minutes), the SLOWER cut (pace profile 'long'). Chapters: a new
 * cold record (the hook, the warm gas), slowed by light (the six beams, the photon kick, optical molasses), boiling off
 * the fastest (the light trap, evaporation, the condensate), why space wins (the cloud sags and falls on the ground,
 * floats in orbit, the temperature read from its spread); then a recap. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'A new cold record', beats: ['hook', 'gas'] },
    { title: 'Slowed by light', beats: ['beams', 'kick', 'molasses'] },
    { title: 'Boiling off the fastest', beats: ['trap', 'evap', 'bec'] },
    { title: 'Why space wins', beats: ['sag', 'float', 'read'] },
    { title: 'Recap', beats: ['r-light', 'r-evap', 'r-space'] },
  ],
};
export default long;
