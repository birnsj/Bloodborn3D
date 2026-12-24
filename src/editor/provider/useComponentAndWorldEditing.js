// Part of EditorProvider, grouped by concern. Called once from EditorContext.jsx.
import { useCallback } from 'react';
import { AddActorsCommand, CompositeCommand, SetLightPropertiesCommand, SetEnvironmentPropertiesCommand, SetPrimitiveMeshPropertiesCommand, SetPlayerSpawnPropertiesCommand, SetParticleEmitterPropertiesCommand, SetNpcCharacterPropertiesCommand, SetWorldPostProcessingCommand, SetWorldSceneCommand, SetWorldAmbientCommand, SetWorldRendererCommand, SetWorldPlayCommand } from '../history/commands.js';
import { normalizePrimitiveMeshFields, validatePrimitiveAllocation } from '../../components/PrimitiveMeshComponent.js';
import { migrateLegacyWorldAmbient, normalizeWorldAmbient, normalizeWorldScene, normalizeWorldFog, normalizeWorldRenderer, mergeWorldPlay, normalizeWorldPlay } from '../../core/World.js';
import { mergePostProcessing, normalizePostProcessing, resetAllPostProcessing, resetEffectInPostProcessing } from '../../runtime/postprocessing/postProcessingState.js';
import { commitSelectedComponentGesture, commitWorldFieldGesture, updateSelectedComponentProperties, updateWorldField } from '../propertyEditing.js';
import {
  buildStarterLightingRigActors,
  starterSkyScenePatch,
  worldHasLightingRig,
} from '../starterLightingRig.js';

export function useComponentAndWorldEditing({
  autoCapturePrefabOverrides,
  bump,
  executeCommand,
  isEditorActorLocked,
  mode,
  recordCommand,
  runtimeRef,
  selectedRef,
  setStatus,
  world,
  worldRef,
}) {
const rebuildSelectedActorVisual = useCallback((actor, currentWorld) => {
    runtimeRef.current?.sceneView?.rebuildActorVisual?.(actor, currentWorld);
  }, []);

  const updateSelectedLight = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'Light',
      partial,
      options: { ...options, label: options.label || 'Edit light' },
      CommandClass: SetLightPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit light: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  const updateSelectedPlayerSpawn = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'PlayerSpawn',
      partial,
      options: { ...options, label: options.label || 'Edit player spawn' },
      CommandClass: SetPlayerSpawnPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit player spawn: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  const updateSelectedParticleEmitter = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'ParticleEmitter',
      partial,
      options: { ...options, label: options.label || 'Edit particle emitter' },
      CommandClass: SetParticleEmitterPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit particle emitter: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  const updateSelectedNpcCharacter = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'NpcCharacter',
      partial,
      options: { ...options, label: options.label || 'Edit NPC character' },
      CommandClass: SetNpcCharacterPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit NPC character: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  /**
   * After a live (non-undoable) light scrub, record one undo entry from
   * `beforeSnapshot` → current light fields without re-applying.
   */
  const commitLightGesture = useCallback((beforeSnapshot, label = 'Edit light') => {
    commitSelectedComponentGesture({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'Light',
      beforeSnapshot,
      label,
      CommandClass: SetLightPropertiesCommand,
      recordCommand,
      autoCapturePrefabOverrides,
    });
  }, [world, mode, recordCommand, autoCapturePrefabOverrides]);

  const updateSelectedEnvironment = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'Environment',
      partial,
      options: { ...options, label: options.label || 'Edit environment' },
      CommandClass: SetEnvironmentPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit environment: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  const commitEnvironmentGesture = useCallback((beforeSnapshot, label = 'Edit environment') => {
    commitSelectedComponentGesture({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'Environment',
      beforeSnapshot,
      label,
      CommandClass: SetEnvironmentPropertiesCommand,
      recordCommand,
      autoCapturePrefabOverrides,
    });
  }, [world, mode, recordCommand, autoCapturePrefabOverrides]);

  const updateSelectedPrimitiveMesh = useCallback((partial, options = {}) => {
    updateSelectedComponentProperties({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'PrimitiveMesh',
      partial,
      options: { ...options, label: options.label || 'Edit primitive' },
      CommandClass: SetPrimitiveMeshPropertiesCommand,
      isEditorActorLocked,
      setStatus,
      lockedMessage: 'Cannot edit primitive: actor or authoring layer is locked.',
      executeCommand,
      autoCapturePrefabOverrides,
      rebuildActorVisual: rebuildSelectedActorVisual,
      bump,
      validate: (comp, nextPartial) => validatePrimitiveAllocation(
        normalizePrimitiveMeshFields({ ...comp, ...nextPartial }),
      ),
    });
  }, [world, mode, isEditorActorLocked, setStatus, executeCommand, autoCapturePrefabOverrides, rebuildSelectedActorVisual, bump]);

  const commitPrimitiveMeshGesture = useCallback((beforeSnapshot, label = 'Edit primitive') => {
    commitSelectedComponentGesture({
      world,
      mode,
      selectedIds: selectedRef.current,
      componentType: 'PrimitiveMesh',
      beforeSnapshot,
      label,
      CommandClass: SetPrimitiveMeshPropertiesCommand,
      recordCommand,
      autoCapturePrefabOverrides,
      validate: (comp) => validatePrimitiveAllocation(normalizePrimitiveMeshFields({ ...comp })),
    });
  }, [world, mode, recordCommand, autoCapturePrefabOverrides]);

  /**
   * Level-authored scene fill (World Settings). Not an actor light.
   * @param {object} partial
   * @param {{ undoable?: boolean, replace?: boolean, label?: string }} [options]
   *   undoable defaults true; set false while scrubbing, then commitWorldAmbientGesture.
   */
  const updateWorldAmbient = useCallback((partial, options = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const {
      undoable = true,
      replace = false,
      label = 'Edit world ambient',
    } = options;
    // Promote legacy AmbientLight-scale defaults once, then apply the edit.
    const base = migrateLegacyWorldAmbient(current.ambient);
    const after = replace
      ? normalizeWorldAmbient(partial)
      : normalizeWorldAmbient({
        ...base,
        ...partial,
      });
    const onApply = (ambient) => {
      runtimeRef.current?.sceneView?.applyWorldAmbient?.(ambient);
    };
    updateWorldField({
      world: current,
      mode,
      field: 'ambient',
      before: normalizeWorldAmbient(base),
      after,
      options: { undoable, label },
      CommandClass: SetWorldAmbientCommand,
      executeCommand,
      onApply,
      bump,
    });
  }, [mode, bump, executeCommand]);

  /**
   * After a live (non-undoable) ambient scrub/type session, record one undo step
   * from `beforeSnapshot` → current ambient without re-applying.
   */
  const commitWorldAmbientGesture = useCallback((beforeSnapshot, label = 'Edit world ambient') => {
    const current = worldRef.current;
    commitWorldFieldGesture({
      world: current,
      mode,
      before: beforeSnapshot,
      after: current?.ambient,
      label,
      CommandClass: SetWorldAmbientCommand,
      recordCommand,
      onApply: (ambient) => {
        runtimeRef.current?.sceneView?.applyWorldAmbient?.(ambient);
      },
      normalize: normalizeWorldAmbient,
    });
  }, [mode, recordCommand]);

  /** Level-authored Three.js Scene look (background + fog + environment). */
  const updateWorldScene = useCallback((partial, options = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const {
      undoable = true,
      replace = false,
      label = 'Edit world scene',
    } = options;
    const base = normalizeWorldScene(current.scene);
    const after = replace
      ? normalizeWorldScene(partial)
      : normalizeWorldScene({
        ...base,
        ...partial,
        fog: normalizeWorldFog({
          ...base.fog,
          ...(partial?.fog && typeof partial.fog === 'object' ? partial.fog : {}),
        }),
        sky: {
          ...base.sky,
          ...(partial?.sky && typeof partial.sky === 'object' ? partial.sky : {}),
        },
        groundedSkybox: {
          ...base.groundedSkybox,
          ...(partial?.groundedSkybox && typeof partial.groundedSkybox === 'object'
            ? partial.groundedSkybox
            : {}),
        },
        backgroundRotation: {
          ...base.backgroundRotation,
          ...(partial?.backgroundRotation && typeof partial.backgroundRotation === 'object'
            ? partial.backgroundRotation
            : {}),
        },
        environmentRotation: {
          ...base.environmentRotation,
          ...(partial?.environmentRotation && typeof partial.environmentRotation === 'object'
            ? partial.environmentRotation
            : {}),
        },
      });

    const onApply = (scene) => {
      runtimeRef.current?.sceneView?.applyWorldScene?.(scene);
    };

    updateWorldField({
      world: current,
      mode,
      field: 'scene',
      before: base,
      after,
      options: { undoable, label },
      CommandClass: SetWorldSceneCommand,
      executeCommand,
      onApply,
      bump,
    });
  }, [mode, bump, executeCommand]);

  /**
   * After a live (non-undoable) scrub/type session, record one undo step from
   * `beforeSnapshot` → current scene without re-applying.
   */
  const commitWorldSceneGesture = useCallback((beforeSnapshot, label = 'Edit world scene') => {
    const current = worldRef.current;
    commitWorldFieldGesture({
      world: current,
      mode,
      before: beforeSnapshot,
      after: current?.scene,
      label,
      CommandClass: SetWorldSceneCommand,
      recordCommand,
      onApply: (scene) => {
        runtimeRef.current?.sceneView?.applyWorldScene?.(scene);
      },
      normalize: normalizeWorldScene,
    });
  }, [mode, recordCommand]);

  /** Level-authored WebGLRenderer look (tone mapping + shadows). */
  const updateWorldRenderer = useCallback((partial, options = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const {
      undoable = true,
      replace = false,
      label = 'Edit world renderer',
    } = options;
    const before = normalizeWorldRenderer(current.renderer);
    const after = replace
      ? normalizeWorldRenderer(partial)
      : normalizeWorldRenderer({
        ...before,
        ...partial,
      });
    const onApply = (renderer) => {
      runtimeRef.current?.sceneView?.applyWorldRenderer?.(renderer);
    };
    updateWorldField({
      world: current,
      mode,
      field: 'renderer',
      before,
      after,
      options: { undoable, label },
      CommandClass: SetWorldRendererCommand,
      executeCommand,
      onApply,
      bump,
    });
  }, [mode, bump, executeCommand]);

  const commitWorldRendererGesture = useCallback((beforeSnapshot, label = 'Edit world renderer') => {
    const current = worldRef.current;
    commitWorldFieldGesture({
      world: current,
      mode,
      before: beforeSnapshot,
      after: current?.renderer,
      label,
      CommandClass: SetWorldRendererCommand,
      recordCommand,
      onApply: (renderer) => {
        runtimeRef.current?.sceneView?.applyWorldRenderer?.(renderer);
      },
      normalize: normalizeWorldRenderer,
    });
  }, [mode, recordCommand]);

  /** Level-authored Play controller + camera (World Settings → Play / Camera). */
  const commitWorldPlayGesture = useCallback((beforeSnapshot, label = 'Edit play camera') => {
    const current = worldRef.current;
    commitWorldFieldGesture({
      world: current,
      mode,
      before: beforeSnapshot,
      after: current?.play,
      label,
      CommandClass: SetWorldPlayCommand,
      recordCommand,
      onApply: null,
      normalize: normalizeWorldPlay,
    });
  }, [mode, recordCommand]);

  const updateWorldPlay = useCallback((partial, options = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const {
      undoable = true,
      replace = false,
      label = 'Edit play camera',
    } = options;
    const before = normalizeWorldPlay(current.play);
    const after = replace
      ? normalizeWorldPlay(partial)
      : mergeWorldPlay(before, partial);
    updateWorldField({
      world: current,
      mode,
      field: 'play',
      before,
      after,
      options: { undoable, label },
      CommandClass: SetWorldPlayCommand,
      executeCommand,
      onApply: null,
      bump,
    });
  }, [mode, bump, executeCommand]);

  const applyPostProcessingToView = useCallback((settings) => {
    runtimeRef.current?.sceneView?.applyPostProcessing?.(settings);
  }, []);

  /**
   * Map-authored post-processing.
   * @param {object} partial merge patch (or full replace when replace=true)
   * @param {{ undoable?: boolean, replace?: boolean, label?: string }} [options]
   *   undoable defaults true; set false while scrubbing, then commit with undoable true.
   */
  const updateWorldPostProcessing = useCallback((partial, options = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const {
      undoable = true,
      replace = false,
      label = 'Edit post-processing',
    } = options;
    const before = normalizePostProcessing(current.postProcessing);
    const after = replace
      ? normalizePostProcessing(partial)
      : mergePostProcessing(before, partial);

    if (undoable) {
      executeCommand(
        new SetWorldPostProcessingCommand({
          world: current,
          before,
          after,
          label,
          onApply: applyPostProcessingToView,
        }),
      );
      bump();
      return;
    }

    current.postProcessing = after;
    applyPostProcessingToView(after);
    bump();
  }, [mode, executeCommand, applyPostProcessingToView, bump]);

  const commitWorldPostProcessingGesture = useCallback((beforeSnapshot, label = 'Edit post-processing') => {
    const current = worldRef.current;
    commitWorldFieldGesture({
      world: current,
      mode,
      before: beforeSnapshot,
      after: current?.postProcessing,
      label,
      CommandClass: SetWorldPostProcessingCommand,
      recordCommand,
      onApply: applyPostProcessingToView,
      normalize: normalizePostProcessing,
    });
  }, [mode, recordCommand, applyPostProcessingToView]);

  const resetWorldPostProcessingEffect = useCallback((effectId) => {
    const current = worldRef.current;
    if (!current || mode === 'play') return;
    updateWorldPostProcessing(
      resetEffectInPostProcessing(current.postProcessing, effectId),
      { replace: true, label: `Reset ${effectId}` },
    );
  }, [mode, updateWorldPostProcessing]);

  const resetWorldPostProcessingAll = useCallback(() => {
    if (!worldRef.current || mode === 'play') return;
    updateWorldPostProcessing(resetAllPostProcessing(), {
      replace: true,
      label: 'Reset post-processing',
    });
  }, [mode, updateWorldPostProcessing]);

  /**
   * Insert starter Lighting Rig folder + lights and procedural sky (undoable).
   * Caller should confirm and check worldHasLightingRig first.
   */
  const addStarterLightingRig = useCallback(({ gridSize = 25 } = {}) => {
    const current = worldRef.current;
    if (!current || mode === 'play') return null;
    if (worldHasLightingRig(current)) return null;

    const { before, after } = starterSkyScenePatch(current);
    const { folder, lights } = buildStarterLightingRigActors(current, { gridSize });
    const actorsJson = [folder, ...lights].map((a) => a.toJSON());

    executeCommand(
      new CompositeCommand({
        label: 'Add lighting rig',
        commands: [
          new SetWorldSceneCommand({
            world: current,
            before,
            after,
            label: 'Set starter sky',
            onApply: (scene) => {
              runtimeRef.current?.sceneView?.applyWorldScene?.(scene);
            },
          }),
          new AddActorsCommand({
            world: current,
            actorsJson,
            label: 'Add lighting rig actors',
          }),
        ],
      }),
      { selectIds: [folder.id], resync: true },
    );
    return folder;
  }, [mode, executeCommand, runtimeRef, worldRef]);

  return {
    addStarterLightingRig,
    commitEnvironmentGesture,
    commitLightGesture,
    commitPrimitiveMeshGesture,
    commitWorldAmbientGesture,
    commitWorldRendererGesture,
    commitWorldSceneGesture,
    commitWorldPlayGesture,
    commitWorldPostProcessingGesture,
    rebuildSelectedActorVisual,
    resetWorldPostProcessingAll,
    resetWorldPostProcessingEffect,
    updateSelectedEnvironment,
    updateSelectedLight,
    updateSelectedParticleEmitter,
    updateSelectedNpcCharacter,
    updateSelectedPlayerSpawn,
    updateSelectedPrimitiveMesh,
    updateWorldAmbient,
    updateWorldPlay,
    updateWorldPostProcessing,
    updateWorldRenderer,
    updateWorldScene,
  };
}
