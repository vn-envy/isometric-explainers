/* The long cut: 16:9 for YouTube, 4:40-5:20 (about 5 minutes), the SLOWER cut (pace profile 'long'). Chapters: an
 * escape artist (the hook, no skeleton), the hard parts (beak and brain case, the eye gap), three steps (probe, grip,
 * squeeze), four steps (a narrower hole, arms first then the body, the cautious species), the real limit; then a recap. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'An escape artist', beats: ['hook', 'boneless'] },
    { title: 'The hard parts', beats: ['hard', 'eyes'] },
    { title: 'Three steps', beats: ['probe', 'shift', 'squeeze'] },
    { title: 'Four steps', beats: ['small', 'split', 'mayan'] },
    { title: 'The real limit', beats: ['limit'] },
    { title: 'Recap', beats: ['r-soft', 'r-steps', 'r-tight'] },
  ],
};
export default long;
