/**
 * Persist generated PBR maps (normal, roughness, and optionally height and AO)
 * onto an existing material without resetting UV or unrelated properties.
 */

import {
  CONTENT_SCOPE_ENGINE,
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  classifyContentScope,
} from '../../assets/projectEngineContent.js';
import {
  imageDataToPngBlob,
} from './pbrGeneration.js';
import { normalizePbrGeneratorMeta } from './pbrGeneratorState.js';

/**
 * Textures folder on the same side of the content split as the material.
 * A missing registry entry stays on the import default, Project Content.
 */
export function pbrTextureFolder(materialId, registry) {
  const entry = (registry?.assets || []).find((asset) => asset.id === materialId);
  const engine = Boolean(entry) && classifyContentScope(entry) === CONTENT_SCOPE_ENGINE;
  return `${engine ? ENGINE_CONTENT_ROOT : PROJECT_CONTENT_ROOT}/Textures`;
}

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
 * @param {object} [args.registry] — asset registry, used to place new maps beside the material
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
  registry = null,
}) {
  if (!baseline?.id) throw new Error('No material to apply PBR maps to');
  if (!baseline.baseColorMapId) throw new Error('Material has no base-color texture');
  if (!normalImage || !roughnessImage) throw new Error('Missing generated maps');

  const matName = baseline.name || baseline.id;
  const folder = pbrTextureFolder(baseline.id, registry);
  const normalId = await upsertGeneratedTexture({
    existingId: session.generatedNormalMapId,
    file: await imageDataToPngBlob(normalImage, `${slug(matName)}_normal.png`),
    name: `${matName} Normal`,
    tags: ['pbr-generated', 'normal', 'non-color'],
    folder,
    importTexture,
    replaceTexture,
  });
  const roughnessId = await upsertGeneratedTexture({
    existingId: session.generatedRoughnessMapId,
    file: await imageDataToPngBlob(roughnessImage, `${slug(matName)}_roughness.png`),
    name: `${matName} Roughness`,
    tags: ['pbr-generated', 'roughness', 'non-color'],
    folder,
    importTexture,
    replaceTexture,
  });
  const heightId = heightImage
    ? await upsertGeneratedTexture({
      existingId: session.generatedHeightMapId,
      file: await imageDataToPngBlob(heightImage, `${slug(matName)}_height.png`),
      name: `${matName} Height`,
      tags: ['pbr-generated', 'height', 'non-color'],
      folder,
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
      folder,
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
  folder,
  importTexture,
  replaceTexture,
}) {
  // Replacing keeps the texture where it already lives.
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
    folder,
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
