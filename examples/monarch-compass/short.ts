/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, steering by the
 * Sun, the Sun moves, shifting the angle with the time, the clocks in the antennae, the tags and the forests. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'The journey', beats: ['hook'] },
    { title: 'A sun compass', beats: ['sun', 'moves'] },
    { title: 'A clock', beats: ['clock', 'antenna', 'test'] },
    { title: 'Following them', beats: ['tags', 'arrive'] },
  ],
  xDrop: [],
};
export default short;
