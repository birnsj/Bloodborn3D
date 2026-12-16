import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createCanvas,
  createImageItem,
  normalizeCanvas,
  normalizeSettings,
  setCanvasSettings,
} from '../core/canvasDoc.js';
import { SEND_TO_WHITEBOARD_LABEL } from '../editor/canvas/sendToWhiteboard.js';
import { imageAssetMenuItems } from '../editor/imageEdit/imageEditLaunch.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

describe('Send to Whiteboard + board settings', () => {
  it('persists tool in canvas settings', () => {
    let doc = createCanvas({ name: 'Board' });
    expect(doc.settings.tool).toBe('select');
    doc = setCanvasSettings(doc, { tool: 'pan' });
    expect(normalizeCanvas(doc).settings.tool).toBe('pan');
    expect(normalizeSettings({ tool: 'nope' }).tool).toBe('select');
  });

  it('stores texture and url image cards', () => {
    const tex = createImageItem({ textureAssetId: 'tex_1', title: 'Wall' });
    const url = createImageItem({ sourceUrl: '/api/preview.png', title: 'OpenArt' });
    const doc = normalizeCanvas(createCanvas({
      name: 'Board',
      items: [tex, url],
    }));
    expect(doc.items[0].textureAssetId).toBe('tex_1');
    expect(doc.items[1].sourceUrl).toBe('/api/preview.png');
  });

  it('wires Send to Whiteboard on Project Art, textures, and OpenArt menus', () => {
    expect(SEND_TO_WHITEBOARD_LABEL).toBe('Send to Whiteboard');
    expect(read('editor/projectArt/projectArtMenus.js')).toContain('send-whiteboard');
    expect(read('editor/projectArt/projectArtMenus.js')).toContain(SEND_TO_WHITEBOARD_LABEL);
    expect(read('editor/projectArt/panel/useProjectArtItemActions.js')).toContain('sendArtItemsToWhiteboard');
    expect(read('editor/openart/OpenArtResults.jsx')).toContain('sendUrlImageToWhiteboard');
    expect(read('editor/layout/AssetViewer.jsx')).toContain('useSendToWhiteboard');
    expect(read('editor/materials/MaterialDefinitionForm.jsx')).toContain('useSendToWhiteboard');
    expect(read('editor/canvas/useSendToWhiteboard.js')).toContain('urlMenuItem');
    const items = imageAssetMenuItems(
      { id: 't', kind: 'texture', name: 'Moss', path: 'Textures/t.jpg' },
      { onSendToWhiteboard: () => {} },
    );
    expect(items.some((it) => it.id === 'send-whiteboard')).toBe(true);
  });

  it('wires Send to Whiteboard on refs, trays, PBR drafts, and Image Editor Send', () => {
    const hook = 'useSendToWhiteboard';
    for (const rel of [
      'editor/meshy/MeshyControls.jsx',
      'editor/tripo/TripoControls.jsx',
      'editor/tripoMcp/TripoMcpControls.jsx',
      'editor/openart/controls/OpenArtReferenceField.jsx',
      'editor/openart/controls/OpenArtLibraryRefs.jsx',
      'editor/openart/controls/OpenArtTemplateSection.jsx',
      'editor/materials/PbrGeneratorPanel.jsx',
      'editor/projectArt/GenerationReferencesTray.jsx',
      'editor/imageEdit/useImageSend.js',
    ]) {
      expect(read(rel), rel).toContain(hook);
    }
    expect(read('editor/projectArt/projectArtMenus.js')).toMatch(
      /buildTrayThumbMenuItems[\s\S]*send-whiteboard/,
    );
    expect(read('editor/imageEdit/ImageEditSendSection.jsx')).toContain('sendToWhiteboard');
  });
});
