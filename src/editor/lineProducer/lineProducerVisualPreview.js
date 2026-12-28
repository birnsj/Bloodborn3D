/**
 * Load one existing Line Producer preview and shrink it for a vision request.
 * Original images and thumbnails are not modified.
 */
import {
  LINE_PRODUCER_VISUAL_MAX_EDGE,
  fitLineProducerPreviewSize,
  lineProducerVisualPreview,
} from '../../assets/lineProducerVisual.js';

function canvasToJpegDataUrl(canvas) {
  return canvas.toDataURL('image/jpeg', 0.86);
}

/** JPEG has no alpha, so transparent pixels are filled instead of turning black. */
export const LINE_PRODUCER_PREVIEW_BACKGROUND = '#808080';

function loadHtmlImage(url, signal) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const onAbort = () => {
      image.src = '';
      reject(Object.assign(new Error('Cancelled'), { name: 'AbortError', code: 'ABORTED' }));
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    signal?.addEventListener?.('abort', onAbort, { once: true });
    image.onload = () => {
      signal?.removeEventListener?.('abort', onAbort);
      resolve(image);
    };
    image.onerror = () => {
      signal?.removeEventListener?.('abort', onAbort);
      reject(new Error('Could not load the asset preview.'));
    };
    image.src = url;
  });
}

/**
 * @returns {Promise<{ dataUrl: string, mime: string, width: number, height: number, url: string, source: string } | null>}
 */
export async function loadLineProducerVisualImage(row, {
  materialDefs = {},
  prefabDefs = {},
  registry = null,
  signal = null,
  maxEdge = LINE_PRODUCER_VISUAL_MAX_EDGE,
} = {}) {
  const preview = lineProducerVisualPreview(row, { materialDefs, prefabDefs, registry });
  if (!preview.ok) return null;
  const image = await loadHtmlImage(preview.url, signal);
  const size = fitLineProducerPreviewSize(image.naturalWidth || image.width, image.naturalHeight || image.height, maxEdge);
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    throw new Error('Could not prepare the asset preview.');
  }
  ctx.fillStyle = LINE_PRODUCER_PREVIEW_BACKGROUND;
  ctx.fillRect(0, 0, size.width, size.height);
  ctx.drawImage(image, 0, 0, size.width, size.height);
  const dataUrl = canvasToJpegDataUrl(canvas);
  canvas.width = 0;
  canvas.height = 0;
  image.src = '';
  if (!String(dataUrl).startsWith('data:image/')) {
    throw new Error('The asset preview was not a usable image.');
  }
  return {
    dataUrl,
    mime: 'image/jpeg',
    width: size.width,
    height: size.height,
    url: preview.url,
    source: preview.source,
  };
}
