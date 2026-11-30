/* The long cut: 16:9 for YouTube, 4:40-5:20 (about 5 minutes), the SLOWER cut (pace profile 'long'). Chapters: smog that
 * stays (the hook, a normal day, cooler higher up), a clear, calm night (heat lost, the cold layer and the lid, the
 * inversion), the trap (a puff rises, stops and spreads, the haze builds), morning (warm air eats in, the lid breaks);
 * then a recap. */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'Smog that stays', beats: ['hook', 'day', 'lapse'] },
    { title: 'A clear, calm night', beats: ['night', 'pool', 'flip'] },
    { title: 'The trap', beats: ['parcel', 'stop', 'build'] },
    { title: 'Morning', beats: ['lingers', 'sunrise', 'break'] },
    { title: 'Recap', beats: ['r-night', 'r-trap', 'r-morning'] },
  ],
};
export default long;
