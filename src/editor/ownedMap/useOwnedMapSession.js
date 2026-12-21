import { useEffect, useMemo, useState } from 'react';
import { createOwnedMapSession } from './ownedMapSession.js';

/** React binding for an isolated owned-map session. */
export function useOwnedMapSession({ allowSkyboxActor = false } = {}) {
  const session = useMemo(() => createOwnedMapSession({ allowSkyboxActor }), [allowSkyboxActor]);
  const [snap, setSnap] = useState(() => session.snapshot());
  useEffect(() => session.subscribe(() => setSnap(session.snapshot())), [session]);
  return { session, ...snap };
}
