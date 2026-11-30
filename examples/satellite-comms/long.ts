/* The long cut: 16:9 for YouTube, about 5 minutes (4:40-5:20). SLOWER and deeper than the short cut (pace profile
 * 'long': 10 characters a second, longer holds and breaths, slow camera moves): six chapters with chapter cards and
 * YouTube chapter markers, the depth the short leaves out (why a satellite at all, the weaker edge of the footprint),
 * and a recap that reopens each part. The kit times every beat from its words: the cut reaches 5 minutes with 11 story
 * beats, slower, not by adding more.
 * Library beats not in this cut: ring, spread, focus (they did not fit a slower 5 minutes). */
import type { CutSpec } from '../../kit/src';
const long: CutSpec = {
  name: 'long', aspect: '16x9',
  chapters: [
    { title: 'Up and back down', beats: ['loop', 'why'] },
    { title: 'The orbit', beats: ['orbit'] },
    { title: 'The uplink', beats: ['uplink'] },
    { title: 'Inside the satellite', beats: ['catch', 'shift', 'power'] },
    { title: 'Down to you', beats: ['footprint', 'edge', 'aim'] },
    { title: 'The delay', beats: ['delay'] },
    { title: 'Recap', beats: ['r-up', 'r-chain', 'r-down'] },
  ],
};
export default long;
