/**
 * Meshy session shared state: live estimate / job maps, the preflight failure-code set, and the
 * on-disk job sidecar read / write. Split out of meshySession.js (file-size budget) so the
 * Image-to-3D, Auto-rig and Text-to-Motion modules share one copy without importing each other.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  atomicWriteJson,
} from '../fsAtomicWrite.js';
import {
  writeMeshyLatestJobPointer,
} from './meshyJobRecover.js';

/** @type {Map<string, object>} */
export const estimates = new Map();
/** @type {Map<string, object>} */
export const jobs = new Map();

export const PREFLIGHT_FAILURE_CODES = new Set([
  'CLI_MISSING',
  'NODE_TOO_OLD',
  'CLI_FAILED',
  'AUTH_FAILED',
  'INVALID_ARGV',
  'INVALID_MODEL',
  'INVALID_PBR',
  'INVALID_TEXTURE_MODEL',
  'INVALID_RESOLUTION',
  'INVALID_TOPOLOGY',
  'INVALID_POLYCOUNT',
  'INVALID_GEOMETRY_RESOLUTION',
  'MODEL_TYPE_MISMATCH',
  'DEPRECATED_MODEL',
  'INVALID_IMAGE',
  'INVALID_OPERATION_ID',
  'APPROVAL_REQUIRED',
  'ESTIMATE_NOT_FOUND',
  'ESTIMATE_MISMATCH',
  'ALREADY_SPENT',
  'SPEND_RESERVED',
  'SPEND_AMBIGUOUS',
  'IMAGE_REQUIRED',
  'BAD_REQUEST',
  'PROMPT_REQUIRED',
  'PROMPT_TOO_LONG',
  'INVALID_MODE',
  'INVALID_DURATION',
  'RIG_TASK_REQUIRED',
  'INVALID_RIG_TASK_ID',
  'ANIMATE_SOURCE_REQUIRED',
]);

export function clearMeshySessionState() {
  estimates.clear();
  jobs.clear();
}

export function jobsDir(stagingRoot) {
  return path.join(stagingRoot, 'jobs');
}

export async function writeJobSidecar(stagingRoot, job) {
  const file = path.join(jobsDir(stagingRoot), `${job.jobId}.json`);
  await atomicWriteJson(file, job);
  await writeMeshyLatestJobPointer(stagingRoot, job);
}

export async function readJobSidecar(stagingRoot, jobId) {
  try {
    const raw = await fs.readFile(path.join(jobsDir(stagingRoot), `${jobId}.json`), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
