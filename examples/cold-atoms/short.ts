/* The short cut: 9:16, 2:00-2:50 (2:00-2:20 fits X too). A tighter story of the same world: the hook, the beams, the
 * photon kick, slowed from every side, evaporation in the light trap, the condensate, the cloud on the ground and in
 * orbit, and the temperature. */
import type { CutSpec } from '../../kit/src';
const short: CutSpec = {
  name: 'short', aspect: '9x16', shortText: true,
  chapters: [
    { title: 'A new cold record', beats: ['hook'] },
    { title: 'Slowed by light', beats: ['beams', 'kick', 'molasses'] },
    { title: 'Boiling off the fastest', beats: ['evap', 'bec'] },
    { title: 'Why space wins', beats: ['sag', 'float', 'read'] },
  ],
  xDrop: [],
};
export default short;
