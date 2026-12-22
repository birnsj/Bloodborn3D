/**
 * Select-tool object RMB → Get/Assign Material & UV, Edit Material, Object Texture.
 * Parallel to faceTextureMenuItems.js. Applies to every selected structural actor.
 */
import {
  getFaceClipboardMaterialId,
  getFaceClipboardUv,
  setFaceClipboardMaterialId,
  setFaceClipboardUv,
} from '../faceClipboard.js';
import { requestRevealAssetFolder } from '../assets/revealAssetFolder.js';

function objectLabel(count, singular, plural) {
  if (count > 1) return plural.replace('{n}', String(count));
  return singular;
}

/**
 * @param {object} opts
 * @param {number} opts.count Selected structural actors the menu will dress
 * @param {() => string|null} [opts.getSelectedActorMaterialId]
 * @param {() => object|null} [opts.getSelectedActorUv]
 * @param {(materialId?: string|null) => void} [opts.openMaterialEditor]
 * @param {(materialId: string) => void} [opts.applySelectedMaterialToBrush]
 * @param {(uv: object) => void} [opts.applySelectedActorUv]
 * @param {(msg: string) => void} [opts.setStatus]
 * @param {{ id?: string, type?: string }|null} [opts.selectedAsset]
 * @returns {object[]}
 */
export function buildObjectTextureMenuItems({
  count = 0,
  getSelectedActorMaterialId,
  getSelectedActorUv,
  openMaterialEditor,
  applySelectedMaterialToBrush,
  applySelectedActorUv,
  setStatus,
  selectedAsset = null,
} = {}) {
  if (count < 1) return [];

  const materialId = getSelectedActorMaterialId?.() || null;
  const clipboardMaterialId = getFaceClipboardMaterialId();
  const clipboardUv = getFaceClipboardUv();
  const browserMaterialId = selectedAsset?.type === 'material' && selectedAsset?.id
    ? String(selectedAsset.id)
    : null;

  return [
    { id: 'sep-tex', separator: true },
    {
      id: 'object-get-material',
      label: 'Get Material',
      helpId: 'viewport.objectGetMaterial',
      disabled: !materialId,
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Object has no material to get');
          return;
        }
        setFaceClipboardMaterialId(materialId);
        setStatus?.(`Got material ${materialId}`);
      },
    },
    {
      id: 'object-assign-material',
      label: objectLabel(count, 'Assign Material', 'Assign Material ({n} objects)'),
      helpId: 'viewport.objectAssignMaterial',
      disabled: !clipboardMaterialId || typeof applySelectedMaterialToBrush !== 'function',
      onSelect: () => {
        const id = getFaceClipboardMaterialId();
        if (!id) {
          setStatus?.('Get Material on an object or face first');
          return;
        }
        applySelectedMaterialToBrush?.(id);
        setStatus?.(count > 1
          ? `${count} objects: assigned ${id}`
          : `Assigned ${id}`);
      },
    },
    {
      id: 'object-assign-selected-material',
      label: objectLabel(count, 'Assign Selected Material', 'Assign Selected Material ({n} objects)'),
      helpId: 'viewport.objectAssignSelectedMaterial',
      disabled: !browserMaterialId || typeof applySelectedMaterialToBrush !== 'function',
      onSelect: () => {
        if (!browserMaterialId) {
          setStatus?.('Select a material in the Content Browser first');
          return;
        }
        applySelectedMaterialToBrush?.(browserMaterialId);
        setStatus?.(count > 1
          ? `${count} objects: assigned ${browserMaterialId}`
          : `Assigned ${browserMaterialId}`);
      },
    },
    {
      id: 'object-navigate-current-material',
      label: 'Navigate to Current Material',
      helpId: 'viewport.objectNavigateCurrentMaterial',
      disabled: !materialId,
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Object has no material assigned');
          return;
        }
        requestRevealAssetFolder(materialId);
        setStatus?.(`Content Browser: ${materialId}`);
      },
    },
    {
      id: 'object-get-uv',
      label: 'Get UV',
      helpId: 'viewport.objectGetUv',
      disabled: typeof getSelectedActorUv !== 'function',
      onSelect: () => {
        const uv = getSelectedActorUv?.();
        if (!uv) {
          setStatus?.('Could not read object UV');
          return;
        }
        setFaceClipboardUv(uv);
        setStatus?.('Got object UV');
      },
    },
    {
      id: 'object-assign-uv',
      label: objectLabel(count, 'Assign UV', 'Assign UV ({n} objects)'),
      helpId: 'viewport.objectAssignUv',
      disabled: !clipboardUv || typeof applySelectedActorUv !== 'function',
      onSelect: () => {
        const uv = getFaceClipboardUv();
        if (!uv) {
          setStatus?.('Get UV on an object or face first');
          return;
        }
        applySelectedActorUv?.(uv);
        setStatus?.(count > 1 ? `${count} objects: UV assigned` : 'UV assigned');
      },
    },
    {
      id: 'object-edit-material',
      label: 'Edit Material',
      helpId: 'viewport.objectEditMaterial',
      disabled: !materialId || typeof openMaterialEditor !== 'function',
      onSelect: () => {
        if (!materialId) {
          setStatus?.('Object has no material assigned');
          return;
        }
        openMaterialEditor(materialId);
        setStatus?.(`Material Editor: ${materialId}`);
      },
    },
    {
      id: 'object-texture',
      label: 'Object Texture',
      helpId: 'viewport.objectTexture',
      submenu: [
        {
          id: 'obj-tex-scale-1',
          label: objectLabel(count, 'Scale 1 × 1', 'Scale 1 × 1 ({n} objects)'),
          onSelect: () => {
            applySelectedActorUv?.({ scale: { x: 1, y: 1 } });
            setStatus?.(count > 1 ? `${count} objects: scale 1×1` : 'Scale 1×1');
          },
        },
        {
          id: 'obj-tex-scale-2',
          label: objectLabel(count, 'Scale 2 × 2', 'Scale 2 × 2 ({n} objects)'),
          onSelect: () => {
            applySelectedActorUv?.({ scale: { x: 2, y: 2 } });
            setStatus?.(count > 1 ? `${count} objects: scale 2×2` : 'Scale 2×2');
          },
        },
        {
          id: 'obj-tex-scale-half',
          label: objectLabel(count, 'Scale ½ × ½', 'Scale ½ × ½ ({n} objects)'),
          onSelect: () => {
            applySelectedActorUv?.({ scale: { x: 0.5, y: 0.5 } });
            setStatus?.(count > 1 ? `${count} objects: scale ½×½` : 'Scale ½×½');
          },
        },
        { id: 'obj-tex-sep-reset', separator: true },
        {
          id: 'obj-tex-reset',
          label: objectLabel(count, 'Reset UV', 'Reset UV ({n} objects)'),
          onSelect: () => {
            applySelectedActorUv?.({
              scale: { x: 1, y: 1 },
              offset: { x: 0, y: 0 },
              rotation: 0,
            });
            setStatus?.(count > 1 ? `${count} objects: UV reset` : 'UV reset');
          },
        },
      ],
    },
  ];
}
