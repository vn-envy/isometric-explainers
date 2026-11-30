/* The short cut: 9:16 for Shorts, Reels, TikTok, X and LinkedIn, 2-3 minutes (2:00-2:50). The same world and the same
 * beats as the long cut, with their tighter captions (def.short), the short pace profile (12 characters a second,
 * quicker moves) and no chapter cards: a tighter story, not a sped-up copy. The hook is the headline over the turning
 * rotor from 0.25 s; it glides into the header at about 2.5 s and the first caption lands at about 4 s. Over X's 2:20
 * the X trim (cut x) drops the xDrop beats. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'Wind in', beats: ['site', 'air'] },
    { title: 'Lift', beats: ['lift'] },
    { title: 'Speed up', beats: ['shaft', 'gearbox'] },
    { title: 'Electricity', beats: ['gen', 'trafo'] },
    { title: 'To the grid', beats: ['tower'] },
    { title: 'Storms', beats: ['pitch'] },
  ],
  xDrop: ['shaft'],
};
export default short;
