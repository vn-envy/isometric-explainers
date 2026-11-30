/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, turning round,
 * the boostback, falling, the fins, the landing burn, why it cannot hover, zero speed at the ground. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'Coming home', beats: ['hook'] },
    { title: 'Turning back', beats: ['flip', 'boost'] },
    { title: 'Falling', beats: ['falls', 'fins'] },
    { title: 'The landing burn', beats: ['burn', 'hover', 'zero'] },
  ],
  xDrop: [],
};
export default short;
