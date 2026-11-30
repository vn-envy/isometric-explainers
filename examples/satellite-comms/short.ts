/* The short cut: 9:16 for Shorts, Reels, TikTok, X and LinkedIn, 2-3 minutes. The same world and beats as the long cut
 * with their tighter captions, shorter moves and no chapter cards. If it runs past X's 2:20, the X trim (cut x) drops
 * the beats in xDrop and is exported as a third file. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'Up and down', beats: ['loop'] },
    { title: 'The orbit', beats: ['orbit'] },
    { title: 'The uplink', beats: ['uplink'] },
    { title: 'On board', beats: ['catch', 'shift', 'power'] },
    { title: 'Down to you', beats: ['footprint', 'aim'] },
    { title: 'The delay', beats: ['delay'] },
  ],
  xDrop: ['shift'],
};
export default short;
