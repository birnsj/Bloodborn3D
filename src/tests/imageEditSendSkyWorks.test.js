import { describe, expect, it, vi } from 'vitest';
import { sendPictureFileToSkyWorks, skyWorksNameFromPicture } from '../editor/imageEdit/sendPictureToSkyWorks.js';

const picture = () => new File([new Uint8Array([1, 2, 3])], 'Dusk.png', { type: 'image/png' });

describe('Image Editor: Send to Sky Works', () => {
  it('uses the picture name for the new sky', () => {
    expect(skyWorksNameFromPicture(' Stormy dusk ')).toBe('Stormy dusk');
    expect(skyWorksNameFromPicture('')).toBe('Image');
  });

  it('crops to 2:1, saves a sky image, creates a sky, and opens Sky Works', async () => {
    const crop = vi.fn(async () => ({ blob: new Blob(['png']), width: 2048, height: 1024 }));
    const importTexture = vi.fn(async (_file, options) => (
      options?.name === 'Dusk sky'
        ? { id: 'tex_sky', name: 'Dusk sky' }
        : { id: 'tex_original', name: 'Dusk' }
    ));
    const updateTextureMeta = vi.fn(async () => ({}));
    const createNewSkybox = vi.fn(async () => ({ asset: { id: 'sky_dusk', name: 'Dusk' } }));
    const openSkyboxEditor = vi.fn();

    const res = await sendPictureFileToSkyWorks({
      file: picture(),
      title: 'Dusk',
      importTexture,
      updateTextureMeta,
      createNewSkybox,
      openSkyboxEditor,
      crop,
    });

    expect(crop).toHaveBeenCalledOnce();
    expect(crop.mock.calls[0][1]).toBe(0.5);
    expect(importTexture).toHaveBeenCalledTimes(2);
    const [originalFile, originalOptions] = importTexture.mock.calls[0];
    expect(originalFile.type).toBe('image/png');
    expect(originalOptions).toMatchObject({ folder: 'Project Content/Environments', select: false, notify: false, name: 'Dusk' });
    const [file, options] = importTexture.mock.calls[1];
    expect(file.type).toBe('image/png');
    expect(file.name).toBe('Dusk sky.png');
    expect(options).toMatchObject({ folder: 'Project Content/Environments', select: false, notify: false, name: 'Dusk sky' });
    expect(updateTextureMeta).toHaveBeenCalledWith('tex_sky', { skyImage: true, derivedFrom: 'tex_original' });
    expect(createNewSkybox).toHaveBeenCalledWith({ name: 'Dusk', imageAssetId: 'tex_sky', folder: 'Project Content/Skyboxes' });
    expect(openSkyboxEditor).toHaveBeenCalledWith('sky_dusk');
    expect(res).toMatchObject({ ok: true, skyId: 'sky_dusk', imageId: 'tex_sky', width: 2048, height: 1024 });
  });

  it('links the cropped sky image to the source texture when Image Works already has one', async () => {
    const crop = vi.fn(async () => ({ blob: new Blob(['png']), width: 2048, height: 1024 }));
    const importTexture = vi.fn(async () => ({ id: 'tex_sky', name: 'Dusk sky' }));
    const updateTextureMeta = vi.fn(async () => ({}));
    const createNewSkybox = vi.fn(async () => ({ asset: { id: 'sky_dusk', name: 'Dusk' } }));

    await sendPictureFileToSkyWorks({
      file: picture(),
      title: 'Dusk',
      importTexture,
      updateTextureMeta,
      createNewSkybox,
      openSkyboxEditor: vi.fn(),
      sourceAssetId: 'tex_source',
      crop,
    });

    expect(importTexture).toHaveBeenCalledOnce();
    expect(updateTextureMeta).toHaveBeenCalledWith('tex_sky', { skyImage: true, derivedFrom: 'tex_source' });
  });

  it('does not create a sky when the crop fails', async () => {
    const createNewSkybox = vi.fn();
    await expect(sendPictureFileToSkyWorks({
      file: picture(),
      title: 'Dusk',
      importTexture: vi.fn(),
      updateTextureMeta: vi.fn(),
      createNewSkybox,
      openSkyboxEditor: vi.fn(),
      crop: vi.fn(async () => { throw new Error('Could not crop'); }),
    })).rejects.toThrow('Could not crop');
    expect(createNewSkybox).not.toHaveBeenCalled();
  });

  it('refuses without a picture', async () => {
    await expect(sendPictureFileToSkyWorks({})).rejects.toThrow(/No picture/);
  });
});
