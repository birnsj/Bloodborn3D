/**
 * Persist generated PBR maps (normal, roughness, and optionally height and AO)
 * onto an existing material without resetting UV or unrelated properties.
 */

import {
  imageDataToPngBlob,
} from './pbrGeneration.js';
import { normalizePbrGeneratorMeta } from './pbrGeneratorState.js';

/**
 * @param {object} args
 * @param {object} args.baseline — last saved material definition
 * @param {ImageData} args.normalImage
 * @param {ImageData} args.roughnessImage
 * @param {ImageData|null} [args.heightImage] — written to bumpMapId when given
 * @param {ImageData|null} [args.aoImage] — written to aoMapId when given
 * @param {object} args.session — generator session (tiling + params + prior map ids)
 * @param {(file: File, opts?: object) => Promise<object>} args.importTexture
 * @param {(id: string, file: File) => Promise<object>} args.replaceTexture
 * @param {(id: string, partial: object) => Promise<object>} args.saveMaterialDefinition
 */
export async function applyGeneratedPbrMaps({
  baseline,
  normalImage,
  roughnessImage,
  heightImage = null,
  aoImage = null,
  session,
  importTexture,
  replaceTexture,
  saveMaterialDefinition,
}) {
  if (!baseline?.id) throw new Error('No material to apply PBR maps to');
  if (!baseline.baseColorMapId) throw new Error('Material has no base-color texture');
  if (!normalImage || !roughnessImage) throw new Error('Missing generated maps');

  const matName = baseline.name || baseline.id;
  const normalId = await upsertGeneratedTexture({
    existingId: session.generatedNormalMapId,
    file: await imageDataToPngBlob(normalImage, `${slug(matName)}_normal.png`),
    name: `${matName} Normal`,
    tags: ['pbr-generated', 'normal', 'non-color'],
    importTexture,
    replaceTexture,
  });
  const roughnessId = await upsertGeneratedTexture({
    existingId: session.generatedRoughnessMapId,
    file: await imageDataToPngBlob(roughnessImage, `${slug(matName)}_roughness.png`),
    name: `${matName} Roughness`,
    tags: ['pbr-generated', 'roughness', 'non-color'],
    importTexture,
    replaceTexture,
  });
  const heightId = heightImage
    ? await upsertGeneratedTexture({
      existingId: session.generatedHeightMapId,
      file: await imageDataToPngBlob(heightImage, `${slug(matName)}_height.png`),
      name: `${matName} Height`,
      tags: ['pbr-generated', 'height', 'non-color'],
      importTexture,
      replaceTexture,
    })
    : null;
  const aoId = aoImage
    ? await upsertGeneratedTexture({
      existingId: session.generatedAoMapId,
      file: await imageDataToPngBlob(aoImage, `${slug(matName)}_ao.png`),
      name: `${matName} AO`,
      tags: ['pbr-generated', 'ao', 'non-color'],
      importTexture,
      replaceTexture,
    })
    : null;

  const pbrGenerator = normalizePbrGeneratorMeta({
    sourceTextureId: baseline.baseColorMapId,
    tileHorizontal: session.tiling?.tileHorizontal !== false,
    tileVertical: Boolean(session.tiling?.tileVertical),
    normal: session.normal,
    roughness: session.roughness,
    ao: session.ao,
    generatedNormalMapId: normalId,
    generatedRoughnessMapId: roughnessId,
    generatedHeightMapId: heightId,
    generatedAoMapId: aoId,
    updatedAt: Date.now(),
  });

  // Preserve UV scale/offset/rotation and base color exactly.
  // Roughness map stores absolute values → scalar 1 so Three.js does not re-multiply.
  // Height and AO keep their existing strengths (bumpScale, aoMapIntensity).
  const payload = {
    ...baseline,
    normalMapId: normalId,
    roughnessMapId: roughnessId,
    bumpMapId: heightId ?? baseline.bumpMapId ?? null,
    aoMapId: aoId ?? baseline.aoMapId ?? null,
    normalScale: Number.isFinite(Number(baseline.normalScale)) ? baseline.normalScale : 1,
    roughness: 1,
    metalness: 0,
    metalnessMapId: baseline.metalnessMapId || null,
    uvScale: baseline.uvScale,
    uvOffset: baseline.uvOffset,
    uvRotation: baseline.uvRotation,
    pbrGenerator,
    updatedAt: Date.now(),
  };

  const saved = await saveMaterialDefinition(baseline.id, payload);
  return {
    definition: saved,
    normalMapId: normalId,
    roughnessMapId: roughnessId,
    heightMapId: heightId,
    aoMapId: aoId,
    pbrGenerator,
  };
}

async function upsertGeneratedTexture({
  existingId,
  file,
  name,
  tags,
  importTexture,
  replaceTexture,
}) {
  if (existingId && replaceTexture) {
    try {
      await replaceTexture(existingId, file);
      return existingId;
    } catch {
      /* fall through to import */
    }
  }
  const asset = await importTexture(file, {
    name,
    tags,
    select: false,
    notify: false,
  });
  return asset.id;
}

function slug(name) {
  return String(name || 'material')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48) || 'material';
}
