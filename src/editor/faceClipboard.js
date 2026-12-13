/**
 * Session clipboard for face eyedropper actions (Get / Assign Material and UV).
 * Not persisted — cleared on reload. Module-level so a Get on one face can Assign
 * on the next right-click without React state.
 */

/** @type {string|null} */
let materialId = null;

/** @type {{ scale: { x: number, y: number }, offset: { x: number, y: number }, rotation: number } | null} */
let surfaceUv = null;

export function getFaceClipboardMaterialId() {
  return materialId;
}

export function setFaceClipboardMaterialId(id) {
  materialId = id ? String(id) : null;
  return materialId;
}

export function getFaceClipboardUv() {
  return surfaceUv ? structuredClone(surfaceUv) : null;
}

export function setFaceClipboardUv(uv) {
  if (!uv || typeof uv !== 'object') {
    surfaceUv = null;
    return null;
  }
  surfaceUv = {
    scale: {
      x: Number.isFinite(uv.scale?.x) ? uv.scale.x : 1,
      y: Number.isFinite(uv.scale?.y) ? uv.scale.y : 1,
    },
    offset: {
      x: Number.isFinite(uv.offset?.x) ? uv.offset.x : 0,
      y: Number.isFinite(uv.offset?.y) ? uv.offset.y : 0,
    },
    rotation: Number.isFinite(uv.rotation) ? uv.rotation : 0,
  };
  return getFaceClipboardUv();
}

/** Test helper — not used by the editor. */
export function clearFaceClipboard() {
  materialId = null;
  surfaceUv = null;
}
