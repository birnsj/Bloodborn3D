import { useCallback, useState } from 'react';

/**
 * Avatars action-bar owner. A selected Character starts on Prefab.
 * None (controller only) is always Controller.
 * @param {string | null} selectedId
 */
export function useAvatarsActiveDocument(selectedId) {
  const [state, setState] = useState(() => ({
    selectedId,
    document: selectedId ? 'prefab' : 'controller',
  }));
  if (state.selectedId !== selectedId) {
    setState({
      selectedId,
      document: selectedId ? 'prefab' : 'controller',
    });
  }
  const activeDocument = !selectedId
    ? 'controller'
    : (state.selectedId === selectedId ? state.document : 'prefab');

  const activatePrefab = useCallback(() => {
    setState((prev) => {
      if (!prev.selectedId || prev.document === 'prefab') return prev;
      return { ...prev, document: 'prefab' };
    });
  }, []);

  const activateController = useCallback(() => {
    setState((prev) => (
      prev.document === 'controller' ? prev : { ...prev, document: 'controller' }
    ));
  }, []);

  return { activeDocument, activatePrefab, activateController };
}

export function avatarsPrefabActive(character, activeDocument) {
  return Boolean(character) && activeDocument === 'prefab';
}
