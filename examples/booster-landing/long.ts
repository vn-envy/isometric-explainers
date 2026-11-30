/* The long cut: 16:9 for YouTube, 4:40-5:20, the SLOWER cut: the hook, turning back, falling, the landing burn,
 * touchdown, and a recap that reopens each part. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'Coming home', beats: ['hook'] },
    { title: 'Turning back', beats: ['sep', 'flip', 'boost'] },
    { title: 'Falling', beats: ['falls', 'fins'] },
    { title: 'The landing burn', beats: ['burn', 'gimbal', 'hover'] },
    { title: 'Touchdown', beats: ['zero', 'touch'] },
    { title: 'Recap', beats: ['r-turn', 'r-fall', 'r-burn'] },
  ],
};
export default long;
