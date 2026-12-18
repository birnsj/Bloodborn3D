/**
 * The standalone player and the Play popup always need physics at once, so they register Rapier as a static
 * import: its chunk is modulepreloaded in parallel with the entry exactly as before the editor made it lazy.
 * (Measured: a dynamic import here serialised the 1.7 MB gzip download behind the entry and slowed a throttled
 * cold start from 2.4 s to 6.9 s.) The editor does NOT import this file, so Rapier stays out of its first download.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import { provideRapier } from '../runtime/physics/rapierModule.js';

provideRapier(RAPIER);
