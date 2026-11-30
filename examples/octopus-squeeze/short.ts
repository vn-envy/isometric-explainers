/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, no skeleton, the
 * eye gap, probe, grip, squeeze, the narrower hole (arms first, then the body), and the real limit. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'An escape artist', beats: ['hook', 'boneless', 'eyes'] },
    { title: 'Three steps', beats: ['probe', 'shift', 'squeeze'] },
    { title: 'Four steps', beats: ['small', 'split'] },
    { title: 'The real limit', beats: ['limit'] },
  ],
  xDrop: [],
};
export default short;
