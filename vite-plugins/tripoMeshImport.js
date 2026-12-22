/**
 * Preparing a staged Tripo mesh for Import, shared by the Tripo CLI and Tripo Studio APIs.
 * Both must produce the same pivot, height, facing and "rigged" marker.
 */
import path from 'node:path';
import {
  MESHY_HUMAN_HEIGHT_METERS,
  glbDocumentHasSkins,
  normalizeMeshyImportGlb,
} from '../src/dev/mesh/glbPivot.js';
import { resolveTripoCharacterYawRadians } from '../src/providers/tripo/tripoModels.js';

/**
 * @param {Buffer} raw staged model file
 * @param {object} options
 * @param {string} options.fileName decides whether this is a GLB
 * @param {object} options.body the import request (character, heightMeters, meshyFacingYaw…)
 * @param {string[]} options.tags provider tags
 * @returns {{ buffer: Buffer, tags: string[], meta: object }}
 */
export function prepareTripoMeshImport(raw, { fileName, body = {}, tags = [] }) {
  if (path.extname(fileName).toLowerCase() !== '.glb') {
    return { buffer: raw, tags, meta: {} };
  }
  const character = body.character === true;
  const heightMeters = Number(body.heightMeters);
  const targetHeightMeters = Number.isFinite(heightMeters) && heightMeters > 0.1
    ? heightMeters
    : MESHY_HUMAN_HEIGHT_METERS;

  let buffer = raw;
  let meta = {};
  try {
    // Same contract as Meshy: feet at the origin, characters at Age height.
    // Facing residual only — authoritative formula in resolveTripoCharacterYawRadians.
    const yawRadians = character
      ? resolveTripoCharacterYawRadians({
        meshyFacingYaw: body.meshyFacingYaw === true,
        meshyFacingYawVersion: body.meshyFacingYawVersion,
      })
      : 0;
    const normalized = normalizeMeshyImportGlb(raw, {
      targetHeightMeters,
      forceHumanScale: character,
      yawRadians,
    });
    buffer = normalized.buffer;
    meta = {
      pivot: normalized.pivot,
      pivotOffsetMeters: normalized.offset,
      importScale: normalized.scaleApplied,
      yawRadians: normalized.yawRadians || 0,
      sourceHeightMeters: normalized.sourceHeightMeters,
      targetHeightMeters: normalized.targetHeightMeters,
      boundingBoxMeters: normalized.boundingBoxMeters,
      authoredHeightMeters: normalized.boundingBoxMeters?.y ?? null,
    };
  } catch {
    buffer = raw;
  }

  let skinned = false;
  try {
    skinned = glbDocumentHasSkins(buffer);
  } catch {
    skinned = false;
  }
  // Characters only offer meshes marked this way (see skeletalMeshAssets.js).
  return skinned
    ? { buffer, tags: [...tags, 'rigged'], meta: { ...meta, hasSkinned: true } }
    : { buffer, tags, meta };
}
