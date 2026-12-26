/**
 * Turns the Image Works picture into a new sky and opens Sky Works on it.
 * Conversion is the Sky Works Crop to 2:1 path: keep true pixel shape, save a
 * flagged sky image, then create a skybox that uses it. The source picture stays.
 */

import { cropImageUrlToPanoramaPng } from '../skybox/cropImage.js';

const SKY_IMAGE_FOLDER = 'Project Content/Environments';
const SKYBOX_FOLDER = 'Project Content/Skyboxes';

export function skyWorksNameFromPicture(name) {
  const base = String(name || 'Image').trim() || 'Image';
  return base;
}

/**
 * @param {{
 *   file: File,
 *   title?: string,
 *   importTexture: Function,
 *   updateTextureMeta: Function,
 *   createNewSkybox: Function,
 *   openSkyboxEditor: Function,
 *   sourceAssetId?: string|null,
 *   crop?: typeof cropImageUrlToPanoramaPng,
 * }} args
 */
export async function sendPictureFileToSkyWorks({
  file,
  title,
  importTexture,
  updateTextureMeta,
  createNewSkybox,
  openSkyboxEditor,
  sourceAssetId = null,
  crop = cropImageUrlToPanoramaPng,
} = {}) {
  if (!file) throw new Error('No picture to send.');
  const name = skyWorksNameFromPicture(title);
  const url = URL.createObjectURL(file);
  let cropped;
  try {
    cropped = await crop(url, 0.5);
  } finally {
    URL.revokeObjectURL(url);
  }
  let sourceId = sourceAssetId || null;
  if (!sourceId) {
    const original = await importTexture(file, {
      name,
      folder: SKY_IMAGE_FOLDER,
      select: false,
      notify: false,
    });
    sourceId = original?.id || null;
  }
  const imageName = `${name} sky`;
  const imageFile = new File([cropped.blob], `${imageName}.png`, { type: 'image/png' });
  const asset = await importTexture(imageFile, {
    name: imageName,
    folder: SKY_IMAGE_FOLDER,
    select: false,
    notify: false,
  });
  if (!asset?.id) throw new Error('Could not save the sky image.');
  await updateTextureMeta(asset.id, sourceId
    ? { skyImage: true, derivedFrom: sourceId }
    : { skyImage: true });
  const created = await createNewSkybox({ name, imageAssetId: asset.id, folder: SKYBOX_FOLDER });
  const skyId = created?.asset?.id;
  if (!skyId) throw new Error('Could not create the sky.');
  openSkyboxEditor?.(skyId);
  return {
    ok: true,
    skyId,
    imageId: asset.id,
    width: cropped.width,
    height: cropped.height,
    message: `Created sky "${created.asset.name || name}" from a ${cropped.width}×${cropped.height} panorama.`,
  };
}
