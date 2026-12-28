/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { loadLineProducerVisualImage, LINE_PRODUCER_PREVIEW_BACKGROUND } from '../editor/lineProducer/lineProducerVisualPreview.js';

describe('Line Producer visual preview image', () => {
  it('fills a neutral background before drawing, so transparent pixels are not black', async () => {
    const calls = [];
    const context = {
      fillStyle: '',
      fillRect(...args) { calls.push(['fill', this.fillStyle, ...args]); },
      drawImage() { calls.push(['draw']); },
    };
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const originalToDataURL = HTMLCanvasElement.prototype.toDataURL;
    const OriginalImage = globalThis.Image;
    HTMLCanvasElement.prototype.getContext = () => context;
    HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,ZmFrZQ==';
    globalThis.Image = class {
      set src(_value) {
        this.naturalWidth = 8;
        this.naturalHeight = 4;
        queueMicrotask(() => this.onload?.());
      }
    };
    try {
      const image = await loadLineProducerVisualImage({
        id: 'tex_alpha',
        kind: 'texture',
        name: 'output_003',
        folder: 'Project Content/Textures',
        path: 'Project Content/Textures/tex_alpha.png',
        asset: {
          id: 'tex_alpha',
          kind: 'texture',
          path: 'Project Content/Textures/tex_alpha.png',
        },
      });
      expect(image.dataUrl.startsWith('data:image/jpeg')).toBe(true);
      expect(image.width).toBe(8);
      expect(calls[0]).toEqual(['fill', LINE_PRODUCER_PREVIEW_BACKGROUND, 0, 0, 8, 4]);
      expect(calls[1]).toEqual(['draw']);
    } finally {
      HTMLCanvasElement.prototype.getContext = originalGetContext;
      HTMLCanvasElement.prototype.toDataURL = originalToDataURL;
      globalThis.Image = OriginalImage;
    }
  });
});
