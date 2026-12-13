import { useCallback } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { materialNeedsForkForFaceEdit } from '../../rules/materialUsage.js';
import { MaterialReflectiveControls } from './MaterialReflectiveControls.jsx';

export function SelectedSurfaceDetailsSection({
  selectedSurface,
  surfaceComp,
  alignReferenceSurface,
  tool,
  disabled,
  materials,
  assignSelectedSurfaceMaterial,
  assignSelectedSurfaceUv,
  resetSelectedSurfaceUv,
  setSelectedSurface,
  getMaterialDefinition,
  saveMaterialDefinition,
  duplicateMaterial = null,
  world = null,
  setStatus = null,
  placeEnvironment = null,
}) {
  const surfaceUv = surfaceComp?.faceUVs?.[selectedSurface.surfaceId] || {
    scale: { x: 1, y: 1 },
    offset: { x: 0, y: 0 },
    rotation: 0,
  };
  const hasSurfaceUv = Boolean(surfaceComp?.faceUVs?.[selectedSurface.surfaceId]);
  const faceMaterialId = surfaceComp?.faceMaterials?.[selectedSurface.surfaceId] || null;
  const reflectionMaterialId = faceMaterialId || null;
  // One explicit Planar Reflector per bound surface (find it instead of stacking duplicates).
  const existingReflector = (world?.actors || []).find((a) => {
    const env = a.getComponent?.('Environment');
    return env?.envType === 'planarReflector'
      && env.targetActorId === selectedSurface.actorId
      && (env.surfaceId || null) === selectedSurface.surfaceId;
  }) || null;
  const reflectThisSurface = useCallback(() => {
    const target = (world?.actors || []).find((a) => a.id === selectedSurface.actorId);
    if (!target || !placeEnvironment) return;
    // The actor is only a handle; plane and bounds come from the bound face at runtime.
    const placed = placeEnvironment('planarReflector', { ...target.transform.position }, {
      gridSnap: false,
      snapY: false,
      targetActorId: selectedSurface.actorId,
      surfaceId: selectedSurface.surfaceId,
    });
    if (placed) setStatus?.('Planar Reflector bound to this surface');
  }, [world, selectedSurface, placeEnvironment, setStatus]);

  const saveFaceReflection = useCallback(async (materialId, payload) => {
    let targetId = materialId;
    if (duplicateMaterial && materialNeedsForkForFaceEdit(world, materialId)) {
      const result = await duplicateMaterial(materialId);
      const nextId = result?.definition?.id || result?.asset?.id;
      if (!nextId) throw new Error('Duplicate material failed');
      targetId = nextId;
      assignSelectedSurfaceMaterial(targetId);
      setStatus?.(
        `Created face material${result?.asset?.name ? `: ${result.asset.name}` : ''}`,
      );
    }
    const saved = await saveMaterialDefinition(targetId, payload);
    return saved?.id ? saved : { ...payload, id: targetId, ...(saved || {}) };
  }, [
    world,
    duplicateMaterial,
    assignSelectedSurfaceMaterial,
    saveMaterialDefinition,
    setStatus,
  ]);

  return (
    <Collapsible title="Selected Surface" storageKey="details.surface" defaultOpen>
      <p className="bb-muted">
        Surface <code>{selectedSurface.surfaceId}</code>
        {tool === 'surface' ? ' · Surface Selection mode' : ''}
        {tool === 'align' ? ' · Align to Neighbor' : ''}
        {alignReferenceSurface
          && `${alignReferenceSurface.actorId}:${alignReferenceSurface.surfaceId}`
            !== `${selectedSurface.actorId}:${selectedSurface.surfaceId}`
          ? ` · ref ${alignReferenceSurface.surfaceId}`
          : ''}
      </p>
      <label className="bb-field" {...helpProps('details.surface.material')}>
        <span className="bb-field__label">Surface material</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={surfaceComp?.faceMaterials?.[selectedSurface.surfaceId] || ''}
          onChange={(e) => assignSelectedSurfaceMaterial(e.target.value || null)}
        >
          <option value="">(actor material)</option>
          {materials.map((m) => (
            <option key={m.id} value={m.id}>{m.name}</option>
          ))}
        </select>
      </label>
      <div className="bb-field-caption">Reflection</div>
      <MaterialReflectiveControls
        materialId={reflectionMaterialId}
        disabled={disabled}
        getMaterialDefinition={getMaterialDefinition}
        saveMaterialDefinition={saveFaceReflection}
        emptyHint="Assign a surface material above to edit Reflection for this face only."
      />
      <p className="bb-muted">
        Surface UV overrides actor UV for this face only.
        {hasSurfaceUv ? '' : ' (inherited defaults)'}
      </p>
      <div className="bb-axis-row" {...helpProps('details.surface.uv')}>
        <label className="bb-field">
          <span className="bb-field__label">Scale U</span>
          <ScrubNumberInput
            className="bb-input"
            step="0.1"
            disabled={disabled}
            value={surfaceUv.scale.x}
            onChange={(v) => assignSelectedSurfaceUv({
              scale: { x: v, y: surfaceUv.scale.y },
            })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Scale V</span>
          <ScrubNumberInput
            className="bb-input"
            step="0.1"
            disabled={disabled}
            value={surfaceUv.scale.y}
            onChange={(v) => assignSelectedSurfaceUv({
              scale: { x: surfaceUv.scale.x, y: v },
            })}
          />
        </label>
      </div>
      <div className="bb-axis-row" {...helpProps('details.surface.uv')}>
        <label className="bb-field">
          <span className="bb-field__label">Offset U</span>
          <ScrubNumberInput
            className="bb-input"
            step="0.05"
            disabled={disabled}
            value={surfaceUv.offset.x}
            onChange={(v) => assignSelectedSurfaceUv({
              offset: { x: v, y: surfaceUv.offset.y },
            })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Offset V</span>
          <ScrubNumberInput
            className="bb-input"
            step="0.05"
            disabled={disabled}
            value={surfaceUv.offset.y}
            onChange={(v) => assignSelectedSurfaceUv({
              offset: { x: surfaceUv.offset.x, y: v },
            })}
          />
        </label>
      </div>
      <label className="bb-field" {...helpProps('details.surface.uv')}>
        <span className="bb-field__label">Rotation (°)</span>
        <ScrubNumberInput
          className="bb-input"
          step="1"
          disabled={disabled}
          value={surfaceUv.rotation}
          onChange={(v) => assignSelectedSurfaceUv({
            rotation: v,
          })}
        />
      </label>
      <div className="bb-details-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || Boolean(existingReflector)}
          onClick={reflectThisSurface}
          {...helpProps('toolbar.planarReflector')}
        >
          {existingReflector ? 'Planar Reflector exists' : 'Reflect this surface'}
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !hasSurfaceUv}
          onClick={() => resetSelectedSurfaceUv()}
          {...helpProps('details.surface.resetUv')}
        >
          Reset Surface UV
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => setSelectedSurface(null)}
          {...helpProps('details.surface.clear')}
        >
          Clear surface selection
        </button>
      </div>
    </Collapsible>
  );
}
