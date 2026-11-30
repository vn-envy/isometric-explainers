/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, falling in, the
 * same speed out, Earth's motion, the bend adds it, the burn at the closest point, why there, towards Mars. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'Two probes', beats: ['hook'] },
    { title: 'Seen from Earth', beats: ['falls', 'same'] },
    { title: 'Seen from the Sun', beats: ['moving', 'adds'] },
    { title: 'The burn', beats: ['burn', 'oberth', 'aim'] },
  ],
  xDrop: [],
};
export default short;
