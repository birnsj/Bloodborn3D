import { useCallback, useEffect, useRef } from 'react';
import {
  WEAPON_CLIP_NEW_DURATION,
  clipCopyAssetIds,
  cloneAnimationClipDoc,
  createWeaponRestClipTracks,
  deleteNodeKeysAtTime,
  keyframeTimesForNode,
  nodeHasKeyAtTime,
  recordNodePoseKeys,
  setClipDuration,
} from '../../animation/weaponClipKeys.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';
import { useAnimationClipDraft } from './useAnimationClipDraft.js';

/**
 * Motion Shop clip draft: New / Save / Record / Delete / Duration, plus Undo.
 * Disk writes happen on Save. Prefab rest poses and Player attach stay unchanged.
 */
export function useMotionShopClipAuthoring({
  loadedDoc,
  selectedPartId,
  poseApiRef,
  playhead,
  stagedWeapon,
  setPlaybackPlaying,
  setPlaybackDuration,
  seekTo,
  createAnimation,
  updateAnimation,
  setBusy,
  setError,
  alert,
  prompt,
  confirm,
  setAnimIndex,
  setDocState,
  setAnimationSelection,
  setPlayLibrary,
  resetTransport,
}) {
  const draft = useAnimationClipDraft(loadedDoc);
  const clipDoc = draft.draftDoc || loadedDoc;
  const dirtyRef = useRef(false);
  const saveRef = useRef(null);
  useEffect(() => {
    dirtyRef.current = draft.dirty;
  }, [draft.dirty]);

  const confirmDiscardClipDraft = useCallback(async (actionLabel = 'Continue') => {
    if (!dirtyRef.current) return true;
    return confirm(
      `This clip has unsaved key edits. ${actionLabel} and discard them?`,
      {
        title: 'Unsaved clip',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        tone: 'warning',
      },
    );
  }, [confirm]);

  const saveClipDraft = useCallback(async () => {
    const source = draft.draftDoc;
    if (!source?.id || !draft.dirty) return source;
    if (!Array.isArray(source.tracks) || !source.tracks.length) {
      await alert('A clip needs at least one track.');
      return null;
    }
    setBusy?.(true);
    try {
      const result = await updateAnimation({
        id: source.id,
        duration: source.duration,
        tracks: source.tracks,
      });
      const doc = result.animation;
      setAnimIndex?.(result.index || { animations: [] });
      setDocState?.({ key: doc.id, doc });
      draft.markSaved(doc);
      return doc;
    } catch (err) {
      setError?.(err.message || String(err));
      await alert(err.message || String(err));
      return null;
    } finally {
      setBusy?.(false);
    }
  }, [alert, draft, setAnimIndex, setBusy, setDocState, setError, updateAnimation]);
  useEffect(() => {
    saveRef.current = saveClipDraft;
  }, [saveClipDraft]);

  useEffect(() => registerUnsavedProbe(() => dirtyRef.current), []);
  useEffect(() => registerSaveAllModule({
    id: 'animation-clip-draft',
    label: 'Motion Shop clip',
    isDirty: () => dirtyRef.current,
    save: () => saveRef.current?.(),
  }), []);

  const recordKey = useCallback(async () => {
    if (!clipDoc?.id) {
      await alert('Create or select a clip first.');
      return;
    }
    if (!selectedPartId) {
      await alert('Select a weapon part first.');
      return;
    }
    setPlaybackPlaying?.(false);
    const pose = poseApiRef?.current?.captureSelectedPose?.();
    if (!pose) {
      await alert('Could not read the selected part pose.');
      return;
    }
    const recorded = recordNodePoseKeys(
      clipDoc.tracks,
      clipDoc.duration,
      selectedPartId,
      playhead,
      pose,
    );
    const next = cloneAnimationClipDoc(clipDoc);
    next.tracks = recorded.tracks;
    next.duration = recorded.duration;
    draft.commitDraft(next);
    setPlaybackDuration?.(Number(next.duration) || 0);
  }, [
    alert,
    clipDoc,
    draft,
    playhead,
    poseApiRef,
    selectedPartId,
    setPlaybackDuration,
    setPlaybackPlaying,
  ]);

  const deleteKey = useCallback(async () => {
    if (!clipDoc?.id || !selectedPartId) return;
    const deleted = deleteNodeKeysAtTime(
      clipDoc.tracks,
      clipDoc.duration,
      selectedPartId,
      playhead,
    );
    if (!deleted) {
      await alert('A clip needs at least one track.');
      return;
    }
    const next = cloneAnimationClipDoc(clipDoc);
    next.tracks = deleted.tracks;
    next.duration = deleted.duration;
    draft.commitDraft(next);
  }, [alert, clipDoc, draft, playhead, selectedPartId]);

  const changeDuration = useCallback((duration) => {
    if (!clipDoc?.id) return;
    const next = setClipDuration(clipDoc, duration);
    if (!next) return;
    draft.commitDraft(next);
    setPlaybackDuration?.(Number(next.duration) || 0);
    if (playhead > next.duration) seekTo?.(next.duration);
  }, [clipDoc, draft, playhead, seekTo, setPlaybackDuration]);

  const createWeaponClip = useCallback(async () => {
    if (!stagedWeapon) {
      await alert('Pick a Target weapon first.');
      return null;
    }
    if (!(await confirmDiscardClipDraft('Create a new clip'))) return null;
    const name = await prompt('Animation name', {
      title: 'New Weapon Clip',
      initialValue: `${stagedWeapon.name || 'Weapon'} clip`,
    });
    if (name == null || !String(name).trim()) return null;
    const tracks = createWeaponRestClipTracks(stagedWeapon);
    if (!tracks.length) {
      await alert('This weapon has no parts to key.');
      return null;
    }
    setBusy?.(true);
    try {
      const result = await createAnimation({
        name: String(name).trim(),
        duration: WEAPON_CLIP_NEW_DURATION,
        tracks,
        characterId: null,
        meshAssetId: null,
        source: {
          kind: 'authored',
          prompt: null,
          sourceClipName: stagedWeapon.id || null,
        },
      });
      const doc = result.animation;
      setAnimIndex?.(result.index || { animations: [] });
      setAnimationSelection?.(doc.id);
      setPlayLibrary?.(true);
      setDocState?.({ key: doc.id, doc });
      resetTransport?.(Number(doc.duration) || 0);
      return doc;
    } catch (err) {
      await alert(err.message || String(err));
      return null;
    } finally {
      setBusy?.(false);
    }
  }, [
    alert,
    confirmDiscardClipDraft,
    createAnimation,
    prompt,
    resetTransport,
    setAnimIndex,
    setAnimationSelection,
    setBusy,
    setDocState,
    setPlayLibrary,
    stagedWeapon,
  ]);

  const keyTimes = keyframeTimesForNode(clipDoc?.tracks, selectedPartId);
  const hasKeyAtPlayhead = nodeHasKeyAtTime(clipDoc?.tracks, selectedPartId, playhead);

  return {
    ...draft,
    clipDoc,
    clipCopyAssetIds,
    confirmDiscardClipDraft,
    saveClipDraft,
    recordKey,
    deleteKey,
    changeDuration,
    createWeaponClip,
    keyTimes,
    hasKeyAtPlayhead,
  };
}
