/**
 * Sync Characters pawn-preview ragdoll session props into the bootstrap apiRef.
 */

import { useEffect, useRef } from 'react';
import { ragdollSettingsKey } from '../meshy/previewRagdoll.js';

/**
 * @param {object} opts
 * @param {{ current: object|null }} opts.apiRef
 * @param {{ current: boolean }} opts.ragdollWantedRef
 * @param {{ current: object|null }} opts.pendingHitRef
 */
export function usePawnPreviewRagdollEffects({
  apiRef,
  ragdollWantedRef,
  pendingHitRef,
  ragdollActive,
  ragdollShowCollision,
  ragdollShowShotTrace,
  ragdollNavAim,
  ragdollJointEdit,
  selectedJointKey,
  ragdollEditorViewCanvas = null,
  ragdollEditorViewAngle = 'front',
  ragdollEditorShadeMode = 'textured',
  ragdollEditorShowFloor = true,
  ragdollSimulationSpeed,
  ragdollSettings,
  ragdollHitNonce,
  ragdollHitSettings,
  ragdollRestartNonce,
}) {
  useEffect(() => {
    apiRef.current?.setRagdoll?.(Boolean(ragdollActive));
  }, [apiRef, ragdollActive]);

  useEffect(() => {
    apiRef.current?.setRagdollHelpersVisible?.(Boolean(ragdollShowCollision));
  }, [apiRef, ragdollShowCollision]);

  useEffect(() => {
    apiRef.current?.setRagdollShotTraceVisible?.(Boolean(ragdollShowShotTrace));
  }, [apiRef, ragdollShowShotTrace]);

  useEffect(() => {
    apiRef.current?.setRagdollNavAim?.(Boolean(ragdollNavAim));
  }, [apiRef, ragdollNavAim]);

  useEffect(() => {
    apiRef.current?.setRagdollJointEdit?.(Boolean(ragdollJointEdit));
  }, [apiRef, ragdollJointEdit]);

  useEffect(() => {
    apiRef.current?.setSelectedJointKey?.(selectedJointKey || null);
  }, [apiRef, selectedJointKey]);

  useEffect(() => {
    apiRef.current?.setRagdollEditorViewCanvas?.(ragdollEditorViewCanvas || null);
  }, [apiRef, ragdollEditorViewCanvas]);

  useEffect(() => {
    apiRef.current?.setRagdollEditorViewAngle?.(ragdollEditorViewAngle || 'front');
  }, [apiRef, ragdollEditorViewAngle]);

  useEffect(() => {
    apiRef.current?.setRagdollEditorShadeMode?.(ragdollEditorShadeMode || 'textured');
  }, [apiRef, ragdollEditorShadeMode]);

  useEffect(() => {
    apiRef.current?.setRagdollEditorShowFloor?.(ragdollEditorShowFloor !== false);
  }, [apiRef, ragdollEditorShowFloor]);

  useEffect(() => {
    apiRef.current?.setRagdollSimulationSpeed?.(Number(ragdollSimulationSpeed) || 1);
  }, [apiRef, ragdollSimulationSpeed]);

  useEffect(() => {
    apiRef.current?.setRagdollSettleStillSeconds?.(
      Number(ragdollSettings?.settleStillSeconds) || 1,
    );
  }, [apiRef, ragdollSettings?.settleStillSeconds]);

  useEffect(() => {
    if (!ragdollHitNonce) return;
    pendingHitRef.current = ragdollHitSettings;
    apiRef.current?.applyRagdollHit?.(ragdollHitSettings);
  }, [apiRef, pendingHitRef, ragdollHitNonce, ragdollHitSettings]);

  const ragdollTuneKey = ragdollSettingsKey(ragdollSettings);
  const skipRagdollTuneRef = useRef(true);
  useEffect(() => {
    if (skipRagdollTuneRef.current) {
      skipRagdollTuneRef.current = false;
      return;
    }
    if (ragdollWantedRef.current) {
      apiRef.current?.rebuildRagdoll?.();
      return;
    }
    apiRef.current?.refreshStandingCollisionHelpers?.();
  }, [apiRef, ragdollWantedRef, ragdollTuneKey, ragdollRestartNonce]);
}
