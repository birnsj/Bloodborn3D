/**
 * Client for the development-only project asset API (/api/assets).
 */

export async function fetchAssetRegistry() {
  const res = await fetch('/api/assets?action=registry');
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load asset registry: ${res.status}`);
  }
  return res.json();
}

/** Select the asset's file in Windows Explorer (dev server opens it on this machine). */
export async function revealAssetInExplorer(id) {
  const res = await fetch('/api/assets?action=reveal-in-explorer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Could not open Explorer: ${res.status}`);
  }
  return res.json();
}

export async function fetchMaterialDefinition(id) {
  const res = await fetch(`/api/assets?action=material&id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load material: ${res.status}`);
  }
  return res.json();
}

export async function importTextureFile(file, {
  name = null,
  tags = [],
  folder = null,
} = {}) {
  const qs = new URLSearchParams({
    action: 'import-texture',
    name: file.name || 'import.png',
  });
  if (name) qs.set('assetName', name);
  if (folder) qs.set('folder', folder);
  if (tags?.length) qs.set('tags', tags.join(','));
  const res = await fetch(`/api/assets?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Texture import failed: ${res.status}`);
  }
  return res.json();
}

/** Overwrite an existing registered texture's bytes (keeps id/path). */
export async function replaceTextureFile(id, file) {
  const res = await fetch(
    `/api/assets?action=replace-texture&id=${encodeURIComponent(id)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Texture replace failed: ${res.status}`);
  }
  return res.json();
}

/**
 * Import a mesh into the registry.
 * @param {Blob|File} fileOrBlob production GLB/GLTF bytes (or legacy direct upload)
 * @param {{ fileName?: string, assetName?: string, tags?: string[], meta?: object }} [options]
 */
export async function importMeshFile(fileOrBlob, options = {}) {
  const fileName = options.fileName || fileOrBlob?.name || 'import.glb';
  const qs = new URLSearchParams({
    action: 'import-mesh',
    name: fileName,
  });
  if (options.assetName) qs.set('assetName', options.assetName);
  if (options.folder) qs.set('folder', options.folder);
  if (options.tags?.length) qs.set('tags', options.tags.join(','));
  if (options.meta && typeof options.meta === 'object') {
    qs.set('meta', JSON.stringify(options.meta));
  }
  const res = await fetch(`/api/assets?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: fileOrBlob,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Mesh import failed: ${res.status}`);
  }
  return res.json();
}

/** Store the pre-normalization source file alongside a mesh asset (non-destructive). */
export async function storeMeshSourceOriginal(assetId, file, { extension = null } = {}) {
  const ext = extension || (file?.name ? file.name.match(/(\.[^.]+)$/)?.[1] : null) || '.bin';
  const qs = new URLSearchParams({
    action: 'mesh-source',
    id: assetId,
    ext,
  });
  const res = await fetch(`/api/assets?${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Mesh source store failed: ${res.status}`);
  }
  return res.json();
}

/** Patch mesh asset meta (derived links, inspect stats) without replacing bytes. */
export async function patchMeshAssetMeta(assetId, metaPatch = {}) {
  const res = await fetch(
    `/api/assets?action=patch-mesh-meta&id=${encodeURIComponent(assetId)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meta: metaPatch }),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Mesh meta patch failed: ${res.status}`);
  }
  return res.json();
}

/** Patch texture asset meta (sampler / transform) without replacing bytes. */
export async function patchTextureAssetMeta(assetId, metaPatch = {}) {
  const res = await fetch(
    `/api/assets?action=patch-texture-meta&id=${encodeURIComponent(assetId)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ meta: metaPatch }),
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Texture meta patch failed: ${res.status}`);
  }
  return res.json();
}

/** Rename an asset's display name (id and file path stay the same). */
export async function renameAsset(assetId, name) {
  const res = await fetch('/api/assets?action=rename-asset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: assetId, name }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Asset rename failed: ${res.status}`);
  }
  return res.json();
}

/** Duplicate a texture or mesh (new id + copied file). */
export async function duplicateBinaryAsset(assetId) {
  const res = await fetch('/api/assets?action=duplicate-asset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: assetId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Asset duplicate failed: ${res.status}`);
  }
  return res.json();
}

/** Upload a browser-baked PNG thumbnail for a mesh asset. */
export async function uploadMeshPreview(id, blob) {
  const res = await fetch(
    `/api/assets?action=mesh-preview&id=${encodeURIComponent(id)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Mesh preview upload failed: ${res.status}`);
  }
  return res.json();
}

/** Upload a browser-captured PNG thumbnail for a material asset. */
export async function uploadMaterialPreview(id, blob) {
  const res = await fetch(
    `/api/assets?action=material-preview&id=${encodeURIComponent(id)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Material preview upload failed: ${res.status}`);
  }
  return res.json();
}

/** Upload a browser-baked PNG thumbnail for a prefab asset. */
export async function uploadPrefabPreview(id, blob) {
  const res = await fetch(
    `/api/assets?action=prefab-preview&id=${encodeURIComponent(id)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: blob,
    },
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Prefab preview upload failed: ${res.status}`);
  }
  return res.json();
}

export async function createMaterial(definition) {
  const res = await fetch('/api/assets?action=create-material', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create material failed: ${res.status}`);
  }
  return res.json();
}

/** Bake sphere PNGs for materials that still use the diagonal swatch fallback. */
export async function bakeMissingMaterialPreviews() {
  const res = await fetch('/api/assets?action=bake-missing-material-previews', {
    method: 'POST',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Material preview bake failed: ${res.status}`);
  }
  return res.json();
}

export async function updateMaterial(id, definition) {
  const res = await fetch(`/api/assets?action=material&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update material failed: ${res.status}`);
  }
  return res.json();
}

export async function fetchPrefabDefinition(id) {
  const res = await fetch(`/api/assets?action=prefab&id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load prefab: ${res.status}`);
  }
  return res.json();
}

export async function fetchLensflareDefinition(id) {
  const res = await fetch(`/api/assets?action=lensflare&id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load lensflare: ${res.status}`);
  }
  return res.json();
}

export async function createLensflare(definition) {
  const res = await fetch('/api/assets?action=create-lensflare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create lensflare failed: ${res.status}`);
  }
  return res.json();
}

export async function updateLensflare(id, definition) {
  const res = await fetch(`/api/assets?action=lensflare&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update lensflare failed: ${res.status}`);
  }
  return res.json();
}

export async function fetchParticleDefinition(id) {
  const res = await fetch(`/api/assets?action=particle&id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load particle system: ${res.status}`);
  }
  return res.json();
}

export async function createParticle(definition) {
  const res = await fetch('/api/assets?action=create-particle', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create particle system failed: ${res.status}`);
  }
  return res.json();
}

export async function updateParticle(id, definition) {
  const res = await fetch(`/api/assets?action=particle&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update particle system failed: ${res.status}`);
  }
  return res.json();
}

// Skybox definitions live in the registry meta (full sky), so there is no fetch.
export async function createSkybox(definition) {
  const res = await fetch('/api/assets?action=create-skybox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create skybox failed: ${res.status}`);
  }
  return res.json();
}

export async function deleteSkybox(id) {
  const res = await fetch('/api/assets?action=delete-skybox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Delete skybox failed: ${res.status}`);
  }
  return res.json();
}

export async function updateSkybox(id, definition) {
  const res = await fetch(`/api/assets?action=skybox&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update skybox failed: ${res.status}`);
  }
  return res.json();
}

export async function fetchControllerDefinition(id) {
  const res = await fetch(`/api/assets?action=controller&id=${encodeURIComponent(id)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Failed to load controller: ${res.status}`);
  }
  return res.json();
}

export async function createController(definition) {
  const res = await fetch('/api/assets?action=create-controller', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create controller failed: ${res.status}`);
  }
  return res.json();
}

export async function updateController(id, definition) {
  const res = await fetch(`/api/assets?action=controller&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update controller failed: ${res.status}`);
  }
  return res.json();
}

export async function createPrefab(definition) {
  const res = await fetch('/api/assets?action=create-prefab', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Create prefab failed: ${res.status}`);
  }
  return res.json();
}

export async function updatePrefab(id, definition) {
  const res = await fetch(`/api/assets?action=prefab&id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(definition || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Update prefab failed: ${res.status}`);
  }
  return res.json();
}

/**
 * Mutate Content Browser virtual folders (create / rename / delete / move / reorder / move-asset).
 * Persists into public/assets/registry.json via the dev asset API.
 */
export async function runAssetFolderOp(op) {
  const res = await fetch('/api/assets?action=folder-op', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(op || {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Folder operation failed: ${res.status}`);
  }
  return res.json();
}

/** Persist Materials workspace library layout (categories + item order). */
export async function saveMaterialLibrary(materialLibrary) {
  const res = await fetch('/api/assets?action=material-library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ materialLibrary: materialLibrary || {} }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Material library save failed: ${res.status}`);
  }
  return res.json();
}

/** Persist Materials workspace texture library layout (categories + item order). */
export async function saveTextureLibrary(textureLibrary) {
  const res = await fetch('/api/assets?action=texture-library', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ textureLibrary: textureLibrary || {} }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Texture library save failed: ${res.status}`);
  }
  return res.json();
}

/** Public URL for a registry-relative asset path. */
export function publicAssetUrl(relPath) {
  if (!relPath) return null;
  if (relPath.startsWith('http') || relPath.startsWith('/') || relPath.startsWith('blob:')) {
    return relPath;
  }
  return `/assets/${relPath.replace(/^assets\//, '')}`;
}
