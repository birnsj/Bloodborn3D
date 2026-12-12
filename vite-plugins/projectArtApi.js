import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import {
  IMAGE_EXTENSIONS,
  createArtItem,
  normalizeAssetRefs,
  sanitizePathSegment,
  toPosixPath,
} from '../src/editor/projectArt/schema.js';
import {
  analyzeAssetPromptRequest,
  composeTemplateAssetPrompt,
  getVisionCapability,
} from '../src/editor/projectArt/visionProvider.js';
import { readStagingFile } from '../src/dev/openart/openArtSession.js';
import {
  DEFAULT_JSON_BODY_LIMIT,
  DEFAULT_UPLOAD_LIMIT,
  detectImageMagic,
  extensionForImageMagic,
  isLocalDevHost,
  readBodyBufferLimited,
  readBodyLimited,
  resolveContainedPath,
  atomicWriteFile,
} from './fsSafety.js';
import {
  ART_ROOT,
  STAGING_ROOT,
  withLibraryLock,
  ensureRoot,
  loadLibrary,
  saveLibrary,
  newId,
  fail,
  resolveUserPath,
  relativeFromArt,
  uniqueFileName,
} from './projectArtStore.js';
import {
  buildFolderTree,
  listFolderAction,
  searchAction,
  mkdirAction,
  renameAction,
  moveAction,
  copyAction,
  deleteAction,
  itemUpdateAction,
  collectionCreateAction,
  collectionUpdateAction,
  collectionDeleteAction,
  referenceSetCreateAction,
  referenceSetUpdateAction,
  referenceSetDeleteAction,
  promptCreateAction,
  promptUpdateAction,
  promptDeleteAction,
} from './projectArtLibraryOps.js';

// Public surface kept stable for importers of this module.
export {
  setActiveProjectArtDir,
  getActiveProjectArtDir,
  __testResetProjectArtRoot,
} from './projectArtStore.js';

export function projectArtApiPlugin() {
  return {
    name: 'bloodbound-project-art-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/project-art', async (req, res) => {
        if (!isLocalDevHost(req)) {
          sendJson(res, 403, {
            ok: false,
            error: 'Project Art API is restricted to localhost during development',
          });
          return;
        }
        await withLibraryLock(async () => {
          try {
            const url = new URL(req.url || '/', 'http://localhost');
            const action = url.searchParams.get('action') || '';

            if (req.method === 'GET' && action === 'meta') {
              sendJson(res, 200, { ok: true, library: await loadLibrary() });
              return;
            }
            if (req.method === 'GET' && action === 'tree') {
              await ensureRoot();
              const root = await buildFolderTree(ART_ROOT, '');
              sendJson(res, 200, {
                ok: true,
                tree: root.children,
                rootCount: root.count,
              });
              return;
            }
            if (req.method === 'GET' && action === 'list') {
              sendJson(res, 200, await listFolderAction(url.searchParams.get('path') || ''));
              return;
            }
            if (req.method === 'GET' && action === 'image') {
              await serveImage(res, url.searchParams.get('path'));
              return;
            }
            if (req.method === 'GET' && action === 'vision-capability') {
              sendJson(res, 200, { ok: true, capability: getVisionCapability() });
              return;
            }
            if (req.method === 'GET' && action === 'search') {
              sendJson(res, 200, await searchAction(url.searchParams.get('q') || ''));
              return;
            }

            if (req.method === 'POST' && action === 'mkdir') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await mkdirAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'rename') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await renameAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'move') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await moveAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'copy') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await copyAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'delete') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await deleteAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'item-update') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await itemUpdateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'collection-create') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await collectionCreateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'collection-update') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await collectionUpdateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'collection-delete') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await collectionDeleteAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'reference-set-create') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await referenceSetCreateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'reference-set-update') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await referenceSetUpdateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'reference-set-delete') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await referenceSetDeleteAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'prompt-create') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await promptCreateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'prompt-update') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await promptUpdateAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'prompt-delete') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await promptDeleteAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'compose-prompt') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await composePromptAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'analyze-prompt') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await analyzePromptAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'stage-references') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await stageReferencesAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'save-from-staging') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await saveFromStagingAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'attach-asset') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await attachAssetAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'open-folder') {
              const body = JSON.parse(await readBody(req));
              sendJson(res, 200, await openFolderAction(body));
              return;
            }
            if (req.method === 'POST' && action === 'import') {
              await importAction(req, res, url);
              return;
            }

            sendJson(res, 405, { ok: false, error: 'Method or action not allowed', action });
          } catch (err) {
            const code = err.code === 'BODY_TOO_LARGE' ? 413
              : err.code === 'NOT_FOUND' || err.code === 'MISSING_IMAGE' ? 404
                : err.code === 'INVALID'
                  || err.code === 'PATH_INVALID'
                  || err.code === 'PATH_TRAVERSAL'
                  || err.code === 'REF_LIMIT'
                  ? 400
                  : 500;
            sendJson(res, code, {
              ok: false,
              error: String(err.message || err),
              code: err.code || 'PROJECT_ART_ERROR',
              dropped: err.dropped || undefined,
            });
          }
        });
      });
    },
  };
}

async function composePromptAction({
  itemIds = [],
  assetCategory = 'other',
  instruction = '',
  tileHorizontal = false,
  tileVertical = false,
} = {}) {
  const library = await loadLibrary();
  const ids = Array.isArray(itemIds) ? itemIds.map(String) : [];
  const referenceTitles = ids
    .map((id) => library.items.find((i) => i.id === id)?.title)
    .filter(Boolean);
  const composed = composeTemplateAssetPrompt({
    assetCategory,
    instruction,
    tileHorizontal,
    tileVertical,
    referenceTitles,
  });
  return {
    ok: true,
    source: 'template',
    promptText: composed.promptText,
    notes: composed.notes,
    assetCategory: composed.assetCategory,
    itemIds: ids,
  };
}

async function analyzePromptAction(body = {}) {
  const library = await loadLibrary();
  const ids = Array.isArray(body.itemIds) ? body.itemIds.map(String) : [];
  const referenceTitles = ids
    .map((id) => library.items.find((i) => i.id === id)?.title)
    .filter(Boolean);
  return analyzeAssetPromptRequest({
    ...body,
    referenceTitles: body.referenceTitles || referenceTitles,
  });
}

/**
 * Copy reference images into .openart-staging. Never silently drop —
 * if maxRefs is exceeded, return error listing which would be dropped.
 */
async function stageReferencesAction({ itemIds = [], maxRefs = null } = {}) {
  const library = await loadLibrary();
  const ids = Array.isArray(itemIds) ? itemIds.map(String) : [];
  if (!ids.length) fail('INVALID', 'itemIds required');

  const items = [];
  for (const id of ids) {
    const item = library.items.find((i) => i.id === id);
    if (!item) fail('NOT_FOUND', `Unknown item: ${id}`);
    if (!item.relativePath) fail('MISSING_IMAGE', `Item has no path: ${id}`);
    items.push(item);
  }

  const limit = maxRefs == null || maxRefs === '' ? null : Number(maxRefs);
  if (limit != null && Number.isFinite(limit) && limit >= 0 && items.length > limit) {
    const kept = items.slice(0, limit).map((i) => i.id);
    const dropped = items.slice(limit).map((i) => ({
      id: i.id,
      title: i.title,
      relativePath: i.relativePath,
    }));
    fail(
      'REF_LIMIT',
      `Too many references: ${items.length} requested, maxRefs=${limit}. Would drop: ${dropped.map((d) => d.id).join(', ')}`,
      { dropped, kept },
    );
  }

  await fs.mkdir(STAGING_ROOT, { recursive: true });
  const staged = [];
  for (const item of items) {
    const abs = resolveUserPath(item.relativePath);
    let buffer;
    try {
      buffer = await fs.readFile(abs);
    } catch (err) {
      if (err.code === 'ENOENT') fail('MISSING_IMAGE', `Image missing: ${item.relativePath}`);
      throw err;
    }
    const ext = path.extname(item.relativePath).toLowerCase() || '.png';
    const stagingId = `aref_${Date.now().toString(36)}_${randomBytes(3).toString('hex')}`;
    const fileName = `${stagingId}${ext}`;
    const absolutePath = path.join(STAGING_ROOT, fileName);
    await atomicWriteFile(absolutePath, buffer);
    staged.push({
      itemId: item.id,
      stagingId,
      fileName,
      originalName: path.basename(item.relativePath),
      absolutePath,
      bytes: buffer.length,
    });
  }
  return { ok: true, staged };
}

async function saveFromStagingAction({
  stagingId = null,
  fileName = null,
  folderPath = '',
  title = 'Generated art',
  provenance = null,
  promptId = null,
  itemIds = null,
  metadata = null,
} = {}) {
  const library = await loadLibrary();
  const folderRel = toPosixPath(folderPath || '');
  const destDir = resolveUserPath(folderRel);
  await fs.mkdir(destDir, { recursive: true });

  let buffer;
  let sourceName = 'generated.png';
  if (stagingId) {
    const { meta, absolutePath } = await readStagingFile(stagingId, { stagingRoot: STAGING_ROOT });
    buffer = await fs.readFile(absolutePath);
    sourceName = meta.fileName || path.basename(absolutePath);
  } else if (fileName) {
    const safe = path.basename(String(fileName));
    const abs = resolveContainedPath(STAGING_ROOT, safe);
    buffer = await fs.readFile(abs);
    sourceName = safe;
  } else {
    fail('INVALID', 'stagingId or fileName required');
  }

  const magic = detectImageMagic(buffer);
  if (!magic) fail('INVALID', 'Unrecognized image signature');
  const ext = extensionForImageMagic(magic) || path.extname(sourceName) || '.png';
  const base = sanitizePathSegment(title || path.basename(sourceName, path.extname(sourceName)));
  const uniqueName = await uniqueFileName(destDir, `${base}${ext}`);
  const destAbs = path.join(destDir, uniqueName);
  await atomicWriteFile(destAbs, buffer);
  const relativePath = relativeFromArt(destAbs);

  const submittedPrompt = String(
    metadata?.originalGenerationPrompt
    || metadata?.generationPrompt
    || '',
  );
  const item = createArtItem({
    id: newId('art'),
    relativePath,
    title,
    description: metadata?.description || '',
    architecturalStyle: metadata?.architecturalStyle || '',
    materials: metadata?.materials || '',
    colorPalette: metadata?.colorPalette || '',
    lighting: metadata?.lighting || '',
    atmosphere: metadata?.atmosphere || '',
    distinctiveElements: metadata?.distinctiveElements || '',
    tags: metadata?.tags || [],
    generationPrompt: metadata?.generationPrompt || submittedPrompt,
    originalGenerationPrompt: submittedPrompt,
    provenance: provenance || {
      source: 'openart',
      stagingId: stagingId || null,
      fileName: sourceName,
      savedAt: new Date().toISOString(),
    },
  });
  if (promptId) {
    item.associatedPromptIds = [String(promptId)];
    const prompt = library.prompts.find((p) => p.id === promptId);
    if (prompt && !prompt.itemIds.includes(item.id)) {
      prompt.itemIds.push(item.id);
      prompt.updatedAt = new Date().toISOString();
    }
  }
  if (Array.isArray(itemIds)) {
    // Optional: link related reference item ids into tags/provenance only.
    item.provenance = {
      ...item.provenance,
      referenceItemIds: itemIds.map(String),
    };
  }
  library.items.push(item);
  const next = await saveLibrary(library);
  return { ok: true, library: next, itemId: item.id, relativePath };
}

async function attachAssetAction({
  itemId = null,
  promptId = null,
  itemIds = null,
  asset = null,
} = {}) {
  if (!asset?.id || !asset?.kind) fail('INVALID', 'asset.id and asset.kind are required');
  const library = await loadLibrary();
  const targetIds = itemId
    ? [itemId]
    : Array.isArray(itemIds) ? itemIds.map(String) : [];
  if (!targetIds.length && !promptId) {
    fail('INVALID', 'itemId/itemIds or promptId required');
  }
  const now = new Date().toISOString();
  const refs = [];
  for (const id of targetIds) {
    const item = library.items.find((i) => i.id === id);
    if (!item) fail('NOT_FOUND', `Unknown item: ${id}`);
    const ref = normalizeAssetRefs([{
      id: String(asset.id),
      kind: String(asset.kind),
      name: String(asset.name || asset.id),
      itemId: item.id,
      conceptId: item.id,
      promptId: promptId || null,
      attachedAt: now,
    }])[0];
    const existing = Array.isArray(item.generatedAssetRefs) ? item.generatedAssetRefs : [];
    item.generatedAssetRefs = normalizeAssetRefs([
      ...existing.filter((r) => !(r.id === ref.id && r.kind === ref.kind)),
      ref,
    ]);
    item.updatedAt = now;
    refs.push(ref);
  }
  if (promptId) {
    const prompt = library.prompts.find((p) => p.id === promptId);
    if (!prompt) fail('NOT_FOUND', `Unknown prompt: ${promptId}`);
    const ref = normalizeAssetRefs([{
      id: String(asset.id),
      kind: String(asset.kind),
      name: String(asset.name || asset.id),
      itemId: targetIds[0] || null,
      promptId,
      attachedAt: now,
    }])[0];
    const prefs = Array.isArray(prompt.generatedAssetRefs) ? prompt.generatedAssetRefs : [];
    prompt.generatedAssetRefs = normalizeAssetRefs([
      ...prefs.filter((r) => !(r.id === ref.id && r.kind === ref.kind)),
      ref,
    ]);
    prompt.updatedAt = now;
    if (!refs.length) refs.push(ref);
  }
  const next = await saveLibrary(library);
  return { ok: true, library: next, refs };
}

async function openFolderAction({ path: targetPath = '' } = {}) {
  const rel = toPosixPath(targetPath || '');
  let abs;
  if (!rel) {
    abs = ART_ROOT;
  } else {
    abs = resolveUserPath(rel, { allowBbArt: false });
  }
  let selectFile = false;
  try {
    const st = await fs.stat(abs);
    selectFile = st.isFile();
  } catch (err) {
    if (err.code === 'ENOENT') fail('NOT_FOUND', `Path not found: ${rel || '/'}`);
    throw err;
  }

  if (process.platform === 'win32') {
    if (selectFile) {
      spawn('explorer.exe', [`/select,${abs}`], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('explorer.exe', [abs], { detached: true, stdio: 'ignore' }).unref();
    }
  } else if (process.platform === 'darwin') {
    const args = selectFile ? ['-R', abs] : [abs];
    spawn('open', args, { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [selectFile ? path.dirname(abs) : abs], { detached: true, stdio: 'ignore' }).unref();
  }
  return { ok: true, path: rel || '', absolutePath: abs };
}

async function importAction(req, res, url) {
  const folderRel = toPosixPath(url.searchParams.get('folder') || '');
  const title = url.searchParams.get('title') || '';
  // Starting tags chosen by the editor (folder + filename words); the user can edit them later.
  const tags = (url.searchParams.get('tags') || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 24);
  const originalName = path.basename(url.searchParams.get('name') || 'import.png');
  const ext = path.extname(originalName).toLowerCase() || '.png';
  if (!IMAGE_EXTENSIONS.includes(ext)) {
    sendJson(res, 400, { ok: false, error: `Unsupported image type: ${ext}`, code: 'INVALID' });
    return;
  }
  const buffer = await readBodyBuffer(req);
  if (!buffer.length) {
    sendJson(res, 400, { ok: false, error: 'Empty upload', code: 'INVALID' });
    return;
  }
  const magic = detectImageMagic(buffer);
  if (!magic) {
    sendJson(res, 400, { ok: false, error: 'Unrecognized image signature', code: 'INVALID' });
    return;
  }
  const magicExt = extensionForImageMagic(magic) || ext;
  const destDir = resolveUserPath(folderRel);
  await fs.mkdir(destDir, { recursive: true });
  const base = sanitizePathSegment(path.basename(originalName, path.extname(originalName)));
  const uniqueName = await uniqueFileName(destDir, `${base}${magicExt}`);
  const destAbs = path.join(destDir, uniqueName);
  await atomicWriteFile(destAbs, buffer);
  const relativePath = relativeFromArt(destAbs);
  const library = await loadLibrary();
  const item = createArtItem({
    id: newId('art'),
    relativePath,
    title: title || path.basename(uniqueName, path.extname(uniqueName)),
    tags,
    provenance: { source: 'import', originalName, savedAt: new Date().toISOString() },
  });
  library.items.push(item);
  const next = await saveLibrary(library);
  sendJson(res, 200, { ok: true, library: next, itemId: item.id, relativePath });
}

async function serveImage(res, relPath) {
  try {
    const abs = resolveUserPath(relPath, { allowBbArt: true });
    // Images may live under project-art (user folders) — still reject path traversal.
    const buf = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    const type = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
      : ext === '.webp' ? 'image/webp'
        : ext === '.gif' ? 'image/gif'
          : 'image/png';
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'no-store');
    res.end(buf);
  } catch (err) {
    sendJson(res, err.code === 'INVALID' || err.code === 'PATH_TRAVERSAL' || err.code === 'PATH_INVALID' ? 400 : 404, {
      ok: false,
      error: err.message || 'Image not found',
      code: err.code === 'INVALID' || err.code === 'PATH_TRAVERSAL' || err.code === 'PATH_INVALID'
        ? err.code
        : 'MISSING_IMAGE',
    });
  }
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return readBodyLimited(req, DEFAULT_JSON_BODY_LIMIT);
}

function readBodyBuffer(req, limit = DEFAULT_UPLOAD_LIMIT) {
  return readBodyBufferLimited(req, limit);
}
