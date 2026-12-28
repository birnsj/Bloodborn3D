/**
 * Project-local Line Producer journal.
 * Stores per-asset before/after names, folders, and paths. Never snapshots the whole registry.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { atomicWriteJson } from './fsSafety.js';
import { getActiveAssetsDir } from './assetRegistryCore.js';

export const LINE_PRODUCER_APPLY_JOURNAL = '.bb-line-producer-apply.json';
export const LINE_PRODUCER_LAST_APPLY = '.bb-line-producer-last-apply.json';

function journalPath(name, assetsDir = getActiveAssetsDir()) {
  return path.join(assetsDir, name);
}

async function readJson(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

async function clearFile(file) {
  try {
    await fs.unlink(file);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
}

export async function readLineProducerApplyJournal(assetsDir = getActiveAssetsDir()) {
  return readJson(journalPath(LINE_PRODUCER_APPLY_JOURNAL, assetsDir));
}

export async function writeLineProducerApplyJournal(journal, assetsDir = getActiveAssetsDir()) {
  await atomicWriteJson(journalPath(LINE_PRODUCER_APPLY_JOURNAL, assetsDir), journal);
}

export async function clearLineProducerApplyJournal(assetsDir = getActiveAssetsDir()) {
  await clearFile(journalPath(LINE_PRODUCER_APPLY_JOURNAL, assetsDir));
}

/** Keep another project's journal for a person to read; the next apply would overwrite it. */
export async function setAsideLineProducerApplyJournal(assetsDir = getActiveAssetsDir()) {
  const file = journalPath(LINE_PRODUCER_APPLY_JOURNAL, assetsDir);
  await fs.rename(file, file.replace(/\.json$/, '.foreign.json'));
}

export async function readLineProducerLastApply(assetsDir = getActiveAssetsDir()) {
  return readJson(journalPath(LINE_PRODUCER_LAST_APPLY, assetsDir));
}

export async function writeLineProducerLastApply(record, assetsDir = getActiveAssetsDir()) {
  await atomicWriteJson(journalPath(LINE_PRODUCER_LAST_APPLY, assetsDir), record);
}

export async function clearLineProducerLastApply(assetsDir = getActiveAssetsDir()) {
  await clearFile(journalPath(LINE_PRODUCER_LAST_APPLY, assetsDir));
}
