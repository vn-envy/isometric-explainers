/* The long cut: 16:9 for YouTube, 4:40-5:20 (about 5 minutes), the SLOWER cut (pace profile 'long'). Chapters: two
 * probes (the hook, the twin passes), seen from Earth (falling in, the same speed out), seen from the Sun (Earth's
 * motion, the bend adds it, the planet pays, passing in front), the burn (at the closest point, why there, towards
 * Mars); then a recap. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'Two probes', beats: ['hook', 'twins'] },
    { title: 'Seen from Earth', beats: ['falls', 'same'] },
    { title: 'Seen from the Sun', beats: ['moving', 'adds', 'planet', 'brake'] },
    { title: 'The burn', beats: ['burn', 'oberth', 'aim'] },
    { title: 'Recap', beats: ['r-same', 'r-adds', 'r-burn'] },
  ],
};
export default long;
