/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, a normal day, the
 * night's cold layer and lid, the inversion, a puff stopping at the lid, the haze building, and the lid breaking. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'Smog that stays', beats: ['hook', 'day'] },
    { title: 'A clear, calm night', beats: ['night', 'pool', 'flip'] },
    { title: 'The trap', beats: ['stop', 'build'] },
    { title: 'Morning', beats: ['break'] },
  ],
  xDrop: [],
};
export default short;
