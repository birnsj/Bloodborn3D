import { useMemo, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { FACE_KEYS } from '../../materials/MaterialDefinition.js';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { isWallBrush, normalizeOpenings } from '../../runtime/wallOpenings.js';
import {
  canConvertActorToConvex,
  describeConvexBrush,
  listCutterConvexConflicts,
} from '../../rules/convexBrushRules.js';
import { WorldSettings } from '../details/WorldSettings.jsx';
import { AxisInputs } from '../details/scrubFields.jsx';
import { normalizeHex } from '../details/detailsUtils.js';
import { ExtrudeClipControls } from '../details/ExtrudeClipControls.jsx';
import { MaterialDefinitionEditor } from '../details/MaterialDefinitionEditor.jsx';
import { LightDetailsSection } from '../details/LightDetailsSection.jsx';
import { EnvironmentDetailsSection } from '../details/EnvironmentDetailsSection.jsx';
import { PrimitiveMeshDetailsSection } from '../details/PrimitiveMeshDetailsSection.jsx';
import { StaticMeshDetailsSection } from '../details/StaticMeshDetailsSection.jsx';
import { AssetDetailsSection } from '../details/AssetDetailsSection.jsx';
import { RampDetailsSection } from '../details/RampDetailsSection.jsx';
import { StairDetailsSection } from '../details/StairDetailsSection.jsx';
import { ColumnDetailsSection } from '../details/ColumnDetailsSection.jsx';
import { CurvedWallDetailsSection } from '../details/CurvedWallDetailsSection.jsx';
import { ArchDetailsSection } from '../details/ArchDetailsSection.jsx';
import { DetailsPanelShell } from './DetailsPanelShell.jsx';

export function DetailsPanel({ docked = false } = {}) {
  const {
    selectedActor,
    selectedActorIds,
    mode,
    gridSize,
    world,
    updateSelectedTransform,
    updateSelectedContentOffset,
    applyPivotPresetToSelected,
    pivotEditMode,
    setPivotEditMode,
    updateSelectedBrush,
    updateSelectedConvexBrush,
    convertSelectedToConvexBrush,
    geometryMode,
    geometrySelection,
    clipSession,
    commitExtrudeFace,
    previewExtrudeFace,
    beginClipSession,
    setClipSessionMode,
    cancelClipSession,
    setClipPlaneFromFace,
    commitClipSession,
    addBrushOpening,
    updateBrushOpening,
    removeBrushOpening,
    updateSelectedLight,
    updateSelectedEnvironment,
    updateSelectedPrimitiveMesh,
    updateSelectedStaticMesh,
    updateSelectedRamp,
    updateSelectedStair,
    updateSelectedColumn,
    updateSelectedArch,
    updateSelectedCurvedWall,
    joinSelectedWallToNearest,
    renameSelected,
    deleteSelected,
    duplicateSelected,
    reparentSelected,
    setSelectedActorFlags,
    assignSelectedToAuthoringLayer,
    createCell,
    assignSelectedToCell,
    createPrefabFromSelection,
    updatePrefabAssetFromSelection,
    applyPrefabSourceUpdate,
    unpackSelectedPrefab,
    recordSelectedPrefabOverride,
    revertSelectedPrefabOverride,
    selectedSurface,
    alignReferenceSurface,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    setSelectedSurface,
    tool,
  } = useEditor();
  const { prompt } = useEditorDialogs();

  const {
    registry,
    selectedAsset,
    selectedAssetIds,
    selectAsset,
    getMaterialDefinition,
    saveMaterialDefinition,
    getPrefabDefinitionSync,
  } = useAssetBrowser();
  const selectedAssetMultiCount = selectedAssetIds?.length || 0;

  const [tab, setTab] = useState('details');
  const disabled = mode === 'play' || !selectedActor;
  const brush = selectedActor?.getComponent('Brush');
  const convexBrush = selectedActor?.getComponent('ConvexBrush');
  const ramp = selectedActor?.getComponent('Ramp');
  const stair = selectedActor?.getComponent('Stair');
  const column = selectedActor?.getComponent('Column');
  const arch = selectedActor?.getComponent('Arch');
  const curvedWall = selectedActor?.getComponent('CurvedWall');
  const light = selectedActor?.getComponent('Light');
  const environment = selectedActor?.getComponent('Environment');
  const primitiveMesh = selectedActor?.getComponent('PrimitiveMesh');
  const spawn = selectedActor?.getComponent('PlayerSpawn');
  const staticMesh = selectedActor?.getComponent('StaticMesh');

  const materials = useMemo(
    () => listByKind(registry, ASSET_KINDS.material),
    [registry],
  );

  const detailsBody = tab === 'world' ? (
    <WorldSettings />
  ) : !selectedActor && selectedAsset ? (
    <AssetDetailsSection asset={selectedAsset} multiCount={selectedAssetMultiCount} />
  ) : !selectedActor ? (
    <p className="bb-muted">Select an actor in the viewport or outliner, or an asset in the Asset Viewer.</p>
  ) : (
          <>
            {selectedActorIds.length > 1 && (
              <p className="bb-muted">{selectedActorIds.length} selected · editing primary</p>
            )}

            <div className="bb-details-identity">
              <input
                className="bb-input"
                value={selectedActor.name}
                disabled={disabled}
                onChange={(e) => renameSelected(e.target.value)}
              />
              <p className="bb-details-id">{selectedActor.id}</p>
              <div className="bb-details-actions">
                <button
                  type="button"
                  className="bb-btn"
                  disabled={disabled}
                  onClick={() => duplicateSelected()}
                  {...helpProps('details.duplicate', disabled ? 'Unavailable during Play mode.' : null)}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={disabled}
                  onClick={() => deleteSelected()}
                  {...helpProps('details.delete', disabled ? 'Unavailable during Play mode.' : null)}
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="bb-component-list">
              <span>Transform</span>
              {selectedActor.getComponent('Cell') && <span>Cell</span>}
              {brush && <span>Brush</span>}
              {brush && <span>Collider (Box)</span>}
              {convexBrush && <span>ConvexBrush</span>}
              {convexBrush && <span>Collider (Convex Hull)</span>}
              {ramp && <span>Ramp</span>}
              {ramp && <span>Collider (Slope)</span>}
              {stair && <span>Stairs</span>}
              {stair && <span>Collider (Steps)</span>}
              {light && <span>Light</span>}
              {staticMesh && <span>StaticMesh</span>}
              {spawn && <span>PlayerSpawn</span>}
            </div>

            {selectedSurface && selectedSurface.actorId === selectedActor.id && (() => {
              const surfaceComp = brush || convexBrush || ramp || stair || column || arch || curvedWall;
              const surfaceUv = surfaceComp?.faceUVs?.[selectedSurface.surfaceId] || {
                scale: { x: 1, y: 1 },
                offset: { x: 0, y: 0 },
                rotation: 0,
              };
              const hasSurfaceUv = Boolean(surfaceComp?.faceUVs?.[selectedSurface.surfaceId]);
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
            })()}

            <Collapsible title="Hierarchy" storageKey="details.hierarchy">
              <label className="bb-field" {...helpProps('details.parent')}>
                <span className="bb-field__label">Parent</span>
                <select
                  className="bb-select"
                  disabled={disabled}
                  value={selectedActor.parentId || ''}
                  onChange={(e) => reparentSelected(e.target.value || null)}
                >
                  <option value="">(world root)</option>
                  {(world?.actors || [])
                    .filter((a) => a.id !== selectedActor.id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}{a.getComponent('Cell') ? ' [Cell]' : ''}
                      </option>
                    ))}
                </select>
              </label>
              <label className="bb-field" {...helpProps('details.visible')}>
                <span className="bb-field__label">Visible</span>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={selectedActor.visible !== false}
                  onChange={(e) => setSelectedActorFlags({ visible: e.target.checked })}
                />
              </label>
              <label className="bb-field" {...helpProps('details.locked')}>
                <span className="bb-field__label">Locked</span>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(selectedActor.locked)}
                  onChange={(e) => setSelectedActorFlags({ locked: e.target.checked })}
                />
              </label>
              <label className="bb-field" {...helpProps('details.authoringLayer')}>
                <span className="bb-field__label">Authoring Layer</span>
                <select
                  className="bb-select"
                  disabled={disabled || !(world?.authoringLayers?.layers?.length)}
                  value={
                    selectedActor.authoringLayerId
                    || world?.authoringLayers?.activeLayerId
                    || world?.authoringLayers?.layers?.[0]?.id
                    || ''
                  }
                  onChange={(e) => {
                    const id = e.target.value || null;
                    if (id) assignSelectedToAuthoringLayer(id);
                  }}
                >
                  {(world?.authoringLayers?.layers || []).map((layer) => (
                    <option key={layer.id} value={layer.id}>{layer.name}</option>
                  ))}
                </select>
              </label>
              <div className="bb-details-actions">
                <button
                  type="button"
                  className="bb-btn"
                  disabled={disabled}
                  onClick={() => createCell()}
                  {...helpProps('details.newCell', disabled ? 'Unavailable during Play mode.' : null)}
                >
                  New Cell
                </button>
                {selectedActor.getComponent('Cell') && selectedActorIds.length > 1 && (
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    onClick={() => assignSelectedToCell(selectedActor.id)}
                    {...helpProps('details.parentSelection', disabled ? 'Unavailable during Play mode.' : null)}
                  >
                    Parent selection here
                  </button>
                )}
              </div>
              <p className="bb-muted">Transform values below are local (relative to parent).</p>
            </Collapsible>

            <Collapsible title="Prefab" storageKey="details.prefab">
              {selectedActor.prefab?.prefabId ? (
                <>
                  <p className="bb-muted">
                    Source: {selectedActor.prefab.prefabId}
                    {selectedActor.prefab.isRoot ? ' · root' : ''}
                  </p>
                  <p className="bb-muted">
                    Instance: {selectedActor.prefab.instanceId || '—'}
                  </p>
                  <p className="bb-muted">
                    Template: {selectedActor.prefab.templateId || '—'}
                  </p>
                  {selectedActor.prefab.isRoot && (
                    <p className="bb-muted">
                      Overrides: {Object.keys(selectedActor.prefab.overrides || {}).length}
                    </p>
                  )}
                  <div className="bb-details-actions">
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => recordSelectedPrefabOverride()}
                      title="Store current differences from source as instance overrides"
                      {...helpProps('details.prefab.record', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Record Override
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => revertSelectedPrefabOverride()}
                      title="Clear overrides for this template and resync from source"
                      {...helpProps('details.prefab.revert', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Revert Override
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => applyPrefabSourceUpdate(selectedActor.prefab.prefabId)}
                      {...helpProps('details.prefab.apply', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Apply Source
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => updatePrefabAssetFromSelection()}
                      {...helpProps('details.prefab.update', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Update Source
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => unpackSelectedPrefab()}
                      {...helpProps('details.prefab.unpack', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Unpack
                    </button>
                  </div>
                  {!getPrefabDefinitionSync?.(selectedActor.prefab.prefabId) && (
                    <p className="bb-muted">Source asset not loaded in Content Browser yet.</p>
                  )}
                </>
              ) : (
                <>
                  <p className="bb-muted">Not a prefab instance.</p>
                  <div className="bb-details-actions">
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={async () => {
                        const name = await prompt('Prefab name', {
                          title: 'Create Prefab',
                          initialValue: selectedActor.name || 'Prefab',
                        });
                        if (name?.trim()) createPrefabFromSelection(name.trim());
                      }}
                      {...helpProps('details.prefab.create', disabled ? 'Unavailable during Play mode.' : null)}
                    >
                      Create Prefab From Selection
                    </button>
                  </div>
                </>
              )}
            </Collapsible>

            <Collapsible title="Transform" storageKey="details.transform">
              <div className="bb-field-caption">Location</div>
              <AxisInputs
                values={selectedActor.transform.position}
                step={gridSize}
                disabled={disabled}
                helpId="details.transform.location"
                onChange={(partial) => updateSelectedTransform({ position: partial })}
              />
              <div className="bb-field-caption">Rotation</div>
              <AxisInputs
                values={selectedActor.transform.rotation}
                step={1}
                disabled={disabled}
                helpId="details.transform.rotation"
                onChange={(partial) => updateSelectedTransform({ rotation: partial }, { snap: false })}
              />
              <div className="bb-field-caption">Scale</div>
              <AxisInputs
                values={selectedActor.transform.scale}
                step={0.1}
                disabled={disabled}
                helpId="details.transform.scale"
                onChange={(partial) => updateSelectedTransform({ scale: partial }, { snap: false })}
              />
            </Collapsible>

            <Collapsible title="Pivot" storageKey="details.pivot">
              <p className="bb-muted" {...helpProps('details.pivot')}>
                Content offset is relative to the actor origin. Editing the pivot
                moves the origin without moving visible geometry or children.
              </p>
              <div className="bb-field-caption">Content offset</div>
              <AxisInputs
                values={selectedActor.contentOffset || { x: 0, y: 0, z: 0 }}
                step={gridSize}
                disabled={disabled}
                helpId="details.pivot.offset"
                onChange={(partial) => updateSelectedContentOffset?.(partial)}
              />
              <div className="bb-row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                <button
                  type="button"
                  className={`bb-btn${pivotEditMode ? ' bb-btn--active' : ''}`}
                  disabled={disabled}
                  onClick={() => setPivotEditMode?.(!pivotEditMode)}
                  {...helpProps('details.pivot.editMode')}
                >
                  {pivotEditMode ? 'Exit Pivot Edit' : 'Pivot Edit'}
                </button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('original')} {...helpProps('details.pivot.presets')}>Reset</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('center')} {...helpProps('details.pivot.presets')}>Center</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('bottomCenter')} {...helpProps('details.pivot.presets')}>Bottom</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('topCenter')} {...helpProps('details.pivot.presets')}>Top</button>
              </div>
              <div className="bb-row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNx')} {...helpProps('details.pivot.presets')}>−X</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePx')} {...helpProps('details.pivot.presets')}>+X</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNy')} {...helpProps('details.pivot.presets')}>−Y</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePy')} {...helpProps('details.pivot.presets')}>+Y</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('faceNz')} {...helpProps('details.pivot.presets')}>−Z</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('facePz')} {...helpProps('details.pivot.presets')}>+Z</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('cornerMin')} {...helpProps('details.pivot.presets')}>Corner −</button>
                <button type="button" className="bb-btn" disabled={disabled} onClick={() => applyPivotPresetToSelected?.('cornerMax')} {...helpProps('details.pivot.presets')}>Corner +</button>
              </div>
            </Collapsible>

            {brush && (
              <Collapsible title="Brush" storageKey="details.brush">
                <label className="bb-field" {...helpProps('details.brush.operation')}>
                  <span className="bb-field__label">Operation</span>
                  <select
                    className="bb-input"
                    value={brush.operation === 'subtract' ? 'subtract' : 'add'}
                    disabled={disabled}
                    onChange={(e) => updateSelectedBrush({ operation: e.target.value })}
                  >
                    <option value="add">Add (solid)</option>
                    <option value="subtract">Subtract (cutter)</option>
                  </select>
                </label>
                <div className="bb-field-caption">Dimensions</div>
                <AxisInputs
                  values={brush.size}
                  step={gridSize}
                  disabled={disabled}
                  helpId="details.brush.size"
                  onChange={(partial) => updateSelectedBrush({ size: partial })}
                />
                <label className="bb-field" {...helpProps('details.brush.color')}>
                  <span className="bb-field__label">Fallback Color</span>
                  <input
                    className="bb-input"
                    type="color"
                    value={normalizeHex(brush.color)}
                    disabled={disabled}
                    onChange={(e) => updateSelectedBrush({ color: e.target.value })}
                  />
                </label>
                <label className="bb-field" {...helpProps('details.collision.collidable')}>
                  <span className="bb-field__label">Collidable</span>
                  <input
                    type="checkbox"
                    checked={brush.operation !== 'subtract' && brush.collidable !== false}
                    disabled={disabled || brush.operation === 'subtract'}
                    onChange={(e) => updateSelectedBrush({ collidable: e.target.checked })}
                  />
                </label>
                {brush.operation === 'subtract' && (
                  <p className="bb-muted">
                    Subtractive brushes carve overlapping additive solids. They never generate
                    colliders and are hidden in Play mode.
                  </p>
                )}
                {brush.operation !== 'subtract' && (() => {
                  const eligibility = canConvertActorToConvex(selectedActor, world);
                  return (
                    <div
                      className="bb-details-actions"
                      style={{ marginTop: '0.75rem' }}
                      data-bb-tutorial="details.convertConvex"
                    >
                      <button
                        type="button"
                        className="bb-btn"
                        disabled={disabled || !eligibility.ok}
                        title={eligibility.ok ? 'Convert to editable ConvexBrush' : eligibility.message}
                        onClick={() => convertSelectedToConvexBrush()}
                        {...helpProps(
                          'details.convex.convert',
                          disabled
                            ? 'Unavailable during Play mode.'
                            : (!eligibility.ok ? eligibility.message : null),
                        )}
                      >
                        Convert to Convex Brush
                      </button>
                      {!eligibility.ok && (
                        <p className="bb-muted">{eligibility.message}</p>
                      )}
                      {eligibility.ok && (
                        <p className="bb-muted">
                          Creates an editable convex brush. Parametric size, openings, and miters
                          are baked. Undo restores the original Brush.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </Collapsible>
            )}

            {convexBrush && (() => {
              const info = describeConvexBrush(selectedActor);
              const conflicts = listCutterConvexConflicts(world)
                .filter((c) => c.convexId === selectedActor.id);
              return (
                <Collapsible title="Convex Brush" storageKey="details.convexBrush" defaultOpen>
                  <div {...helpProps('details.convexBrush')}>
                  {!info?.valid && (
                    <p className="bb-muted">
                      Invalid geometry
                      {info?.error?.code ? ` (${info.error.code})` : ''}:
                      {' '}
                      {info?.message || 'disabled'}
                    </p>
                  )}
                  {info?.valid && (
                    <p className="bb-muted">
                      {info.vertices} verts · {info.faces} faces · volume {info.volume.toFixed(1)} eu³
                      {info.provenance ? ` · from ${info.provenance}` : ''}
                    </p>
                  )}
                  <label className="bb-field">
                    <span className="bb-field__label">Fallback Color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={normalizeHex(convexBrush.color)}
                      disabled={disabled}
                      onChange={(e) => updateSelectedConvexBrush({ color: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Collidable</span>
                    <input
                      type="checkbox"
                      checked={convexBrush.collidable !== false}
                      disabled={disabled}
                      onChange={(e) => updateSelectedConvexBrush({ collidable: e.target.checked })}
                    />
                  </label>
                  {conflicts.length > 0 && (
                    <p className="bb-muted">
                      Warning: {conflicts.length} subtractive cutter(s) overlap this ConvexBrush.
                      Cutters do not carve ConvexBrush geometry.
                    </p>
                  )}
                  <p className="bb-muted">
                    Use Face / Edge / Vertex tools to edit. Extrude and Clip are below when a face
                    is selected (or start Clip from selected brushes).
                  </p>
                  </div>
                </Collapsible>
              );
            })()}

            {(brush || convexBrush) && (
              <Collapsible title="Extrude / Clip" storageKey="details.extrudeClip" defaultOpen>
                <div data-bb-tutorial="details.extrudeClip" {...helpProps('details.extrudeClip')}>
                <ExtrudeClipControls
                  disabled={mode === 'play'}
                  gridSize={gridSize}
                  geometryMode={geometryMode}
                  geometrySelection={geometrySelection}
                  clipSession={clipSession}
                  selectedActor={selectedActor}
                  commitExtrudeFace={commitExtrudeFace}
                  previewExtrudeFace={previewExtrudeFace}
                  beginClipSession={beginClipSession}
                  setClipSessionMode={setClipSessionMode}
                  cancelClipSession={cancelClipSession}
                  setClipPlaneFromFace={setClipPlaneFromFace}
                  commitClipSession={commitClipSession}
                />
                </div>
              </Collapsible>
            )}

            {(brush || convexBrush) && (() => {
              const matComp = brush || convexBrush;
              const updateMat = brush ? updateSelectedBrush : updateSelectedConvexBrush;
              return (
              <Collapsible title="Material" storageKey="details.material">
                <label className="bb-field" {...helpProps('details.material.id')}>
                  <span className="bb-field__label">Material</span>
                  <select
                    className="bb-select"
                    disabled={disabled}
                    value={matComp.materialId || ''}
                    onChange={(e) => {
                      const id = e.target.value || null;
                      updateMat({ materialId: id });
                      if (id) selectAsset(id);
                    }}
                  >
                    <option value="">(fallback color)</option>
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </label>
                {selectedAsset?.type === 'material' && selectedAsset.id !== matComp.materialId && (
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    onClick={() => updateMat({ materialId: selectedAsset.id })}
                  >
                    Assign selected: {selectedAsset.name}
                  </button>
                )}
                <div className="bb-field-caption">UV Scale</div>
                <div className="bb-axis-row" {...helpProps('details.material.uv')}>
                  <span className="bb-axis">U</span>
                  <ScrubNumberInput
                    className="bb-input"
                    step={0.1}
                    disabled={disabled}
                    value={matComp.uv?.scale?.x ?? 1}
                    onChange={(v) => updateMat({
                      uv: {
                        ...matComp.uv,
                        scale: { ...matComp.uv.scale, x: v },
                      },
                    })}
                  />
                  <span className="bb-axis">V</span>
                  <ScrubNumberInput
                    className="bb-input"
                    step={0.1}
                    disabled={disabled}
                    value={matComp.uv?.scale?.y ?? 1}
                    onChange={(v) => updateMat({
                      uv: {
                        ...matComp.uv,
                        scale: { ...matComp.uv.scale, y: v },
                      },
                    })}
                  />
                </div>
                <div className="bb-field-caption">UV Offset</div>
                <div className="bb-axis-row" {...helpProps('details.material.uv')}>
                  <span className="bb-axis">U</span>
                  <ScrubNumberInput
                    className="bb-input"
                    step={0.05}
                    disabled={disabled}
                    value={matComp.uv?.offset?.x ?? 0}
                    onChange={(v) => updateMat({
                      uv: {
                        ...matComp.uv,
                        offset: { ...matComp.uv.offset, x: v },
                      },
                    })}
                  />
                  <span className="bb-axis">V</span>
                  <ScrubNumberInput
                    className="bb-input"
                    step={0.05}
                    disabled={disabled}
                    value={matComp.uv?.offset?.y ?? 0}
                    onChange={(v) => updateMat({
                      uv: {
                        ...matComp.uv,
                        offset: { ...matComp.uv.offset, y: v },
                      },
                    })}
                  />
                </div>
                <label className="bb-field" {...helpProps('details.material.uv')}>
                  <span className="bb-field__label">UV Rotation°</span>
                  <ScrubNumberInput
                    className="bb-input"
                    step={1}
                    disabled={disabled}
                    value={matComp.uv?.rotation ?? 0}
                    onChange={(v) => updateMat({
                      uv: { ...matComp.uv, rotation: v },
                    })}
                  />
                </label>

                <div className="bb-field-caption">Per-face overrides</div>
                {(brush ? FACE_KEYS : (convexBrush?.geometry?.faces || []).map((f) => f.id)).map((face) => (
                  <label key={face} className="bb-field">
                    <span className="bb-field__label">{face}</span>
                    <select
                      className="bb-select"
                      disabled={disabled}
                      value={matComp.faceMaterials?.[face] || ''}
                      onChange={(e) => {
                        const next = { ...(matComp.faceMaterials || {}) };
                        if (!e.target.value) delete next[face];
                        else next[face] = e.target.value;
                        updateMat({
                          faceMaterials: Object.keys(next).length ? next : null,
                        });
                      }}
                    >
                      <option value="">(actor material)</option>
                      {materials.map((m) => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </label>
                ))}

                {matComp.materialId && (
                  <MaterialDefinitionEditor
                    materialId={matComp.materialId}
                    disabled={disabled}
                    getMaterialDefinition={getMaterialDefinition}
                    saveMaterialDefinition={saveMaterialDefinition}
                  />
                )}
              </Collapsible>
              );
            })()}

            {(brush && isWallBrush(selectedActor) && brush.operation !== 'subtract') || curvedWall ? (
              <Collapsible title="Wall Join" storageKey="details.wallJoin" defaultOpen={false}>
                <div {...helpProps('details.wallJoin')}>
                  <p className="bb-muted">
                    Snap this wall’s endpoint to the nearest neighboring wall endpoint and apply miters. Walls stay separate actors.
                  </p>
                  <div className="bb-field-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => joinSelectedWallToNearest({ movingEndId: 'start' })}
                    >
                      Join Start
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => joinSelectedWallToNearest({ movingEndId: 'end' })}
                    >
                      Join End
                    </button>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => joinSelectedWallToNearest({ movingEndId: 'end', orient: true })}
                    >
                      Join End + Orient
                    </button>
                  </div>
                  {brush && (
                    <>
                      <label className="bb-field">
                        <span className="bb-field__label">Miter Start (°)</span>
                        <ScrubNumberInput
                          className="bb-input"
                          step={1}
                          disabled={disabled}
                          value={brush.miterStart || 0}
                          onChange={(v) => updateSelectedBrush({ miterStart: v })}
                        />
                      </label>
                      <label className="bb-field">
                        <span className="bb-field__label">Miter End (°)</span>
                        <ScrubNumberInput
                          className="bb-input"
                          step={1}
                          disabled={disabled}
                          value={brush.miterEnd || 0}
                          onChange={(v) => updateSelectedBrush({ miterEnd: v })}
                        />
                      </label>
                      {brush.openings?.length > 0 && (Math.abs(brush.miterStart) > 0.01 || Math.abs(brush.miterEnd) > 0.01) && (
                        <p className="bb-muted">
                          Miters are ignored in mesh/collision while openings are present (openings use the rectangular solid path).
                        </p>
                      )}
                    </>
                  )}
                </div>
              </Collapsible>
            ) : null}

            {brush && brush.operation !== 'subtract' && isWallBrush(selectedActor) && (
              <Collapsible title="Openings" storageKey="details.openings">
                <div className="bb-field-row" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    {...helpProps('details.openings.addDoor')}
                    onClick={() => addBrushOpening('door')}
                  >
                    Add Door
                  </button>
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    {...helpProps('details.openings.addWindow')}
                    onClick={() => addBrushOpening('window')}
                  >
                    Add Window
                  </button>
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    {...helpProps('details.openings.arch')}
                    onClick={() => addBrushOpening('arch-roman')}
                  >
                    Add Roman Arch
                  </button>
                  <button
                    type="button"
                    className="bb-btn"
                    disabled={disabled}
                    {...helpProps('details.openings.arch')}
                    onClick={() => addBrushOpening('arch-gothic')}
                  >
                    Add Gothic Arch
                  </button>
                </div>
                {normalizeOpenings(brush.openings).length === 0 && (
                  <p className="bb-muted" {...helpProps('details.openings')}>
                    No openings. Add a door, window, or arched opening; geometry and collision update automatically.
                  </p>
                )}
                {normalizeOpenings(brush.openings).map((opening) => (
                  <div
                    key={opening.id}
                    className="bb-opening-card"
                    style={{
                      borderTop: '1px solid var(--bb-border, #333)',
                      paddingTop: 8,
                      marginTop: 8,
                    }}
                    {...helpProps(opening.profile !== 'rect' ? 'details.openings.arch' : 'details.openings.fields')}
                  >
                    <label className="bb-field">
                      <span className="bb-field__label">Type</span>
                      <select
                        className="bb-select"
                        disabled={disabled}
                        value={opening.type}
                        onChange={(e) => updateBrushOpening(opening.id, { type: e.target.value })}
                      >
                        <option value="door">Door</option>
                        <option value="window">Window</option>
                      </select>
                    </label>
                    <label className="bb-field">
                      <span className="bb-field__label">Profile</span>
                      <select
                        className="bb-select"
                        disabled={disabled}
                        value={opening.profile || 'rect'}
                        onChange={(e) => {
                          const profile = e.target.value;
                          const patch = { profile };
                          if (profile !== 'rect' && !(opening.rise > 0)) {
                            patch.rise = Math.round(opening.width * 0.5);
                          }
                          if (profile === 'rect') patch.rise = 0;
                          updateBrushOpening(opening.id, patch);
                        }}
                      >
                        <option value="rect">Rectangular</option>
                        <option value="roman">Roman arch</option>
                        <option value="gothic">Gothic arch</option>
                      </select>
                    </label>
                    <label className="bb-field">
                      <span className="bb-field__label">Offset</span>
                      <ScrubNumberInput
                        className="bb-input"
                        step={gridSize}
                        disabled={disabled}
                        value={opening.offset}
                        onChange={(v) => updateBrushOpening(opening.id, {
                          offset: v,
                        })}
                      />
                    </label>
                    <label className="bb-field">
                      <span className="bb-field__label">Bottom</span>
                      <ScrubNumberInput
                        className="bb-input"
                        step={gridSize}
                        disabled={disabled}
                        value={opening.bottom}
                        onChange={(v) => updateBrushOpening(opening.id, {
                          bottom: v,
                        })}
                      />
                    </label>
                    <label className="bb-field">
                      <span className="bb-field__label">Width</span>
                      <ScrubNumberInput
                        className="bb-input"
                        step={gridSize}
                        disabled={disabled}
                        value={opening.width}
                        onChange={(v) => updateBrushOpening(opening.id, {
                          width: v,
                        })}
                      />
                    </label>
                    <label className="bb-field">
                      <span className="bb-field__label">Height</span>
                      <ScrubNumberInput
                        className="bb-input"
                        step={gridSize}
                        disabled={disabled}
                        value={opening.height}
                        onChange={(v) => updateBrushOpening(opening.id, {
                          height: v,
                        })}
                      />
                    </label>
                    {(opening.profile === 'roman' || opening.profile === 'gothic') && (
                      <>
                        <label className="bb-field">
                          <span className="bb-field__label">Arch Rise</span>
                          <ScrubNumberInput
                            className="bb-input"
                            step={gridSize}
                            disabled={disabled}
                            value={opening.rise}
                            onChange={(v) => updateBrushOpening(opening.id, {
                              rise: v,
                            })}
                          />
                        </label>
                        <label className="bb-field">
                          <span className="bb-field__label">Curve Segments</span>
                          <ScrubNumberInput
                            className="bb-input"
                            min={4}
                            max={48}
                            step={1}
                            disabled={disabled}
                            value={opening.curveResolution}
                            onChange={(v) => updateBrushOpening(opening.id, {
                              curveResolution: v,
                            })}
                          />
                        </label>
                      </>
                    )}
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={disabled}
                      onClick={() => removeBrushOpening(opening.id)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </Collapsible>
            )}

            {brush && (
              <Collapsible title="Collision" storageKey="details.collision" defaultOpen={false}>
                <p className="bb-muted" {...helpProps('details.collision.collidable')}>
                  {brush.operation === 'subtract'
                    ? 'Subtractive brushes never generate Rapier colliders. Carved openings in additive brushes update collision from the remaining solids.'
                    : 'Play mode builds Rapier box collider(s) from brush solids (including openings and subtractive cuts) at the actor’s world transform when Collidable is enabled.'}
                </p>
              </Collapsible>
            )}

            {ramp && (
              <RampDetailsSection
                ramp={ramp}
                disabled={disabled}
                gridSize={gridSize}
                materials={materials}
                updateSelectedRamp={updateSelectedRamp}
              />
            )}

            {stair && (
              <StairDetailsSection
                stair={stair}
                disabled={disabled}
                gridSize={gridSize}
                materials={materials}
                updateSelectedStair={updateSelectedStair}
              />
            )}

            {column && (
              <ColumnDetailsSection
                column={column}
                disabled={disabled}
                gridSize={gridSize}
                materials={materials}
                updateSelectedColumn={updateSelectedColumn}
              />
            )}

            {curvedWall && (
              <CurvedWallDetailsSection
                curvedWall={curvedWall}
                disabled={disabled}
                gridSize={gridSize}
                materials={materials}
                updateSelectedCurvedWall={updateSelectedCurvedWall}
              />
            )}

            {arch && (
              <ArchDetailsSection
                arch={arch}
                disabled={disabled}
                gridSize={gridSize}
                materials={materials}
                updateSelectedArch={updateSelectedArch}
              />
            )}

            {light && (
              <LightDetailsSection
                light={light}
                disabled={disabled}
                world={world}
                updateSelectedLight={updateSelectedLight}
              />
            )}

            {environment && (
              <EnvironmentDetailsSection
                environment={environment}
                disabled={disabled}
                world={world}
                updateSelectedEnvironment={updateSelectedEnvironment}
              />
            )}

            {primitiveMesh && (
              <PrimitiveMeshDetailsSection
                primitiveMesh={primitiveMesh}
                disabled={disabled}
                materials={materials}
                updateSelectedPrimitiveMesh={updateSelectedPrimitiveMesh}
              />
            )}

            {staticMesh && (
              <StaticMeshDetailsSection
                staticMesh={staticMesh}
                actorId={selectedActor?.id}
                disabled={disabled}
                materials={materials}
                updateSelectedStaticMesh={updateSelectedStaticMesh}
              />
            )}

            {spawn && (
              <Collapsible title="Player Spawn" storageKey="details.spawn">
                <p className="bb-muted">
                  Eye height {spawn.eyeHeight} · move speed {spawn.moveSpeed}
                </p>
              </Collapsible>
            )}
          </>
  );

  return (
    <DetailsPanelShell
      docked={docked}
      tab={tab}
      setTab={setTab}
      showCollapseTools={tab === 'details' && Boolean(selectedActor || selectedAsset)}
    >
      {detailsBody}
    </DetailsPanelShell>
  );
}
