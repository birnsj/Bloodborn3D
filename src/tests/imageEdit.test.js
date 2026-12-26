import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CROP_PRESETS,
  DEFAULT_RECIPE,
  MAX_OUTPUT_EDGE,
  applyAdjustments,
  cropPixels,
  cropToAspect,
  croppedSize,
  editedDisplayName,
  editedFileName,
  fitInside,
  flipRecipe,
  isEditableImageName,
  isIdentityRecipe,
  mimeFromFileName,
  normalizeRecipe,
  orientedSize,
  outputMimeFor,
  outputSize,
  outputTooLarge,
  resizeKeepingAspect,
  rotateRecipe,
} from '../editor/imageEdit/imageEditRecipe.js';
import { moveCrop, resizeCrop } from '../editor/imageEdit/cropGeometry.js';
import { DEFAULT_IMAGE_EDIT_TEXTURE_ID } from '../editor/assets/defaultPreviewAssets.js';
import {
  EDIT_IMAGE_LABEL,
  ensureImageEditSource,
  imageAssetMenuItems,
  imageSourceFromAsset,
  imageSourceFromDefaultEngineTexture,
  imageSourceFromOpenArt,
  imageSourceFromProjectArt,
} from '../editor/imageEdit/imageEditLaunch.js';
import { closeImageEdit, getImageEditState, openImageEdit } from '../editor/imageEdit/imageEditStore.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('Edit Image recipe', () => {
  it('the default recipe is a no-op and normalizing keeps it one', () => {
    expect(isIdentityRecipe(DEFAULT_RECIPE)).toBe(true);
    expect(isIdentityRecipe(undefined)).toBe(true);
    expect(normalizeRecipe(DEFAULT_RECIPE)).toEqual(DEFAULT_RECIPE);
  });

  it('normalizes rotation to quarter turns and clamps adjustments', () => {
    expect(normalizeRecipe({ rotate: -90 }).rotate).toBe(270);
    expect(normalizeRecipe({ rotate: 450 }).rotate).toBe(90);
    expect(normalizeRecipe({ rotate: 44 }).rotate).toBe(0);
    const r = normalizeRecipe({ brightness: 500, contrast: -500, saturation: 'x' });
    expect([r.brightness, r.contrast, r.saturation]).toEqual([100, -100, 0]);
  });

  it('treats a crop covering everything as no crop, and keeps a crop inside the image', () => {
    expect(normalizeRecipe({ crop: { x: 0, y: 0, w: 1, h: 1 } }).crop).toBeNull();
    const c = normalizeRecipe({ crop: { x: 0.8, y: 0.9, w: 0.5, h: 0.5 } }).crop;
    expect(c.x + c.w).toBeLessThanOrEqual(1);
    expect(c.y + c.h).toBeLessThanOrEqual(1);
  });

  it('a quarter turn swaps the sides', () => {
    expect(orientedSize(400, 200, 90)).toEqual({ width: 200, height: 400 });
    expect(orientedSize(400, 200, 180)).toEqual({ width: 400, height: 200 });
    expect(orientedSize(400, 200, 270)).toEqual({ width: 200, height: 400 });
  });

  it('crop pixels are whole numbers inside the image and never empty', () => {
    expect(cropPixels(1000, 500, null)).toEqual({ x: 0, y: 0, w: 1000, h: 500 });
    expect(cropPixels(1000, 500, { x: 0.25, y: 0.5, w: 0.5, h: 0.5 })).toEqual({ x: 250, y: 250, w: 500, h: 250 });
    const tiny = cropPixels(10, 10, { x: 0.99, y: 0.99, w: 0.02, h: 0.02 });
    expect(tiny.w).toBeGreaterThanOrEqual(1);
    expect(tiny.x + tiny.w).toBeLessThanOrEqual(10);
  });

  it('output size follows orient, then crop, then resize', () => {
    expect(outputSize(400, 200, DEFAULT_RECIPE)).toEqual({ width: 400, height: 200 });
    expect(outputSize(400, 200, { rotate: 90 })).toEqual({ width: 200, height: 400 });
    expect(croppedSize(400, 200, { crop: { x: 0, y: 0, w: 0.5, h: 0.5 } })).toEqual({ width: 200, height: 100 });
    expect(outputSize(400, 200, { crop: { x: 0, y: 0, w: 0.5, h: 0.5 }, resize: { width: 64, height: 32 } }))
      .toEqual({ width: 64, height: 32 });
  });

  it('resize keeps proportions when only one side is given', () => {
    expect(resizeKeepingAspect({ width: 400, height: 200 }, { width: 100 })).toEqual({ width: 100, height: 50 });
    expect(resizeKeepingAspect({ width: 400, height: 200 }, { height: 100 })).toEqual({ width: 200, height: 100 });
  });

  it('refuses outputs the browser cannot draw', () => {
    expect(outputTooLarge({ width: MAX_OUTPUT_EDGE + 1, height: 10 })).toBe(true);
    expect(outputTooLarge({ width: 4096, height: 4096 })).toBe(false);
    expect(normalizeRecipe({ resize: { width: 99999, height: 10 } }).resize.width).toBe(MAX_OUTPUT_EDGE);
  });

  it('rotating or flipping drops the crop and size, which belonged to the old orientation', () => {
    const edited = normalizeRecipe({ crop: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, resize: { width: 10, height: 10 }, brightness: 20 });
    const rotated = rotateRecipe(edited, 1);
    expect(rotated.rotate).toBe(90);
    expect(rotated.crop).toBeNull();
    expect(rotated.resize).toBeNull();
    expect(rotated.brightness).toBe(20);
    expect(rotateRecipe(DEFAULT_RECIPE, -1).rotate).toBe(270);
    expect(flipRecipe(edited, 'h').crop).toBeNull();
  });

  it('flips as the user sees it, even after a quarter turn', () => {
    expect(flipRecipe(DEFAULT_RECIPE, 'h')).toMatchObject({ flipH: true, flipV: false });
    expect(flipRecipe(DEFAULT_RECIPE, 'v')).toMatchObject({ flipH: false, flipV: true });
    const turned = rotateRecipe(DEFAULT_RECIPE, 1);
    // The recipe flips the source first, so the visible horizontal axis is the source's vertical one.
    expect(flipRecipe(turned, 'h')).toMatchObject({ flipH: false, flipV: true });
    expect(flipRecipe(turned, 'v')).toMatchObject({ flipH: true, flipV: false });
    expect(isIdentityRecipe(flipRecipe(flipRecipe(DEFAULT_RECIPE, 'h'), 'h'))).toBe(true);
  });

  it('cropToAspect makes the largest centred box of that shape', () => {
    const wide = cropToAspect(1000, 1000, 2);
    expect(wide.w).toBe(1);
    expect(wide.h).toBeCloseTo(0.5);
    expect(wide.y).toBeCloseTo(0.25);
    const tall = cropToAspect(2000, 1000, 1);
    expect(tall.h).toBe(1);
    expect(tall.w).toBeCloseTo(0.5);
    expect(tall.x).toBeCloseTo(0.25);
    expect(cropToAspect(1000, 1000, 1)).toBeNull(); // whole picture already that shape
    expect(cropToAspect(100, 100, null)).toBeNull();
    for (const p of CROP_PRESETS.filter((x) => x.aspect)) {
      const c = cropToAspect(1920, 1080, p.aspect);
      const px = cropPixels(1920, 1080, c || { x: 0, y: 0, w: 1, h: 1 });
      expect(px.w / px.h).toBeCloseTo(p.aspect, 1);
    }
  });

  it('fitInside keeps the shape', () => {
    expect(fitInside(500, 500, 1000, 500)).toEqual({ width: 500, height: 250 });
    expect(fitInside(500, 100, 100, 100)).toEqual({ width: 100, height: 100 });
    expect(fitInside(0, 100, 10, 10)).toEqual({ width: 0, height: 0 });
  });
});

describe('Edit Image adjustments', () => {
  const px = (r, g, b, a = 255) => new Uint8ClampedArray([r, g, b, a]);

  it('zero adjustments leave the bytes alone', () => {
    const data = px(10, 120, 250);
    applyAdjustments(data, { brightness: 0, contrast: 0, saturation: 0 });
    expect([...data]).toEqual([10, 120, 250, 255]);
  });

  it('brightness shifts every channel and clamps, never touching alpha', () => {
    const up = px(100, 100, 100, 77);
    applyAdjustments(up, { brightness: 50 });
    expect(up[0]).toBeGreaterThan(100);
    expect(up[3]).toBe(77);
    const white = px(250, 250, 250);
    applyAdjustments(white, { brightness: 100 });
    expect(white[0]).toBe(255);
    const dark = px(100, 100, 100);
    applyAdjustments(dark, { brightness: -100 });
    expect(dark[0]).toBe(0);
  });

  it('contrast pushes values away from mid grey', () => {
    const light = px(180, 180, 180);
    const dark = px(60, 60, 60);
    applyAdjustments(light, { contrast: 50 });
    applyAdjustments(dark, { contrast: 50 });
    expect(light[0]).toBeGreaterThan(180);
    expect(dark[0]).toBeLessThan(60);
    const mid = px(128, 128, 128);
    applyAdjustments(mid, { contrast: 80 });
    expect(mid[0]).toBe(128);
  });

  it('saturation -100 is grey and a grey pixel never changes', () => {
    const red = px(200, 40, 40);
    applyAdjustments(red, { saturation: -100 });
    expect(red[0]).toBe(red[1]);
    expect(red[1]).toBe(red[2]);
    const grey = px(90, 90, 90);
    applyAdjustments(grey, { saturation: 100 });
    expect([grey[0], grey[1], grey[2]]).toEqual([90, 90, 90]);
    const boost = px(200, 100, 100);
    applyAdjustments(boost, { saturation: 100 });
    expect(boost[0] - boost[1]).toBeGreaterThan(100);
  });
});

describe('Edit Image crop box', () => {
  it('moving stops at the edge without changing size', () => {
    const r = moveCrop({ x: 0.5, y: 0.5, w: 0.4, h: 0.4 }, 0.9, -0.9);
    expect(r).toEqual({ x: 0.6, y: 0, w: 0.4, h: 0.4 });
  });

  it('dragging a corner keeps the opposite corner fixed', () => {
    const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
    const se = resizeCrop(start, 'se', 0.1, 0.2);
    expect(se.x).toBeCloseTo(0.2);
    expect(se.y).toBeCloseTo(0.2);
    expect(se.w).toBeCloseTo(0.5);
    expect(se.h).toBeCloseTo(0.6);
    const nw = resizeCrop(start, 'nw', -0.1, -0.1);
    expect(nw.x + nw.w).toBeCloseTo(0.6);
    expect(nw.y + nw.h).toBeCloseTo(0.6);
    expect(nw.w).toBeCloseTo(0.5);
  });

  it('cannot leave the image, invert, or collapse', () => {
    const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };
    const big = resizeCrop(start, 'se', 5, 5);
    expect(big.x + big.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(big.y + big.h).toBeLessThanOrEqual(1 + 1e-9);
    const past = resizeCrop(start, 'se', -5, -5);
    expect(past.w).toBeGreaterThan(0);
    expect(past.h).toBeGreaterThan(0);
  });

  it('keeps the pixel shape when an aspect is locked', () => {
    // 2000x1000 picture, 1:1 box: fractions differ because the sides are different lengths.
    const imgAspect = 2;
    const start = { x: 0.25, y: 0.25, w: 0.25, h: 0.5 }; // 500x500 px
    const r = resizeCrop(start, 'se', 0.1, 0.01, { aspect: 1, imgAspect });
    expect((r.w * 2000) / (r.h * 1000)).toBeCloseTo(1, 5);
    const clamped = resizeCrop(start, 'se', 3, 3, { aspect: 1, imgAspect });
    expect((clamped.w * 2000) / (clamped.h * 1000)).toBeCloseTo(1, 5);
    expect(clamped.x + clamped.w).toBeLessThanOrEqual(1 + 1e-9);
    expect(clamped.y + clamped.h).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('Edit Image naming and formats', () => {
  it('names the copy "(edited)" and counts further edits', () => {
    expect(editedDisplayName('Stone')).toBe('Stone (edited)');
    expect(editedDisplayName('Stone (edited)')).toBe('Stone (edited 2)');
    expect(editedDisplayName('Stone (edited 2)')).toBe('Stone (edited 3)');
    expect(editedDisplayName('')).toBe('Image (edited)');
  });

  it('builds a safe file name and keeps JPEG as JPEG', () => {
    expect(outputMimeFor('image/jpeg')).toBe('image/jpeg');
    expect(outputMimeFor('image/webp')).toBe('image/png');
    expect(outputMimeFor('image/gif')).toBe('image/png');
    expect(editedFileName('Brick Wall (v2).png', 'image/png')).toBe('Brick-Wall-v2-edited.png');
    expect(editedFileName('photo.JPEG', 'image/jpeg')).toBe('photo-edited.jpg');
    expect(editedFileName('a-edited.png', 'image/png')).toBe('a-edited.png');
    expect(editedFileName('', 'image/png')).toBe('image-edited.png');
  });

  it('knows which files it can open', () => {
    expect(mimeFromFileName('a/b/c.JPG')).toBe('image/jpeg');
    expect(mimeFromFileName('x.webp?v=2')).toBe('image/webp');
    expect(isEditableImageName('x.png')).toBe(true);
    expect(isEditableImageName('x.ktx2')).toBe(false);
    expect(isEditableImageName('x.hdr')).toBe(false);
    expect(isEditableImageName('x.exr')).toBe(false);
  });
});

describe('Edit Image launch', () => {
  beforeEach(() => closeImageEdit());

  it('a texture asset becomes an edit source with its own folder', () => {
    const src = imageSourceFromAsset({
      id: 'tex_1', kind: 'texture', name: 'Brick', path: 'Textures/tex_1.png', folder: 'Textures/Walls',
    });
    expect(src).toMatchObject({
      url: '/assets/Textures/tex_1.png', name: 'Brick', mime: 'image/png', origin: 'texture', folder: 'Textures/Walls', assetId: 'tex_1',
    });
  });

  it('non-textures and undecodable textures are not editable', () => {
    expect(imageSourceFromAsset({ kind: 'video', path: 'Videos/a.mp4' })).toBeNull();
    expect(imageSourceFromAsset({ kind: 'texture', path: 'Textures/a.ktx2' })).toBeNull();
    expect(imageSourceFromAsset({ kind: 'texture', path: 'Environments/a.hdr' })).toBeNull();
    expect(imageAssetMenuItems({ kind: 'video' })).toEqual([]);
  });

  it('the menu item opens the dialog on the texture, and is disabled for unsupported ones', () => {
    const [item] = imageAssetMenuItems({ id: 't', kind: 'texture', name: 'Moss', path: 'Textures/t.jpg' });
    expect(item.label).toBe(EDIT_IMAGE_LABEL);
    expect(item.disabled).toBe(false);
    item.onSelect();
    expect(getImageEditState().source).toMatchObject({ url: '/assets/Textures/t.jpg', mime: 'image/jpeg', origin: 'texture' });
    const [off] = imageAssetMenuItems({ kind: 'texture', path: 'Textures/t.ktx2' });
    expect(off.disabled).toBe(true);
  });

  it('a Project Art image saves back beside the original', () => {
    const src = imageSourceFromProjectArt(
      { relativePath: 'Walls/Brick/b01.webp', title: 'Brick 01' },
      '/api/project-art?action=image&path=Walls%2FBrick%2Fb01.webp',
    );
    expect(src).toMatchObject({ origin: 'projectArt', folder: 'Walls/Brick', fileName: 'b01.webp', mime: 'image/webp', name: 'Brick 01' });
    expect(imageSourceFromProjectArt({ relativePath: 'top.png', title: 'T' }, '/x').folder).toBe('');
    expect(imageSourceFromProjectArt(null, '/x')).toBeNull();
    expect(imageSourceFromProjectArt({ relativePath: 'a.png' }, null)).toBeNull();
  });

  it('an OpenArt result needs a preview', () => {
    expect(imageSourceFromOpenArt({ previewUrl: '/api/openart?action=staging-file&id=stg_1' })).toMatchObject({ origin: 'openart' });
    expect(imageSourceFromOpenArt({})).toBeNull();
  });

  it('opening needs a url and closing clears it', () => {
    expect(() => openImageEdit({})).toThrow(/No image/);
    openImageEdit({ url: '/a.png', name: 'a' });
    expect(getImageEditState().source.url).toBe('/a.png');
    closeImageEdit();
    expect(getImageEditState().source).toBeNull();
  });

  it('with nothing selected, loads the Engine Content verify checker and saves to Project Content', () => {
    expect(DEFAULT_IMAGE_EDIT_TEXTURE_ID).toBe('tex_verify_wall');
    const registry = {
      assets: [{
        id: 'tex_verify_wall',
        kind: 'texture',
        name: 'Verify Checker',
        folder: 'Engine Content/Textures',
        path: 'Engine Content/Textures/tex_verify_wall.png',
      }],
    };
    const sample = imageSourceFromDefaultEngineTexture(registry);
    expect(sample).toMatchObject({
      origin: 'texture',
      assetId: 'tex_verify_wall',
      name: 'Verify Checker',
      url: '/assets/Engine Content/Textures/tex_verify_wall.png',
      folder: null,
      isDefaultSample: true,
    });
    expect(imageSourceFromDefaultEngineTexture({ assets: [] })).toBeNull();

    closeImageEdit();
    expect(ensureImageEditSource(registry)).toBe(true);
    expect(getImageEditState().source.assetId).toBe('tex_verify_wall');
    const openedAt = getImageEditState().openedAt;
    expect(ensureImageEditSource(registry)).toBe(true);
    expect(getImageEditState().openedAt).toBe(openedAt);
    closeImageEdit();
  });
});

describe('Edit Image wiring', () => {
  it('every help id the dialog uses exists', () => {
    const files = [
      '../editor/imageEdit/ImageEditPanel.jsx',
      '../editor/imageEdit/ImageEditFields.jsx',
      '../editor/imageEdit/ImageEditPromptSection.jsx',
    ];
    const ids = new Set();
    for (const f of files) {
      for (const m of read(f).matchAll(/['"](imageEdit\.[A-Za-z]+)['"]/g)) ids.add(m[1]);
    }
    expect(ids.size).toBeGreaterThan(10);
    const missing = [...ids].filter((id) => !HELP_CONTENT[id]);
    expect(missing).toEqual([]);
  });

  it('is offered on textures, Project Art images and OpenArt image results', () => {
    expect(read('../editor/layout/AssetViewer.jsx')).toMatch(/imageAssetMenuItems\(asset/);
    expect(read('../editor/projectArt/projectArtMenus.js')).toMatch(/id: 'edit-image'/);
    expect(read('../editor/openart/OpenArtResults.jsx')).toMatch(/id: 'edit-image'/);
    expect(read('../editor/layout/EditorShell.jsx')).toMatch(/<ImageEditLauncher \/>/);
  });

  it('opening the Image Editor with nothing selected seeds the Engine verify checker', () => {
    expect(read('../editor/imageEdit/useOpenImageEditor.js')).toMatch(/ensureImageEditSource\(registry\)/);
    expect(read('../editor/imageEdit/ImageEditPanel.jsx')).toMatch(/isDefaultSample/);
  });

  it('the dialog never touches the original: it only imports new files', () => {
    const dialog = read('../editor/imageEdit/ImageEditPanel.jsx');
    expect(dialog).toMatch(/importTexture\(/);
    expect(dialog).toMatch(/projectArtImportImage\(/);
    expect(dialog).not.toMatch(/replaceTexture|replace-texture|deleteProjectArt|projectArtDelete/);
  });

  it('keeps the logic modules free of React and the DOM', () => {
    for (const f of ['imageEditRecipe.js', 'cropGeometry.js']) {
      const src = read(`../editor/imageEdit/${f}`);
      expect(src).not.toMatch(/from 'react'|document\.|window\./);
    }
  });
});
