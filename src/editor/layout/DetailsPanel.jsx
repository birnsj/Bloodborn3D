import { useMemo } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { isWallBrush } from '../../geometry/wallOpenings.js';
import { ExtrudeClipControls } from '../details/ExtrudeClipControls.jsx';
import { SelectedSurfaceDetailsSection } from '../details/SelectedSurfaceDetailsSection.jsx';
import { HierarchyDetailsSection } from '../details/HierarchyDetailsSection.jsx';
import { PrefabDetailsSection } from '../details/PrefabDetailsSection.jsx';
import { TransformDetailsSection } from '../details/TransformDetailsSection.jsx';
import { PivotDetailsSection } from '../details/PivotDetailsSection.jsx';
import { BrushDetailsSection } from '../details/BrushDetailsSection.jsx';
import { ConvexBrushDetailsSection } from '../details/ConvexBrushDetailsSection.jsx';
import { BrushMaterialDetailsSection } from '../details/BrushMaterialDetailsSection.jsx';
import { WallJoinDetailsSection } from '../details/WallJoinDetailsSection.jsx';
import { OpeningsDetailsSection } from '../details/OpeningsDetailsSection.jsx';
import { AssetDetailsSection } from '../details/AssetDetailsSection.jsx';
import { RampDetailsSection } from '../details/RampDetailsSection.jsx';
import { StairDetailsSection } from '../details/StairDetailsSection.jsx';
import { ColumnDetailsSection } from '../details/ColumnDetailsSection.jsx';
import { CurvedWallDetailsSection } from '../details/CurvedWallDetailsSection.jsx';
import { ArchDetailsSection } from '../details/ArchDetailsSection.jsx';
import { DetailsActorEffectSections } from './DetailsActorEffectSections.jsx';
import { DetailsPanelShell } from './DetailsPanelShell.jsx';
import { LevelAiAuthoringSection } from '../aiAuthoring/LevelAiAuthoringSection.jsx';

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
    updateSelectedParticleEmitter,
    updateSelectedNpcCharacter,
    updateSelectedPlayerSpawn,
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
    executeCommand,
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
    setStatus,
    tool,
    placeEnvironment,
  } = useEditor();
  const { prompt } = useEditorDialogs();

  const {
    registry,
    selectedAsset,
    selectedAssetIds,
    selectAsset,
    getMaterialDefinition,
    saveMaterialDefinition,
    duplicateMaterial,
    createMaterialInstanceOf,
    getPrefabDefinitionSync,
  } = useAssetBrowser();
  const selectedAssetMultiCount = selectedAssetIds?.length || 0;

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
  const particleEmitter = selectedActor?.getComponent('ParticleEmitter');
  const npcCharacter = selectedActor?.getComponent('NpcCharacter');
  const staticMesh = selectedActor?.getComponent('StaticMesh');

  const materials = useMemo(
    () => listByKind(registry, ASSET_KINDS.material),
    [registry],
  );

  const detailsBody = !selectedActor && selectedAsset ? (
    <AssetDetailsSection asset={selectedAsset} multiCount={selectedAssetMultiCount} />
  ) : !selectedActor ? (
    <p className="bb-muted">Select an actor in the viewport or outliner, or an asset in the Asset Viewer.</p>
  ) : (
          <>
            {selectedActorIds.length > 1 && (
              <p className="bb-muted">{selectedActorIds.length} selected · editing primary</p>
            )}

            <LevelAiAuthoringSection
              disabled={disabled}
              world={world}
              selectedActorIds={selectedActorIds}
              materials={materials}
              executeCommand={executeCommand}
            />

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
              {selectedActor.getComponent('Cell') && <span>Folder</span>}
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

            {selectedSurface && selectedSurface.actorId === selectedActor.id && (
              <SelectedSurfaceDetailsSection
                selectedSurface={selectedSurface}
                surfaceComp={brush || convexBrush || ramp || stair || column || arch || curvedWall}
                alignReferenceSurface={alignReferenceSurface}
                tool={tool}
                disabled={disabled}
                materials={materials}
                assignSelectedSurfaceMaterial={assignSelectedSurfaceMaterial}
                assignSelectedSurfaceUv={assignSelectedSurfaceUv}
                resetSelectedSurfaceUv={resetSelectedSurfaceUv}
                setSelectedSurface={setSelectedSurface}
                getMaterialDefinition={getMaterialDefinition}
                saveMaterialDefinition={saveMaterialDefinition}
                duplicateMaterial={duplicateMaterial}
                createMaterialInstanceOf={createMaterialInstanceOf}
                world={world}
                setStatus={setStatus}
                placeEnvironment={placeEnvironment}
              />
            )}

            <HierarchyDetailsSection
              selectedActor={selectedActor}
              selectedActorIds={selectedActorIds}
              world={world}
              disabled={disabled}
              reparentSelected={reparentSelected}
              setSelectedActorFlags={setSelectedActorFlags}
              assignSelectedToAuthoringLayer={assignSelectedToAuthoringLayer}
              createCell={createCell}
              assignSelectedToCell={assignSelectedToCell}
              prompt={prompt}
            />

            <PrefabDetailsSection
              selectedActor={selectedActor}
              disabled={disabled}
              prompt={prompt}
              getPrefabDefinitionSync={getPrefabDefinitionSync}
              recordSelectedPrefabOverride={recordSelectedPrefabOverride}
              revertSelectedPrefabOverride={revertSelectedPrefabOverride}
              applyPrefabSourceUpdate={applyPrefabSourceUpdate}
              updatePrefabAssetFromSelection={updatePrefabAssetFromSelection}
              unpackSelectedPrefab={unpackSelectedPrefab}
              createPrefabFromSelection={createPrefabFromSelection}
            />

            <TransformDetailsSection
              selectedActor={selectedActor}
              gridSize={gridSize}
              disabled={disabled}
              updateSelectedTransform={updateSelectedTransform}
            />

            <PivotDetailsSection
              selectedActor={selectedActor}
              gridSize={gridSize}
              disabled={disabled}
              pivotEditMode={pivotEditMode}
              setPivotEditMode={setPivotEditMode}
              updateSelectedContentOffset={updateSelectedContentOffset}
              applyPivotPresetToSelected={applyPivotPresetToSelected}
            />

            {brush && (
              <BrushDetailsSection
                brush={brush}
                selectedActor={selectedActor}
                world={world}
                disabled={disabled}
                gridSize={gridSize}
                updateSelectedBrush={updateSelectedBrush}
                convertSelectedToConvexBrush={convertSelectedToConvexBrush}
              />
            )}

            {convexBrush && (
              <ConvexBrushDetailsSection
                convexBrush={convexBrush}
                selectedActor={selectedActor}
                world={world}
                disabled={disabled}
                updateSelectedConvexBrush={updateSelectedConvexBrush}
              />
            )}

            {(brush || convexBrush) && (
              <Collapsible title="Extrude / Clip" storageKey="details.extrudeClip" defaultOpen>
                <div {...tutorialProps('details.extrudeClip')}>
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

            {(brush || convexBrush) && (
              <BrushMaterialDetailsSection
                brush={brush}
                convexBrush={convexBrush}
                disabled={disabled}
                materials={materials}
                selectedAsset={selectedAsset}
                selectAsset={selectAsset}
                updateSelectedBrush={updateSelectedBrush}
                updateSelectedConvexBrush={updateSelectedConvexBrush}
                getMaterialDefinition={getMaterialDefinition}
                saveMaterialDefinition={saveMaterialDefinition}
              />
            )}

            {(brush && isWallBrush(selectedActor) && brush.operation !== 'subtract') || curvedWall ? (
              <WallJoinDetailsSection
                brush={brush}
                disabled={disabled}
                joinSelectedWallToNearest={joinSelectedWallToNearest}
                updateSelectedBrush={updateSelectedBrush}
              />
            ) : null}

            {brush && brush.operation !== 'subtract' && isWallBrush(selectedActor) && (
              <OpeningsDetailsSection
                brush={brush}
                disabled={disabled}
                gridSize={gridSize}
                addBrushOpening={addBrushOpening}
                updateBrushOpening={updateBrushOpening}
                removeBrushOpening={removeBrushOpening}
              />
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

            <DetailsActorEffectSections
              light={light}
              environment={environment}
              primitiveMesh={primitiveMesh}
              staticMesh={staticMesh}
              spawn={spawn}
              particleEmitter={particleEmitter}
              npcCharacter={npcCharacter}
              actorId={selectedActor?.id}
              disabled={disabled}
              world={world}
              materials={materials}
              updateSelectedLight={updateSelectedLight}
              updateSelectedEnvironment={updateSelectedEnvironment}
              updateSelectedPrimitiveMesh={updateSelectedPrimitiveMesh}
              updateSelectedStaticMesh={updateSelectedStaticMesh}
              updateSelectedPlayerSpawn={updateSelectedPlayerSpawn}
              updateSelectedParticleEmitter={updateSelectedParticleEmitter}
              updateSelectedNpcCharacter={updateSelectedNpcCharacter}
            />
          </>
  );

  return (
    <DetailsPanelShell
      docked={docked}
      showCollapseTools={Boolean(selectedActor || selectedAsset)}
    >
      {detailsBody}
    </DetailsPanelShell>
  );
}
