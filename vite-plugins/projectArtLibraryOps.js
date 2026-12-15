// Project Art Library actions: folder tree + file ops, item metadata, collections, reference sets, prompts.
// Split out of projectArtApi.js; behaviour unchanged.
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  createArtItem,
  createArtPrompt,
  createCollection,
  createReferenceSet,
  isImagePath,
  normalizeAssetRefs,
  sanitizePathSegment,
  toPosixPath,
} from '../src/editor/projectArt/schema.js';
import { resolveContainedPath } from './fsSafety.js';
import {
  ART_ROOT,
  BB_ART_SEGMENT,
  loadLibrary,
  saveLibrary,
  newId,
  fail,
  resolveUserPath,
  relativeFromArt,
  uniqueFileName,
} from './projectArtStore.js';

/**
 * Folder tree with direct image counts (same idea as Content Browser folder counts).
 * Returns `{ children, count }` so the root row can show rootCount.
 */
export async function buildFolderTree(dirAbs, relBase) {
  let entries;
  try {
    entries = await fs.readdir(dirAbs, { withFileTypes: true });
  } catch {
    return { children: [], count: 0 };
  }
  const children = [];
  let count = 0;
  for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === BB_ART_SEGMENT || ent.name === '.git' || ent.name.startsWith('.')) continue;
    if (ent.isDirectory()) {
      const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
      const nested = await buildFolderTree(path.join(dirAbs, ent.name), rel);
      children.push({
        name: ent.name,
        path: toPosixPath(rel),
        type: 'dir',
        count: nested.count,
        children: nested.children,
      });
      continue;
    }
    if (isImagePath(ent.name)) count += 1;
  }
  return { children, count };
}

export async function listFolderAction(folderRel) {
  const library = await loadLibrary();
  const abs = resolveUserPath(folderRel || '');
  let entries;
  try {
    entries = await fs.readdir(abs, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') fail('NOT_FOUND', `Folder not found: ${folderRel || '/'}`);
    throw err;
  }

  const folderPosix = toPosixPath(folderRel || '');
  const byPath = new Map(library.items.map((item) => [item.relativePath, item]));
  let dirty = false;
  const files = [];

  for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (ent.name === BB_ART_SEGMENT) continue;
    if (ent.name.startsWith('.')) continue;
    const rel = folderPosix ? `${folderPosix}/${ent.name}` : ent.name;
    const relPosix = toPosixPath(rel);
    if (ent.isDirectory()) {
      files.push({ name: ent.name, path: relPosix, type: 'dir', item: null });
      continue;
    }
    if (!isImagePath(ent.name)) continue;
    let item = byPath.get(relPosix);
    if (!item) {
      item = createArtItem({
        id: newId('art'),
        relativePath: relPosix,
        title: path.basename(ent.name, path.extname(ent.name)),
      });
      library.items.push(item);
      byPath.set(relPosix, item);
      dirty = true;
    }
    files.push({ name: ent.name, path: relPosix, type: 'file', item });
  }

  const next = dirty ? await saveLibrary(library) : library;
  return { ok: true, path: folderPosix, entries: files, library: next };
}

export async function searchAction(q) {
  const library = await loadLibrary();
  const needle = String(q || '').trim().toLowerCase();
  if (!needle) {
    return { ok: true, query: '', results: [] };
  }
  const results = [];
  for (const item of library.items) {
    const hay = [
      item.title,
      item.description,
      item.relativePath,
      ...(item.tags || []),
    ].join(' ').toLowerCase();
    if (hay.includes(needle)) {
      results.push(item);
    }
  }
  return { ok: true, query: q, results };
}

export async function mkdirAction({ path: folderPath } = {}) {
  const rel = toPosixPath(folderPath);
  if (!rel) fail('INVALID', 'path is required');
  const abs = resolveUserPath(rel);
  await fs.mkdir(abs, { recursive: true });
  return { ok: true, path: rel };
}

export async function renameAction({ path: srcPath, newName } = {}) {
  const rel = toPosixPath(srcPath);
  if (!rel) fail('INVALID', 'path is required');
  const name = sanitizePathSegment(newName);
  if (!name) fail('INVALID', 'newName is required');
  const abs = resolveUserPath(rel);
  const destAbs = path.join(path.dirname(abs), name);
  if (!destAbs.startsWith(ART_ROOT + path.sep) && destAbs !== ART_ROOT) {
    fail('PATH_TRAVERSAL', 'Path traversal rejected');
  }
  // Reject renaming into .bb-art
  if (toPosixPath(path.relative(ART_ROOT, destAbs)).split('/')[0] === BB_ART_SEGMENT) {
    fail('INVALID', 'Cannot rename into .bb-art');
  }
  try {
    await fs.access(destAbs);
    fail('INVALID', `Target already exists: ${name}`);
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'INVALID') throw err;
    if (err.code === 'INVALID') throw err;
  }
  await fs.rename(abs, destAbs);
  const newRel = relativeFromArt(destAbs);
  const library = await loadLibrary();
  const prefix = rel.endsWith('/') ? rel : `${rel}`;
  for (const item of library.items) {
    if (item.relativePath === prefix) {
      item.relativePath = newRel;
      item.updatedAt = new Date().toISOString();
    } else if (item.relativePath.startsWith(`${prefix}/`)) {
      item.relativePath = `${newRel}${item.relativePath.slice(prefix.length)}`;
      item.updatedAt = new Date().toISOString();
    }
  }
  const next = await saveLibrary(library);
  return { ok: true, path: newRel, library: next };
}

export async function moveAction({ from, toDir } = {}) {
  const srcRel = toPosixPath(from);
  if (!srcRel) fail('INVALID', 'from is required');
  const destDirRel = toPosixPath(toDir || '');
  const srcAbs = resolveUserPath(srcRel);
  const destDirAbs = resolveUserPath(destDirRel);
  const baseName = path.basename(srcAbs);
  const destAbs = path.join(destDirAbs, baseName);
  resolveContainedPath(ART_ROOT, relativeFromArt(destAbs));
  if (toPosixPath(path.relative(ART_ROOT, destAbs)).split('/')[0] === BB_ART_SEGMENT) {
    fail('INVALID', 'Cannot move into .bb-art');
  }
  await fs.mkdir(destDirAbs, { recursive: true });
  try {
    await fs.access(destAbs);
    fail('INVALID', `Target already exists: ${baseName}`);
  } catch (err) {
    if (err.code === 'INVALID') throw err;
    if (err.code !== 'ENOENT') throw err;
  }
  await fs.rename(srcAbs, destAbs);
  const newRel = relativeFromArt(destAbs);
  const library = await loadLibrary();
  for (const item of library.items) {
    if (item.relativePath === srcRel) {
      item.relativePath = newRel;
      item.updatedAt = new Date().toISOString();
    } else if (item.relativePath.startsWith(`${srcRel}/`)) {
      item.relativePath = `${newRel}${item.relativePath.slice(srcRel.length)}`;
      item.updatedAt = new Date().toISOString();
    }
  }
  const next = await saveLibrary(library);
  return { ok: true, path: newRel, library: next };
}

export async function copyAction({ from, toDir } = {}) {
  const srcRel = toPosixPath(from);
  if (!srcRel) fail('INVALID', 'from is required');
  const destDirRel = toPosixPath(toDir || '');
  const srcAbs = resolveUserPath(srcRel);
  const destDirAbs = resolveUserPath(destDirRel);
  const baseName = path.basename(srcAbs);
  await fs.mkdir(destDirAbs, { recursive: true });
  const uniqueName = await uniqueFileName(destDirAbs, baseName);
  const destAbs = path.join(destDirAbs, uniqueName);
  if (toPosixPath(path.relative(ART_ROOT, destAbs)).split('/')[0] === BB_ART_SEGMENT) {
    fail('INVALID', 'Cannot copy into .bb-art');
  }
  const stat = await fs.stat(srcAbs);
  if (stat.isDirectory()) {
    await copyDirRecursive(srcAbs, destAbs);
  } else {
    await fs.copyFile(srcAbs, destAbs);
  }
  const newRel = relativeFromArt(destAbs);
  const library = await loadLibrary();
  if (!stat.isDirectory() && isImagePath(uniqueName)) {
    const srcItem = library.items.find((i) => i.relativePath === srcRel);
    const item = createArtItem({
      id: newId('art'),
      relativePath: newRel,
      title: srcItem?.title ? `${srcItem.title} Copy` : path.basename(uniqueName, path.extname(uniqueName)),
      description: srcItem?.description || '',
      tags: srcItem?.tags || [],
      generationPrompt: srcItem?.generationPrompt || '',
      originalGenerationPrompt: srcItem?.originalGenerationPrompt || '',
      architecturalStyle: srcItem?.architecturalStyle || '',
      materials: srcItem?.materials || '',
      colorPalette: srcItem?.colorPalette || '',
      lighting: srcItem?.lighting || '',
      atmosphere: srcItem?.atmosphere || '',
      distinctiveElements: srcItem?.distinctiveElements || '',
      provenance: srcItem?.provenance ? { ...srcItem.provenance, copiedFrom: srcRel } : { source: 'copy', copiedFrom: srcRel },
    });
    library.items.push(item);
  }
  const next = await saveLibrary(library);
  return { ok: true, path: newRel, library: next };
}

async function copyDirRecursive(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const ent of entries) {
    if (ent.name === BB_ART_SEGMENT) continue;
    const s = path.join(src, ent.name);
    const d = path.join(dest, ent.name);
    if (ent.isDirectory()) await copyDirRecursive(s, d);
    else await fs.copyFile(s, d);
  }
}

export async function deleteAction({ path: targetPath, recursive = false } = {}) {
  const rel = toPosixPath(targetPath);
  if (!rel) fail('INVALID', 'path is required');
  const abs = resolveUserPath(rel);
  let stat;
  try {
    stat = await fs.stat(abs);
  } catch (err) {
    if (err.code === 'ENOENT') fail('NOT_FOUND', `Not found: ${rel}`);
    throw err;
  }
  if (stat.isDirectory()) {
    const entries = await fs.readdir(abs);
    const visible = entries.filter((n) => n !== '.gitkeep');
    if (visible.length && !recursive) {
      fail('INVALID', 'Folder is not empty (pass recursive: true to delete)');
    }
    await fs.rm(abs, { recursive: true, force: true });
  } else {
    await fs.unlink(abs);
  }
  const library = await loadLibrary();
  library.items = library.items.filter((item) => {
    if (item.relativePath === rel) return false;
    if (item.relativePath.startsWith(`${rel}/`)) return false;
    return true;
  });
  const surviving = new Set(library.items.map((i) => i.id));
  for (const prompt of library.prompts) {
    prompt.itemIds = prompt.itemIds.filter((id) => surviving.has(id));
  }
  for (const col of library.collections) {
    col.itemIds = col.itemIds.filter((id) => surviving.has(id));
  }
  for (const rs of library.referenceSets) {
    rs.itemIds = rs.itemIds.filter((id) => surviving.has(id));
  }
  // Per-item originalGenerationPrompt / generationPrompt leave with the deleted items.
  // Named reusable Prompt DB rows stay until the user deletes them.
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function itemUpdateAction({ id, patch } = {}) {
  const library = await loadLibrary();
  const item = library.items.find((i) => i.id === id);
  if (!item) fail('NOT_FOUND', `Unknown item: ${id}`);
  const editable = [
    'title', 'description', 'generationPrompt', 'originalGenerationPrompt',
    'architecturalStyle', 'materials',
    'colorPalette', 'lighting', 'atmosphere', 'distinctiveElements',
  ];
  for (const key of editable) {
    if (patch?.[key] != null) item[key] = String(patch[key]);
  }
  if (Array.isArray(patch?.tags)) item.tags = patch.tags.map(String);
  if (patch?.rating != null) item.rating = Math.max(0, Math.min(5, Math.round(Number(patch.rating) || 0)));
  if (patch?.favorite != null) item.favorite = Boolean(patch.favorite);
  if (Array.isArray(patch?.associatedPromptIds)) {
    item.associatedPromptIds = patch.associatedPromptIds.map(String);
  }
  if (Array.isArray(patch?.generatedAssetRefs)) {
    item.generatedAssetRefs = normalizeAssetRefs(patch.generatedAssetRefs);
  }
  if (patch?.provenance && typeof patch.provenance === 'object') {
    item.provenance = { ...item.provenance, ...patch.provenance };
  }
  item.updatedAt = new Date().toISOString();
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function collectionCreateAction({ name, itemIds } = {}) {
  const library = await loadLibrary();
  const col = createCollection({ id: newId('col'), name, itemIds });
  library.collections.push(col);
  const next = await saveLibrary(library);
  return { ok: true, library: next, id: col.id };
}

export async function collectionUpdateAction({ id, patch } = {}) {
  const library = await loadLibrary();
  const col = library.collections.find((c) => c.id === id);
  if (!col) fail('NOT_FOUND', `Unknown collection: ${id}`);
  if (patch?.name != null) col.name = String(patch.name).trim() || col.name;
  if (Array.isArray(patch?.itemIds)) col.itemIds = patch.itemIds.map(String);
  col.updatedAt = new Date().toISOString();
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function collectionDeleteAction({ id } = {}) {
  const library = await loadLibrary();
  if (!library.collections.some((c) => c.id === id)) fail('NOT_FOUND', `Unknown collection: ${id}`);
  library.collections = library.collections.filter((c) => c.id !== id);
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function referenceSetCreateAction({ name, itemIds } = {}) {
  const library = await loadLibrary();
  const rs = createReferenceSet({ id: newId('refset'), name, itemIds });
  library.referenceSets.push(rs);
  const next = await saveLibrary(library);
  return { ok: true, library: next, id: rs.id };
}

export async function referenceSetUpdateAction({ id, patch } = {}) {
  const library = await loadLibrary();
  const rs = library.referenceSets.find((c) => c.id === id);
  if (!rs) fail('NOT_FOUND', `Unknown reference set: ${id}`);
  if (patch?.name != null) rs.name = String(patch.name).trim() || rs.name;
  if (Array.isArray(patch?.itemIds)) rs.itemIds = patch.itemIds.map(String);
  rs.updatedAt = new Date().toISOString();
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function referenceSetDeleteAction({ id } = {}) {
  const library = await loadLibrary();
  if (!library.referenceSets.some((c) => c.id === id)) fail('NOT_FOUND', `Unknown reference set: ${id}`);
  library.referenceSets = library.referenceSets.filter((c) => c.id !== id);
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function promptCreateAction(body = {}) {
  const library = await loadLibrary();
  const prompt = createArtPrompt({ ...body, id: newId('prompt') });
  library.prompts.push(prompt);
  if (Array.isArray(body.itemIds)) {
    for (const itemId of body.itemIds) {
      const item = library.items.find((i) => i.id === itemId);
      if (item && !item.associatedPromptIds.includes(prompt.id)) {
        item.associatedPromptIds.push(prompt.id);
      }
    }
  }
  const next = await saveLibrary(library);
  return { ok: true, library: next, promptId: prompt.id };
}

export async function promptUpdateAction({ promptId, id, patch } = {}) {
  const pid = promptId || id;
  const library = await loadLibrary();
  const prompt = library.prompts.find((p) => p.id === pid);
  if (!prompt) fail('NOT_FOUND', `Unknown prompt: ${pid}`);
  const fields = [
    'name', 'category', 'promptText', 'negativePrompt',
    'preferredProvider', 'preferredModel', 'assetCategory',
  ];
  for (const key of fields) {
    if (patch?.[key] != null) prompt[key] = patch[key];
  }
  if (patch?.tileHorizontal != null) prompt.tileHorizontal = Boolean(patch.tileHorizontal);
  if (patch?.tileVertical != null) prompt.tileVertical = Boolean(patch.tileVertical);
  if (patch?.generationParams && typeof patch.generationParams === 'object') {
    prompt.generationParams = { ...patch.generationParams };
  }
  if (Array.isArray(patch?.tags)) prompt.tags = patch.tags.map(String);
  if (Array.isArray(patch?.itemIds)) prompt.itemIds = patch.itemIds.map(String);
  if (Array.isArray(patch?.generatedAssetRefs)) {
    prompt.generatedAssetRefs = normalizeAssetRefs(patch.generatedAssetRefs);
  }
  prompt.updatedAt = new Date().toISOString();
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}

export async function promptDeleteAction({ promptId, id } = {}) {
  const pid = promptId || id;
  const library = await loadLibrary();
  if (!library.prompts.some((p) => p.id === pid)) fail('NOT_FOUND', `Unknown prompt: ${pid}`);
  library.prompts = library.prompts.filter((p) => p.id !== pid);
  for (const item of library.items) {
    item.associatedPromptIds = item.associatedPromptIds.filter((x) => x !== pid);
  }
  const next = await saveLibrary(library);
  return { ok: true, library: next };
}
