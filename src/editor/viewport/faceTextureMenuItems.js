/**
 * Face RMB → Get/Assign Material & UV, Edit Material, Face Texture submenu.
 * Kept out of Viewport.jsx to avoid growing that file.
 *
 * When `faceTargets` has more than one face (Shift multi-select), Assign /
 * Scale / Fit / Reset apply to every face. Get / Edit / Generate stay on the
 * clicked face (`faceTarget`).
 */
import { beginFaceGenerateTexture } from '../projectArt/faceTextureIntent.js';
import {
  getFaceClipboardMaterialId,
  getFaceClipboardUv,
  setFaceClipboardMaterialId,
  setFaceClipboardUv,
} from '../faceClipboard.js';
import { requestRevealAssetFolder } from '../assets/revealAssetFolder.js';

function resolveTargets(faceTarget, faceTargets) {
  if (Array.isArray(faceTargets) && faceTargets.length) {
    return faceTargets.filter((t) => t?.actorId && t?.surfaceId);
  }
  if (faceTarget?.actorId && faceTarget?.surfaceId) return [faceTarget];
  return [];
}

function faceLabel(targets, singular, plural) {
  if (targets.length > 1) return plural.replace('{n}', String(targets.length));
  return singular;
}

/**
 * @param {object} opts
 * @param {{ actorId: string, surfaceId: string } | null} opts.faceTarget
 * @param {Array<{ actorId: string, surfaceId: string }>} [opts.faceTargets]
 * @param {(target?: object) => string|null} [opts.getSelectedSurfaceMaterialId]
 * @param {(target?: object) => object|null} [opts.getSelectedSurfaceUv]
 * @param {(materialId?: string|null) => void} [opts.openMaterialEditor]
 * @param {(materialId: string|null, target: object) => void} [opts.assignSelectedSurfaceMaterial]
 * @param {(uv: object, target: object) => void} opts.assignSelectedSurfaceUv
 * @param {(target: object) => void} opts.resetSelectedSurfaceUv
 * @param {(axis: 'u'|'v', label: string) => void} opts.runFaceFit
 * @param {(msg: string) => void} opts.setStatus
 * @param {{ id?: string, type?: string }|null} [opts.selectedAsset] Content Browser selection
 * @returns {object[]}
 */
export function buildFaceTextureMenuItems({
  faceTarget,
  faceTargets = null,
  getSelectedSurfaceMaterialId,
  getSelectedSurfaceUv,
  openMaterialEditor,
  assignSelectedSurfaceMaterial,
  assignSelectedSurfaceUv,
  resetSelectedSurfaceUv,
  runFaceFit,
  setStatus,
  selectedAsset = null,
} = {}) {
  const targets = resolveTargets(faceTarget, faceTargets);
  if (!targets.length) return [];
  const primary = faceTarget?.actorId && faceTarget?.surfaceId ? faceTarget : targets[0];

  const materialId = getSelectedSurfaceMaterialId?.(primary) || null;
  const clipboardMaterialId = getFaceClipboardMaterialId();
  const clipboardUv = getFaceClipboardUv();
  const browserMaterialId = selectedAsset?.type === 'material' && selectedAsset?.id
    ? String(selectedAsset.id)
    : null;
  const applyAll = (fn) => {
    for (const t of targets) fn(t);
  };

  return [
    { id: 'sep-tex', separator: true },
    {
      id: 'face-get-material',
      label: 'Get Material',
      helpId: 'viewport.faceGetMaterial',
      disabled: !materialId,
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Face has no material to get');
          return;
        }
        setFaceClipboardMaterialId(materialId);
        setStatus?.(`Got material ${materialId}`);
      },
    },
    {
      id: 'face-assign-material',
      label: faceLabel(targets, 'Assign Material', 'Assign Material ({n} faces)'),
      helpId: 'viewport.faceAssignMaterial',
      disabled: !clipboardMaterialId || typeof assignSelectedSurfaceMaterial !== 'function',
      onSelect: () => {
        const id = getFaceClipboardMaterialId();
        if (!id) {
          setStatus?.('Get Material on a face first');
          return;
        }
        applyAll((t) => assignSelectedSurfaceMaterial?.(id, t));
        setStatus?.(targets.length > 1
          ? `${targets.length} faces: assigned ${id}`
          : `Face ${primary.surfaceId}: assigned ${id}`);
      },
    },
    {
      id: 'face-assign-selected-material',
      label: faceLabel(targets, 'Assign Selected Material', 'Assign Selected Material ({n} faces)'),
      helpId: 'viewport.faceAssignSelectedMaterial',
      disabled: !browserMaterialId || typeof assignSelectedSurfaceMaterial !== 'function',
      onSelect: () => {
        if (!browserMaterialId) {
          setStatus?.('Select a material in the Content Browser first');
          return;
        }
        applyAll((t) => assignSelectedSurfaceMaterial?.(browserMaterialId, t));
        setStatus?.(targets.length > 1
          ? `${targets.length} faces: assigned ${browserMaterialId}`
          : `Face ${primary.surfaceId}: assigned ${browserMaterialId}`);
      },
    },
    {
      id: 'face-navigate-current-material',
      label: 'Navigate to Current Material',
      helpId: 'viewport.faceNavigateCurrentMaterial',
      disabled: !materialId,
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Face has no material assigned');
          return;
        }
        requestRevealAssetFolder(materialId);
        setStatus?.(`Content Browser: ${materialId}`);
      },
    },
    {
      id: 'face-get-uv',
      label: 'Get UV',
      helpId: 'viewport.faceGetUv',
      disabled: typeof getSelectedSurfaceUv !== 'function',
      onSelect: () => {
        const uv = getSelectedSurfaceUv?.(primary);
        if (!uv) {
          setStatus?.('Could not read face UV');
          return;
        }
        setFaceClipboardUv(uv);
        setStatus?.(`Got UV for face ${primary.surfaceId}`);
      },
    },
    {
      id: 'face-assign-uv',
      label: faceLabel(targets, 'Assign UV', 'Assign UV ({n} faces)'),
      helpId: 'viewport.faceAssignUv',
      disabled: !clipboardUv || typeof assignSelectedSurfaceUv !== 'function',
      onSelect: () => {
        const uv = getFaceClipboardUv();
        if (!uv) {
          setStatus?.('Get UV on a face first');
          return;
        }
        applyAll((t) => assignSelectedSurfaceUv?.(uv, t));
        setStatus?.(targets.length > 1
          ? `${targets.length} faces: UV assigned`
          : `Face ${primary.surfaceId}: UV assigned`);
      },
    },
    {
      id: 'face-edit-material',
      label: 'Edit Material',
      helpId: 'viewport.faceEditMaterial',
      disabled: !materialId || typeof openMaterialEditor !== 'function',
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Face has no material assigned');
          return;
        }
        openMaterialEditor(materialId);
        setStatus?.(`Material Editor: ${materialId}`);
      },
    },
    {
      id: 'face-texture',
      label: 'Face Texture',
      helpId: 'viewport.faceTexture',
      submenu: [
        {
          id: 'tex-generate',
          label: 'Generate Texture…',
          helpId: 'viewport.faceGenerateTexture',
          onSelect: () => {
            const res = beginFaceGenerateTexture(primary);
            if (!res.ok) {
              setStatus?.('Generate Texture needs a face');
              return;
            }
            setStatus?.(res.needsArtPick
              ? `Face ${primary.surfaceId}: right-click a Project Art image → Open Preview, then Select Region`
              : `Face ${primary.surfaceId}: Select Region on the preview, then Generate Texture`);
          },
        },
        { id: 'tex-sep-uv', separator: true },
        {
          id: 'tex-scale-1',
          label: faceLabel(targets, 'Scale 1 × 1', 'Scale 1 × 1 ({n} faces)'),
          onSelect: () => {
            applyAll((t) => assignSelectedSurfaceUv?.({ scale: { x: 1, y: 1 } }, t));
            setStatus?.(targets.length > 1
              ? `${targets.length} faces: scale 1×1`
              : `Face ${primary.surfaceId}: scale 1×1`);
          },
        },
        {
          id: 'tex-scale-2',
          label: faceLabel(targets, 'Scale 2 × 2', 'Scale 2 × 2 ({n} faces)'),
          onSelect: () => {
            applyAll((t) => assignSelectedSurfaceUv?.({ scale: { x: 2, y: 2 } }, t));
            setStatus?.(targets.length > 1
              ? `${targets.length} faces: scale 2×2`
              : `Face ${primary.surfaceId}: scale 2×2`);
          },
        },
        {
          id: 'tex-scale-half',
          label: faceLabel(targets, 'Scale ½ × ½', 'Scale ½ × ½ ({n} faces)'),
          onSelect: () => {
            applyAll((t) => assignSelectedSurfaceUv?.({ scale: { x: 0.5, y: 0.5 } }, t));
            setStatus?.(targets.length > 1
              ? `${targets.length} faces: scale ½×½`
              : `Face ${primary.surfaceId}: scale ½×½`);
          },
        },
        { id: 'tex-sep-fit', separator: true },
        {
          id: 'tex-fit-h',
          label: faceLabel(targets, 'Fit Horizontal', 'Fit Horizontal ({n} faces)'),
          disabled: false,
          onSelect: () => runFaceFit?.('u', 'fit horizontal'),
        },
        {
          id: 'tex-fit-v',
          label: faceLabel(targets, 'Fit Vertical', 'Fit Vertical ({n} faces)'),
          disabled: false,
          onSelect: () => runFaceFit?.('v', 'fit vertical'),
        },
        { id: 'tex-sep-reset', separator: true },
        {
          id: 'tex-reset',
          label: faceLabel(targets, 'Reset UV', 'Reset UV ({n} faces)'),
          onSelect: () => {
            applyAll((t) => resetSelectedSurfaceUv?.(t));
            setStatus?.(targets.length > 1
              ? `${targets.length} faces: UV reset`
              : `Face ${primary.surfaceId}: UV reset`);
          },
        },
      ],
    },
  ];
}
