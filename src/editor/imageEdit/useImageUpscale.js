import { useEffect, useMemo, useState } from 'react';
import { flattenFormProperties } from '../../providers/openart/openArtFormSchema.js';
import { fetchUpscaleStatus, upscalePictureFile } from '../../io/imageToolsClient.js';
import { openArtSendPictureForUpscale } from '../openart/openArtImageEdit.js';
import { MATCH_PICTURE, aspectOptionsFromProps } from '../openart/openArtRerender.js';
import { getOpenArtUiState, subscribeOpenArtUi } from '../openart/openArtUiStore.js';
import { editedFileName } from './imageEditRecipe.js';
import { canvasToFile, loadImage, renderFromOriented, resizeImage } from './imageEditRender.js';
import {
  NATIVE_UPSCALE,
  freeUpscaleBlockedReason,
  paidUpscaleNotice,
  upscaleDoneText,
} from './imageUpscale.js';

const HANDOFF_PENDING = 'Setting up OpenArt';

/** The upscaler's 4x picture shrunk to `scale` times `from`, so a 2x keeps the AI detail. */
async function shrinkUpscale(blob, from, scale) {
  const url = URL.createObjectURL(blob);
  try {
    const big = await loadImage(url);
    const canvas = resizeImage(big, Math.round(from.width * scale), Math.round(from.height * scale));
    return await canvasToFile(canvas, 'image/png', 'upscaled.png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Upscale for the Edit Image window.
 *
 * - Free: the picture as it looks now (crop, size and adjustments baked in) goes to the local
 *   Real-ESRGAN and the bigger PNG replaces the working picture (`onUpscaled`).
 * - Paid: the same picture is sent to OpenArt as the reference of an Image to image run, the
 *   OpenArt workspace opens, and the window closes (`onSentToOpenArt`). It never estimates or
 *   submits; the user still presses Estimate, then Generate… there.
 *
 * `out` is the output size `{ width, height }` of the current recipe.
 */
export function useImageUpscale({
  oriented, recipe, out, ready, source, onUpscaled, onSentToOpenArt, setMessage,
}) {
  const [upscaler, setUpscaler] = useState(null);
  const [scale, setScale] = useState(2);
  const [paidSize, setPaidSize] = useState('4K');
  const [paidAspect, setPaidAspect] = useState(MATCH_PICTURE);
  const [pending, setPending] = useState(null);
  const [openArt, setOpenArt] = useState(getOpenArtUiState);

  useEffect(() => subscribeOpenArtUi(setOpenArt), []);
  useEffect(() => {
    let live = true;
    fetchUpscaleStatus()
      .then((s) => { if (live) setUpscaler(s); })
      .catch((err) => { if (live) setUpscaler({ ok: false, error: err.message || String(err) }); });
    return () => { live = false; };
  }, []);

  const recheck = () => {
    fetchUpscaleStatus({ refresh: true })
      .then(setUpscaler)
      .catch((err) => setUpscaler({ ok: false, error: err.message || String(err) }));
  };

  // Aspect ratios the selected OpenArt model offers; a ratio a newly selected model lacks reads as Match picture.
  const aspectOptions = useMemo(
    () => aspectOptionsFromProps(flattenFormProperties(openArt.form?.jsonSchema)).options,
    [openArt.form],
  );
  const aspectValue = aspectOptions.includes(paidAspect) ? paidAspect : MATCH_PICTURE;

  const freeReason = ready
    ? freeUpscaleBlockedReason({ width: out?.width, height: out?.height, scale, upscaler })
    : 'Loading…';

  // The picture exactly as it looks now, as a PNG so nothing is lost on the way.
  const currentPictureFile = (fileName) => canvasToFile(renderFromOriented(oriented, recipe), 'image/png', fileName);

  const upscaleFree = async () => {
    if (!oriented || !out || pending || freeReason) return;
    setPending(`Upscaling ${scale}×`);
    setMessage({ ok: true, text: `Upscaling ${scale}× on this PC… large pictures can take a minute.` });
    try {
      let blob = await upscalePictureFile(await currentPictureFile('upscale-input.png'), NATIVE_UPSCALE);
      if (scale !== NATIVE_UPSCALE) blob = await shrinkUpscale(blob, out, scale);
      const url = URL.createObjectURL(blob);
      let img;
      try {
        img = await loadImage(url);
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
      onUpscaled({ img, url, scale });
      setMessage({
        ok: true,
        text: upscaleDoneText(scale, out, { width: img.naturalWidth, height: img.naturalHeight }),
      });
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not upscale the picture.' });
    } finally {
      setPending(null);
    }
  };

  const upscalePaid = async () => {
    if (!oriented || pending) return;
    setPending(HANDOFF_PENDING);
    setMessage({ ok: true, text: 'Setting up the OpenArt upscale… nothing is spent.' });
    try {
      const file = await currentPictureFile(editedFileName(source.fileName || source.name, 'image/png'));
      const { values, notes } = await openArtSendPictureForUpscale(file, paidSize, aspectValue);
      onSentToOpenArt(paidUpscaleNotice(values, notes));
    } catch (err) {
      setMessage({ ok: false, text: err?.message || 'Could not set up the OpenArt upscale.' });
    } finally {
      setPending(null);
    }
  };

  return {
    pending,
    /** The picture is on its way to OpenArt for the paid upscale. */
    handingOff: pending === HANDOFF_PENDING,
    upscaler,
    recheck,
    scale,
    setScale,
    freeReason,
    upscaleFree,
    paidSize,
    setPaidSize,
    paidAspect: aspectValue,
    setPaidAspect,
    aspectOptions,
    upscalePaid,
  };
}
