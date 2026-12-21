import { useCallback, useEffect, useRef } from 'react';
import { GameRuntime } from '../../runtime/GameRuntime.js';
import { loadPreviewQuality } from '../renderQualityPrefs.js';

// Builds the GameRuntime for a canvas and keeps its asset resolver current. Moved verbatim out of
// EditorContext.jsx.
export function useRuntimeAttach({
  assetResolver,
  assetRevision,
  setMode,
  runtimeRef,
  worldRef,
  selectedRef,
  gridRef,
}) {
  const assetResolverRef = useRef(assetResolver);
  assetResolverRef.current = assetResolver;

  const attachCanvas = useCallback((canvas) => {
    if (!canvas) return null;
    if (runtimeRef.current) {
      runtimeRef.current.dispose();
    }
    const runtime = new GameRuntime({
      canvas,
      onModeChange: (m) => setMode(m),
    });
    runtime.resolveCharacter = async (id) => {
      const { getCharacter } = await import('../../io/charactersClient.js');
      const result = await getCharacter(id);
      return result?.character || null;
    };
    runtime.sceneView.resolveCharacter = runtime.resolveCharacter;
    runtime.resolveCharacterPrefab = async (prefabId) => {
      const { loadCharacterPrefabDoc } = await import('../../io/charactersClient.js');
      return loadCharacterPrefabDoc(prefabId);
    };
    runtime.resolveAnimation = async (id) => {
      const { getAnimation } = await import('../../io/animationsClient.js');
      const result = await getAnimation(id);
      return result?.animation || null;
    };
    runtime.resolveController = async (controllerIdOrAssetId) => {
      const { fetchControllerDefinition } = await import('../../io/assetFileApi.js');
      const { playControllerAssetId } = await import('../../assets/playControllerAssets.js');
      const { normalizePlayControllerId, normalizeControllerAssetId } = await import('../../core/worldPlay.js');
      // Accepts a custom/built-in asset id (controller_…) or a bare mode id (firstPerson).
      const assetId = normalizeControllerAssetId(controllerIdOrAssetId)
        || playControllerAssetId(normalizePlayControllerId(controllerIdOrAssetId));
      try {
        return await fetchControllerDefinition(assetId);
      } catch {
        return null;
      }
    };
    runtimeRef.current = runtime;
    runtime.setRenderQuality(loadPreviewQuality());
    runtime.setGridSize(gridRef.current);
    runtime.setAssetResolver(assetResolverRef.current);
    if (worldRef.current) {
      runtime.setWorld(worldRef.current);
      runtime.setSelection(selectedRef.current);
    }
    runtime.startEditLoop();
    return runtime;
  }, []);

  useEffect(() => {
    if (!runtimeRef.current) return;
    runtimeRef.current.setAssetResolver(assetResolver);
    // Refresh placed material instances when asset definitions change (Phase 2E.4).
    // Does not mark the level dirty — material assets are separate from level undo.
    if (assetRevision > 0 && worldRef.current) {
      runtimeRef.current.resyncWorld();
    }
  }, [assetResolver, assetRevision]);

  return { attachCanvas };
}
