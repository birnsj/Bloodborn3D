import { useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import { openArtSendPictureAsReference } from '../openart/openArtImageEdit.js';
import { useOpenSkyboxEditor } from '../skybox/useOpenSkyboxEditor.js';
import { editedDisplayName, editedFileName } from './imageEditRecipe.js';
import { canvasToFile, renderFromOriented } from './imageEditRender.js';
import { sendPictureFileToSkyWorks } from './sendPictureToSkyWorks.js';

/**
 * "Send to" for the Image Editor window: the picture as it looks now (crop, size and adjustments
 * baked in) goes to Asset Generation (OpenArt, as the Image to image reference), Meshy / Tripo
 * (Image-to-3D reference), Whiteboard, or Sky Works (2:1 sky image and a new sky). Staging
 * handoffs only open the other workspace; neither estimates nor generates, so nothing is spent.
 * Unlike saving, an unedited picture can be sent.
 *
 * `onSent(text)` runs after a successful handoff (the window has done its job).
 */
export function useImageSend({ oriented, recipe, source, promptText = '', onSent, setMessage }) {
  const [pending, setPending] = useState(null);
  const { sendUrl } = useSendToWhiteboard();
  const { importTexture, updateTextureMeta, createNewSkybox } = useAssetBrowser();
  const openSkyboxEditor = useOpenSkyboxEditor();

  const run = async (label, send, { spentNote = true } = {}) => {
    if (!oriented || pending) return;
    setPending(label);
    setMessage({ ok: true, text: spentNote ? `${label}… nothing is spent.` : `${label}…` });
    try {
      const file = await canvasToFile(
        renderFromOriented(oriented, recipe),
        'image/png',
        editedFileName(source.fileName || source.name, 'image/png'),
      );
      const text = await send(file);
      onSent(text);
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not send the picture.' });
    } finally {
      setPending(null);
    }
  };

  const sendToGeneration = () => run('Sending to OpenArt', async (file) => {
    // Select Region / Crop → same Generation region handoff as Project Art (Wall Texture + region chrome).
    if (recipe?.crop) {
      const { sendEditedPictureRegionToGeneration } = await import('../projectArt/generationHandoff.js');
      const res = await sendEditedPictureRegionToGeneration({
        file,
        source,
        crop: recipe.crop,
        naturalWidth: oriented?.width || 0,
        naturalHeight: oriented?.height || 0,
      });
      return res.message
        || 'Cropped region staged for OpenArt — estimate before spending';
    }
    const handed = String(promptText || '').trim();
    await openArtSendPictureAsReference(file, handed);
    return handed
      ? 'Sent to OpenArt as the Image to image reference with the Image Works prompt — Estimate before spending'
      : 'Sent to OpenArt as the Image to image reference: add a prompt, then Estimate before spending';
  });

  const sendToMeshy = () => run('Sending to Meshy', async (file) => {
    // Loaded on demand: the handoff module pulls in the whole Project Art / Meshy graph.
    const { sendPictureFileToMeshy } = await import('../projectArt/generationHandoff.js');
    const title = editedDisplayName(source.name);
    const res = await sendPictureFileToMeshy({
      file,
      title,
      folderPath: source.origin === 'projectArt' ? source.folder || '' : '',
      provenance: { origin: 'image-editor', imageOrigin: source.origin || null, sourceName: source.name || null },
      promptText,
    });
    return res.message;
  });

  const sendToTripo = () => run('Sending to Tripo', async (file) => {
    const { sendPictureFileToTripo } = await import('../projectArt/generationHandoff.js');
    const title = editedDisplayName(source.name);
    const res = await sendPictureFileToTripo({
      file,
      title,
      folderPath: source.origin === 'projectArt' ? source.folder || '' : '',
      provenance: { origin: 'image-editor', imageOrigin: source.origin || null, sourceName: source.name || null },
      promptText,
    });
    return res.message;
  });

  const sendToWhiteboard = () => run('Sending to Whiteboard', async (file) => {
    const title = editedDisplayName(source.name) || 'Edited image';
    // Keep the object URL for the board card; do not revoke (session-lived URL cards).
    const url = URL.createObjectURL(file);
    const res = await sendUrl(url, title);
    return res?.message || 'Sent to Whiteboard';
  });

  const sendToSkyWorks = () => run('Converting for Sky Works', async (file) => {
    const title = String(source.name || 'Image').trim() || 'Image';
    const res = await sendPictureFileToSkyWorks({
      file,
      title,
      importTexture,
      updateTextureMeta,
      createNewSkybox,
      openSkyboxEditor,
      sourceAssetId: source.origin === 'texture' ? source.assetId || null : null,
    });
    return res.message;
  }, { spentNote: false });

  return {
    pending, sendToGeneration, sendToMeshy, sendToTripo, sendToWhiteboard, sendToSkyWorks,
  };
}
