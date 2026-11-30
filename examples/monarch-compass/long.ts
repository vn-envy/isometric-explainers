/* The long cut: 16:9 for YouTube, 4:40-5:20 (about 5 minutes), the SLOWER cut (pace profile 'long'). Chapters: the
 * journey (the hook, a first trip), a sun compass (steering by the Sun, the Sun moves), a clock (shifting the angle,
 * the clocks in the antennae, the paint test), following them (the tags, the forests); then a recap. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'The journey', beats: ['hook', 'newgen'] },
    { title: 'A sun compass', beats: ['sun', 'eyes', 'moves'] },
    { title: 'A clock', beats: ['clock', 'antenna', 'test'] },
    { title: 'Following them', beats: ['tags', 'arrive'] },
    { title: 'Recap', beats: ['r-sun', 'r-clock', 'r-arrive'] },
  ],
};
export default long;
