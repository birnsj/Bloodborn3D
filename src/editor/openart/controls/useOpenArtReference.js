import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  openArtStagingPreviewUrl,
  uploadOpenArtReference,
} from '../../../io/openArtClient.js';
import { openArtNeedsReference } from '../../../providers/openart/openArtModes.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
} from '../../projectArt/generationHandoff.js';
import { openProjectArtFloat } from '../../projectArt/projectArtFloatStore.js';
import {
  projectArtFullImageUrl,
  projectArtPreviewUrl,
} from '../../projectArt/projectArtStore.js';
import {
  openArtSetMode,
  openArtSetReference,
  getOpenArtUiState,
} from '../openArtUiStore.js';

/** Best Project Art URL for display / Select Region when a tray pin exists. */
function trayImageUrl(trayRefs, generationOrigin) {
  const sourceId = generationOrigin?.sourceItemId
    || generationOrigin?.croppedReference?.sourceItemId
    || null;
  const pinned = Array.isArray(trayRefs) ? trayRefs : [];
  const match = (sourceId && pinned.find((r) => r.id === sourceId)) || pinned[0] || null;
  if (!match) {
    const path = generationOrigin?.sourceRegion?.relativePath;
    if (path) return projectArtFullImageUrl(path) || projectArtPreviewUrl(path) || null;
    return null;
  }
  return projectArtFullImageUrl(match) || projectArtPreviewUrl(match.relativePath) || null;
}

/** Reference image for the OpenArt form: upload, preview URL lifecycle and clear. */
export function useOpenArtReference({ ui, aiUi, notify, setStatus }) {
  const refInput = useRef(null);

  const [refPreviewUrl, setRefPreviewUrl] = useState(null);

  useEffect(() => () => {
    if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
  }, [refPreviewUrl]);

  useEffect(() => {
    if (!ui.referenceFileName && refPreviewUrl) {
      URL.revokeObjectURL(refPreviewUrl);
      setRefPreviewUrl(null);
    }
  }, [ui.referenceFileName, refPreviewUrl]);

  const clearReference = useCallback(() => {
    if (refPreviewUrl) {
      URL.revokeObjectURL(refPreviewUrl);
      setRefPreviewUrl(null);
    }
    openArtSetReference({});
  }, [refPreviewUrl]);

  const onReferencePicked = useCallback(async (file) => {
    if (!file) return;
    try {
      setStatus('Uploading OpenArt reference…');
      const uploaded = await uploadOpenArtReference(file);
      if (refPreviewUrl) URL.revokeObjectURL(refPreviewUrl);
      setRefPreviewUrl(URL.createObjectURL(file));
      openArtSetReference({
        fileName: file.name,
        stagingPath: uploaded.absolutePath,
        stagingId: uploaded.stagingId || null,
      });
      if (!openArtNeedsReference(ui.mode)) {
        await openArtSetMode(ui.mode === 'text2video' ? 'image2video' : 'image2image');
      }
      setStatus(`Reference ready: ${file.name}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, refPreviewUrl, setStatus, ui.mode]);

  /** Project Art / Drive gallery drop → pin tray + stage OpenArt --image reference. */
  const onProjectArtItemsDropped = useCallback(async (items) => {
    if (!items?.length) return;
    setStatus('Preparing OpenArt reference…');
    addItemsAsGenerationReferences(items);
    const prompt = String(getOpenArtUiState()?.prompt || '').trim();
    const res = await sendProjectArtToGeneration({
      items,
      promptText: prompt,
    });
    if (res?.message) setStatus(res.message);
    else setStatus(`OpenArt reference: ${items[0].title || items[0].id}`);
  }, [setStatus]);

  const trayRefs = useMemo(
    () => aiUi.generationReferences || [],
    [aiUi.generationReferences],
  );
  const projectArtSrc = useMemo(
    () => trayImageUrl(trayRefs, aiUi.generationOrigin),
    [trayRefs, aiUi.generationOrigin],
  );

  // Prefer local blob / Project Art URLs for the stage + float so Select Region
  // still works when the OpenArt staging-file preview is missing or stale.
  const referencePreviewSrc = refPreviewUrl
    || ((ui.referenceFileName || ui.referenceStagingPath) && projectArtSrc)
    || (ui.referenceStagingId ? openArtStagingPreviewUrl(ui.referenceStagingId) : null)
    || (aiUi.generationOrigin?.croppedReference?.stagingId
      ? openArtStagingPreviewUrl(aiUi.generationOrigin.croppedReference.stagingId)
      : null)
    || projectArtSrc;

  /** Floating preview with Select Region (same chrome as Project Art / Meshy). */
  const onOpenReferencePreview = useCallback((armRegion = false) => {
    if (!referencePreviewSrc) return;
    const trayItem = trayRefs[0] || null;
    openProjectArtFloat({
      id: trayItem?.id
        || ui.referenceStagingId
        || `openart-ref:${ui.referenceFileName || 'reference'}`,
      title: trayItem?.title || ui.referenceFileName || 'OpenArt reference',
      relativePath: trayItem?.relativePath || null,
      imageUrl: referencePreviewSrc,
    }, { armRegion: Boolean(armRegion) });
  }, [referencePreviewSrc, trayRefs, ui.referenceFileName, ui.referenceStagingId]);

  return {
    refInput,
    clearReference,
    onReferencePicked,
    onProjectArtItemsDropped,
    onOpenReferencePreview,
    referencePreviewSrc,
  };
}
