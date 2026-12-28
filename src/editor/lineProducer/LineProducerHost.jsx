import { Suspense, lazy, memo, useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useLayout } from '../layout/LayoutContext.jsx';
import { survivingFolder } from './lineProducerApplyActions.js';
import { isLineProducerOpen, subscribeLineProducer } from './windowStore.js';

// Memoized so layout changes (splitter drags, tab switches) do not re-render the table.
const LineProducerWindow = memo(lazy(() => import('./LineProducerWindow.jsx')));

export function LineProducerHost() {
  const open = useSyncExternalStore(subscribeLineProducer, isLineProducerOpen, () => false);
  const { layout, patch } = useLayout();
  const layoutRef = useRef(layout);
  useLayoutEffect(() => { layoutRef.current = layout; });

  // Undo removes the folders Apply created; the Content Browser must not stay inside one.
  const leaveRemovedFolders = useCallback((removedFolders) => {
    const current = layoutRef.current?.contentFolder;
    if (!current) return;
    const next = survivingFolder(current, removedFolders);
    if (next !== current) patch({ contentFolder: next });
  }, [patch]);

  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <LineProducerWindow onFoldersRemoved={leaveRemovedFolders} />
    </Suspense>
  );
}
