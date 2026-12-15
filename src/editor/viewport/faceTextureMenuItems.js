/**
 * Face RMB → Get/Assign Material & UV, Edit Material, Face Texture submenu.
 * Kept out of Viewport.jsx to avoid growing that file.
 */
import { beginFaceGenerateTexture } from '../projectArt/faceTextureIntent.js';
import {
  getFaceClipboardMaterialId,
  getFaceClipboardUv,
  setFaceClipboardMaterialId,
  setFaceClipboardUv,
} from '../faceClipboard.js';
import { requestRevealAssetFolder } from '../assets/revealAssetFolder.js';

/**
 * @param {object} opts
 * @param {{ actorId: string, surfaceId: string } | null} opts.faceTarget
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
  if (!faceTarget?.actorId || !faceTarget?.surfaceId) return [];

  const materialId = getSelectedSurfaceMaterialId?.(faceTarget) || null;
  const clipboardMaterialId = getFaceClipboardMaterialId();
  const clipboardUv = getFaceClipboardUv();
  const browserMaterialId = selectedAsset?.type === 'material' && selectedAsset?.id
    ? String(selectedAsset.id)
    : null;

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
      label: 'Assign Material',
      helpId: 'viewport.faceAssignMaterial',
      disabled: !clipboardMaterialId || typeof assignSelectedSurfaceMaterial !== 'function',
      onSelect: () => {
        const id = getFaceClipboardMaterialId();
        if (!id) {
          setStatus?.('Get Material on a face first');
          return;
        }
        assignSelectedSurfaceMaterial?.(id, faceTarget);
        setStatus?.(`Face ${faceTarget.surfaceId}: assigned ${id}`);
      },
    },
    {
      id: 'face-assign-selected-material',
      label: 'Assign Selected Material',
      helpId: 'viewport.faceAssignSelectedMaterial',
      disabled: !browserMaterialId || typeof assignSelectedSurfaceMaterial !== 'function',
      onSelect: () => {
        if (!browserMaterialId) {
          setStatus?.('Select a material in the Content Browser first');
          return;
        }
        assignSelectedSurfaceMaterial?.(browserMaterialId, faceTarget);
        setStatus?.(`Face ${faceTarget.surfaceId}: assigned ${browserMaterialId}`);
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
        const uv = getSelectedSurfaceUv?.(faceTarget);
        if (!uv) {
          setStatus?.('Could not read face UV');
          return;
        }
        setFaceClipboardUv(uv);
        setStatus?.(`Got UV for face ${faceTarget.surfaceId}`);
      },
    },
    {
      id: 'face-assign-uv',
      label: 'Assign UV',
      helpId: 'viewport.faceAssignUv',
      disabled: !clipboardUv || typeof assignSelectedSurfaceUv !== 'function',
      onSelect: () => {
        const uv = getFaceClipboardUv();
        if (!uv) {
          setStatus?.('Get UV on a face first');
          return;
        }
        assignSelectedSurfaceUv?.(uv, faceTarget);
        setStatus?.(`Face ${faceTarget.surfaceId}: UV assigned`);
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
            const res = beginFaceGenerateTexture(faceTarget);
            if (!res.ok) {
              setStatus?.('Generate Texture needs a face');
              return;
            }
            setStatus?.(res.needsArtPick
              ? `Face ${faceTarget.surfaceId}: right-click a Project Art image → Open Preview, then Select Region`
              : `Face ${faceTarget.surfaceId}: Select Region on the preview, then Generate Texture`);
          },
        },
        { id: 'tex-sep-uv', separator: true },
        {
          id: 'tex-scale-1',
          label: 'Scale 1 × 1',
          onSelect: () => {
            assignSelectedSurfaceUv?.({ scale: { x: 1, y: 1 } }, faceTarget);
            setStatus?.(`Face ${faceTarget.surfaceId}: scale 1×1`);
          },
        },
        {
          id: 'tex-scale-2',
          label: 'Scale 2 × 2',
          onSelect: () => {
            assignSelectedSurfaceUv?.({ scale: { x: 2, y: 2 } }, faceTarget);
            setStatus?.(`Face ${faceTarget.surfaceId}: scale 2×2`);
          },
        },
        {
          id: 'tex-scale-half',
          label: 'Scale ½ × ½',
          onSelect: () => {
            assignSelectedSurfaceUv?.({ scale: { x: 0.5, y: 0.5 } }, faceTarget);
            setStatus?.(`Face ${faceTarget.surfaceId}: scale ½×½`);
          },
        },
        { id: 'tex-sep-fit', separator: true },
        {
          id: 'tex-fit-h',
          label: 'Fit Horizontal',
          disabled: false,
          onSelect: () => runFaceFit?.('u', 'fit horizontal'),
        },
        {
          id: 'tex-fit-v',
          label: 'Fit Vertical',
          disabled: false,
          onSelect: () => runFaceFit?.('v', 'fit vertical'),
        },
        { id: 'tex-sep-reset', separator: true },
        {
          id: 'tex-reset',
          label: 'Reset UV',
          onSelect: () => {
            resetSelectedSurfaceUv?.(faceTarget);
            setStatus?.(`Face ${faceTarget.surfaceId}: UV reset`);
          },
        },
      ],
    },
  ];
}
