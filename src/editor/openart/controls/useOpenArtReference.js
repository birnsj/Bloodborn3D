import { useCallback, useEffect, useRef, useState } from 'react';
import {
  openArtStagingPreviewUrl,
  uploadOpenArtReference,
} from '../../../io/openArtClient.js';
import { openArtNeedsReference } from '../../../providers/openart/openArtModes.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
} from '../../projectArt/generationHandoff.js';
import {
  openArtSetMode,
  openArtSetReference,
  getOpenArtUiState,
} from '../openArtUiStore.js';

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

  const referencePreviewSrc = refPreviewUrl
    || (ui.referenceStagingId ? openArtStagingPreviewUrl(ui.referenceStagingId) : null)
    || (aiUi.generationOrigin?.croppedReference?.stagingId
      ? openArtStagingPreviewUrl(aiUi.generationOrigin.croppedReference.stagingId)
      : null);

  return {
    refInput,
    clearReference,
    onReferencePicked,
    onProjectArtItemsDropped,
    referencePreviewSrc,
  };
}
