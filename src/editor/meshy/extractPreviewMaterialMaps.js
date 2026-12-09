/**
 * Pull PBR map images off a loaded Three.js mesh tree for preview UI.
 * Returns albedo / normal / roughness / metallic / specular / AO / emission.
 * Packed glTF metal-rough (and optional AO) textures are split into channels
 * so Roughness / Metallic / AO each show their own grayscale map.
 */

/** @typedef {{ id: string, label: string, gltf: string }} PreviewMapSlot */

/** @type {readonly PreviewMapSlot[]} */
export const PREVIEW_MATERIAL_MAP_SLOTS = Object.freeze([
  Object.freeze({ id: 'albedo', label: 'Albedo', gltf: 'map' }),
  Object.freeze({ id: 'normal', label: 'Normal', gltf: 'normalMap' }),
  Object.freeze({ id: 'roughness', label: 'Roughness', gltf: 'roughnessMap' }),
  Object.freeze({ id: 'metallic', label: 'Metallic', gltf: 'metalnessMap' }),
  Object.freeze({ id: 'specular', label: 'Specular', gltf: 'specularMap' }),
  Object.freeze({ id: 'ao', label: 'AO', gltf: 'aoMap' }),
  Object.freeze({ id: 'emission', label: 'Emission', gltf: 'emissiveMap' }),
]);

const MAX_EDGE = 512;

/**
 * @param {unknown} image
 * @returns {boolean}
 */
function hasDrawableSize(image) {
  if (!image) return false;
  const w = image.width || image.videoWidth || 0;
  const h = image.height || image.videoHeight || 0;
  return w > 0 && h > 0;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} w
 * @param {number} h
 */
function fillChecker(ctx, w, h) {
  ctx.fillStyle = '#1a1f28';
  ctx.fillRect(0, 0, w, h);
  const tile = 8;
  ctx.fillStyle = '#0a0e14';
  for (let y = 0; y < h; y += tile) {
    for (let x = 0; x < w; x += tile) {
      if (((x / tile) + (y / tile)) % 2 === 0) ctx.fillRect(x, y, tile, tile);
    }
  }
}

/**
 * @param {unknown} image
 * @returns {{ canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, w: number, h: number }|null}
 */
function drawImageToCanvas(image) {
  if (!hasDrawableSize(image) || typeof document === 'undefined') return null;
  const srcW = image.width || image.videoWidth || 0;
  const srcH = image.height || image.videoHeight || 0;
  const scale = Math.min(1, MAX_EDGE / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext?.('2d');
  if (!ctx || typeof ctx.drawImage !== 'function') return null;
  try {
    ctx.drawImage(image, 0, 0, w, h);
    return { canvas, ctx, w, h };
  } catch {
    return null;
  }
}

/**
 * @param {import('three').Texture|null|undefined} texture
 * @param {'rgb'|'r'|'g'|'b'} [channel]
 * @returns {string|null} data URL or null
 */
export function textureToDataUrl(texture, channel = 'rgb') {
  if (!texture) return null;
  const image = texture.image;
  if (!hasDrawableSize(image)) return null;

  const fallbackSrc = () => {
    if (channel !== 'rgb') return null;
    if (typeof image?.src === 'string' && image.src && !image.src.startsWith('blob:')) {
      return image.src;
    }
    return null;
  };

  const drawn = drawImageToCanvas(image);
  if (!drawn) return fallbackSrc();
  const { canvas, ctx, w, h } = drawn;

  try {
    if (channel !== 'rgb') {
      const data = ctx.getImageData(0, 0, w, h);
      const px = data.data;
      const idx = channel === 'r' ? 0 : channel === 'g' ? 1 : 2;
      for (let i = 0; i < px.length; i += 4) {
        const v = px[i + idx];
        px[i] = v;
        px[i + 1] = v;
        px[i + 2] = v;
        px[i + 3] = 255;
      }
      ctx.putImageData(data, 0, 0);
      return canvas.toDataURL('image/png');
    }

    // Checker behind so transparent atlases still read.
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const octx = out.getContext('2d');
    if (!octx) return canvas.toDataURL('image/png');
    fillChecker(octx, w, h);
    octx.drawImage(canvas, 0, 0);
    return out.toDataURL('image/png');
  } catch {
    return fallbackSrc();
  }
}

/**
 * @param {import('three').Object3D|null|undefined} root
 * @returns {import('three').Texture[]}
 */
function collectSlotTextures(root) {
  const out = [];
  if (!root || typeof root.traverse !== 'function') return out;
  root.traverse((obj) => {
    if (!obj?.isMesh && !obj?.isSkinnedMesh) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const slot of PREVIEW_MATERIAL_MAP_SLOTS) {
        const tex = mat[slot.gltf];
        if (tex?.isTexture) out.push(tex);
      }
    }
  });
  return out;
}

/**
 * Wait until GLTF texture images have dimensions (decode may lag load).
 * @param {import('three').Object3D|null|undefined} root
 * @param {number} [timeoutMs]
 */
export async function waitForPreviewMaterialMaps(root, timeoutMs = 2500) {
  const textures = collectSlotTextures(root);
  if (!textures.length) return;
  const started = Date.now();
  await Promise.all(textures.map((tex) => new Promise((resolve) => {
    const image = tex.image;
    if (hasDrawableSize(image)) {
      resolve();
      return;
    }
    const done = () => resolve();
    if (image && typeof image.addEventListener === 'function') {
      image.addEventListener('load', done, { once: true });
      image.addEventListener('error', done, { once: true });
    }
    const poll = () => {
      if (hasDrawableSize(tex.image) || Date.now() - started > timeoutMs) {
        done();
        return;
      }
      setTimeout(poll, 50);
    };
    poll();
  })));
}

/**
 * @param {import('three').Material} mat
 * @returns {Map<string, import('three').Texture>}
 */
function texturesBySlot(mat) {
  /** @type {Map<string, import('three').Texture>} */
  const map = new Map();
  for (const slot of PREVIEW_MATERIAL_MAP_SLOTS) {
    const tex = mat[slot.gltf];
    if (tex?.isTexture) map.set(slot.id, tex);
  }
  return map;
}

/**
 * glTF metal-rough packing: G=roughness, B=metallic. Shared occlusion often uses R.
 * @param {Map<string, import('three').Texture>} bySlot
 * @param {string} slotId
 * @returns {'rgb'|'r'|'g'|'b'}
 */
export function channelForPackedSlot(bySlot, slotId) {
  const rough = bySlot.get('roughness');
  const metal = bySlot.get('metallic');
  const ao = bySlot.get('ao');
  const packed = rough && metal && rough === metal;
  if (slotId === 'roughness' && packed) return 'g';
  if (slotId === 'metallic' && packed) return 'b';
  if (slotId === 'ao' && ao && rough && ao === rough) return 'r';
  if (slotId === 'ao' && ao && metal && ao === metal) return 'r';
  return 'rgb';
}

/**
 * First material's maps, with packed ORM channels split when shared.
 * Always returns every known slot (url null when the mesh has no map).
 * @param {import('three').Object3D|null|undefined} root
 * @returns {Array<{ id: string, label: string, url: string|null, width: number, height: number, note?: string }>}
 */
export function extractPreviewMaterialMaps(root) {
  /** @type {Map<string, { id: string, label: string, url: string|null, width: number, height: number, note?: string }>} */
  const found = new Map();

  if (root && typeof root.traverse === 'function') {
    root.traverse((obj) => {
      if (found.size) return;
      if (!obj?.isMesh && !obj?.isSkinnedMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (!mat) continue;
        const bySlot = texturesBySlot(mat);
        if (!bySlot.size) continue;
        for (const slot of PREVIEW_MATERIAL_MAP_SLOTS) {
          const tex = bySlot.get(slot.id);
          if (!tex) continue;
          const channel = channelForPackedSlot(bySlot, slot.id);
          const url = textureToDataUrl(tex, channel);
          if (!url) continue;
          const image = tex.image;
          found.set(slot.id, {
            id: slot.id,
            label: slot.label,
            url,
            width: image?.width || image?.videoWidth || 0,
            height: image?.height || image?.videoHeight || 0,
            note: channel !== 'rgb' ? `Channel ${channel.toUpperCase()} (packed)` : undefined,
          });
        }
        break;
      }
    });
  }

  return PREVIEW_MATERIAL_MAP_SLOTS.map((slot) => found.get(slot.id) || {
    id: slot.id,
    label: slot.label,
    url: null,
    width: 0,
    height: 0,
    note: 'Not on this mesh',
  });
}

/**
 * Only slots that have a preview URL (for compact strips).
 * @param {import('three').Object3D|null|undefined} root
 */
export function extractPresentPreviewMaterialMaps(root) {
  return extractPreviewMaterialMaps(root).filter((m) => m.url);
}
