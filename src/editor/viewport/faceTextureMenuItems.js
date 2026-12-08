/**
 * Face RMB → Edit Material + Face Texture submenu (UV presets + Generate Texture…).
 * Kept out of Viewport.jsx to avoid growing that file.
 */
import { beginFaceGenerateTexture } from '../projectArt/faceTextureIntent.js';

/**
 * @param {object} opts
 * @param {{ actorId: string, surfaceId: string } | null} opts.faceTarget
 * @param {(target?: object) => string|null} [opts.getSelectedSurfaceMaterialId]
 * @param {(materialId?: string|null) => void} [opts.openMaterialEditor]
 * @param {(uv: object, target: object) => void} opts.assignSelectedSurfaceUv
 * @param {(target: object) => void} opts.resetSelectedSurfaceUv
 * @param {(axis: 'u'|'v', label: string) => void} opts.runFaceFit
 * @param {(msg: string) => void} opts.setStatus
 * @returns {object[]}
 */
export function buildFaceTextureMenuItems({
  faceTarget,
  getSelectedSurfaceMaterialId,
  openMaterialEditor,
  assignSelectedSurfaceUv,
  resetSelectedSurfaceUv,
  runFaceFit,
  setStatus,
} = {}) {
  if (!faceTarget?.actorId || !faceTarget?.surfaceId) return [];

  const materialId = getSelectedSurfaceMaterialId?.(faceTarget) || null;

  return [
    { id: 'sep-tex', separator: true },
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
