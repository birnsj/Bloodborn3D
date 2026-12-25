import { Suspense, lazy, useSyncExternalStore } from 'react';
import { isModularPieceEditorOpen, subscribeModularPieceEditor } from './windowStore.js';

const ModularPieceWindow = lazy(() => import('./ModularPieceWindow.jsx'));

export function ModularPieceEditorHost() {
  const open = useSyncExternalStore(subscribeModularPieceEditor, isModularPieceEditorOpen, () => false);
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <ModularPieceWindow />
    </Suspense>
  );
}
