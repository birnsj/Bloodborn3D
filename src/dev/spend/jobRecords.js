/**
 * On-disk paid-job records, shared by every provider: `<staging>/jobs/<id>.json`.
 * A record is what lets a paid result be found again after a crash, timeout or server restart.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWriteJson } from '../fsAtomicWrite.js';

export function jobRecordPath(stagingRoot, id) {
  const name = String(id || '');
  if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name)) {
    const err = new Error(`Invalid job record id: ${name}`);
    err.code = 'INVALID_JOB_ID';
    throw err;
  }
  return path.join(stagingRoot, 'jobs', `${name}.json`);
}

export async function writeJobRecord(stagingRoot, id, record) {
  await atomicWriteJson(jobRecordPath(stagingRoot, id), record);
}

export async function readJobRecord(stagingRoot, id) {
  try {
    return JSON.parse(await fs.readFile(jobRecordPath(stagingRoot, id), 'utf8'));
  } catch {
    return null;
  }
}
