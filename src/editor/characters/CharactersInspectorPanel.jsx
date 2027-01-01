import {
  DEFAULT_CHARACTER_PLAY,
  DEFAULT_CHARACTER_RAGDOLL,
} from '../../characters/characterSchema.js';
import { RAGDOLL_SHOVE_SPEED_PER_UNIT } from '../meshy/previewRagdoll.js';
import { PLAY_CONTROLLER_LABELS } from '../../core/worldPlay.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { InspectorSearchBody } from '../../ui/InspectorSearchBody.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from '../meshy/meshyPreviewChrome.jsx';
import { PreviewIkControls } from '../meshy/PreviewIkControls.jsx';
import { previewRigLabel } from '../meshy/detectSkeletonRig.js';
import { CollisionShapeFields } from './CollisionShapeFields.jsx';
import { RagdollFineTuneFields } from './RagdollFineTuneFields.jsx';
import {
  CharacterHeightSlider,
  CharacterPlayFields,
  ReleaseRange,
  ReleaseSliderField,
} from './CharacterSliderFields.jsx';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';
import { CharactersMeshAssetPanel } from './CharactersMeshAssetPanel.jsx';
import { CharacterPrefabNodeInspector } from './CharacterPrefabNodeInspector.jsx';
import { avatarsPrefabActive } from './useAvatarsActiveDocument.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import { SAVE_AS_LABEL } from '../saveAs.js';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import {
  IconCopy,
  IconDelete,
  IconPlus,
  IconRename,
  IconCancel,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';
import {
  buildCharacterAiMessages,
  parseAndValidateCharacterAi,
} from '../../characters/characterAiPrompt.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';

const NEW_CHARACTER_VALUE = '__new_character__';

function RagdollScrub({
  label,
  value,
  onChange,
  min,
  max,
  step,
  disabled,
  helpId = null,
}) {
  return (
    <ReleaseSliderField
      label={label}
      helpId={helpId}
      fieldKey={`characters.ragdoll.${label}`}
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      labelClassName="bb-field-caption"
      onSave={onChange}
    />
  );
}

/**
 * Right-hand Characters inspector: identity, mesh, preview chrome, stats,
 * rig check, settings, ragdoll — all as Details-style collapsible sections.
 */
export function CharactersInspectorPanel({
  character,
  controller = null,
  characterChoices = [],
  onSelectCharacter = null,
  onNewCharacter = null,
  meshChoices = [],
  meshAsset = null,
  currentMeshIsSkeletal = true,
  skeletalMeshCount = 0,
  busy = false,
  testClips = [],
  playingClip = null,
  onPlayClip,
  onStopClip,
  onChangeRagdoll,
  onRestartRagdoll,
  onApplyRagdollHit = null,
  /** Clear preview limp (standing restore) — not slider defaults. */
  onResetRagdollPreview = null,
  onResetRagdollSettings,
  ragdollPresets = [],
  ragdollPresetId = 'builtin:default',
  onRagdollPresetId,
  onApplyRagdollPreset,
  onSaveRagdollPreset,
  onDeleteRagdollPreset,
  onChangeHeight,
  onChangeMesh,
  prefabSession = null,
  prefabWorld = null,
  prefabSelectedActorIds = [],
  prefabSockets = [],
  prefabSelectedSocketId = null,
  prefabMeshes = [],
  prefabBoneNames = [],
  getMeshUrl = null,
  onChangePrefabSocket = null,
  onChangePlay,
  onChangeControllerPlay,
  onRenameCharacter,
  onDuplicateCharacter = null,
  onSaveAsCharacter = null,
  onSavePrefab = null,
  prefabDirty = false,
  canUndoPrefab = false,
  canRedoPrefab = false,
  onUndoPrefab = null,
  onRedoPrefab = null,
  onRevertPrefab = null,
  onSaveController = null,
  controllerDirty = false,
  canUndoController = false,
  canRedoController = false,
  onUndoController = null,
  onRedoController = null,
  onRevertController = null,
  activeDocument = 'prefab',
  onActivatePrefab = null,
  onActivateController = null,
  onChangeCollision,
  onCommitCollision = null,
  onCollisionGestureStart = null,
  onCollisionGestureCancel = null,
  onApplyAiAuthoring = null,
  onDeleteCharacter,
  onRenameController,
  collisionShape = null,
  onOpenMetrics,
  onFindReferences = null,
  ragdoll = null,
  /** True while the limp sim is running (after a hit). */
  ragdollPhysicsActive = false,
  ragdollShowCollision = true,
  onRagdollShowCollisionChange = null,
  ragdollShowShotTrace = false,
  onRagdollShowShotTraceChange = null,
  ragdollNavAim = false,
  onRagdollNavAimChange = null,
  ragdollEditorOpen = false,
  onRagdollEditorOpenChange = null,
  selectedJointKey = null,
  onSelectJointKey = null,
  ragdollOverlapCount = 0,
  ragdollAutoReset = true,
  onRagdollAutoResetChange = null,
  ragdollSimSpeed = 1,
  onRagdollSimSpeedChange = null,
  previewUi,
  onPreviewUiChange,
  plantFeet = false,
  onPlantFeet = null,
  plantLeft = true,
  onPlantLeft = null,
  plantRight = true,
  onPlantRight = null,
  plantFeetBlend = 1,
  onPlantFeetBlend = null,
  plantFloorOffset = 0,
  onPlantFloorOffset = null,
  plantHands = false,
  onPlantHands = null,
  plantHandLeft = true,
  onPlantHandLeft = null,
  plantHandRight = true,
  onPlantHandRight = null,
  plantHandsBlend = 1,
  onPlantHandsBlend = null,
  lookAt = false,
  onLookAt = null,
  lookAtBlend = 1,
  onLookAtBlend = null,
  previewStats = null,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const ragdollSettings = ragdoll || character?.ragdoll || DEFAULT_CHARACTER_RAGDOLL;
  const ragdollPhysics = Boolean(ragdollPhysicsActive);
  const forceUnits = Number.isFinite(ragdollSettings.impulseStrength)
    ? ragdollSettings.impulseStrength
    : 0;
  const forceShoveMs = forceUnits * RAGDOLL_SHOVE_SPEED_PER_UNIT;
  const patchPreview = (partial) => onPreviewUiChange?.(partial);
  const rigLabel = previewRigLabel(previewStats);

  const onCharacterSelectChange = (value) => {
    if (value === NEW_CHARACTER_VALUE) {
      void onNewCharacter?.();
      return;
    }
    onSelectCharacter?.(value || null);
  };

  const characterSelect = (
    <label className="bb-field" {...helpProps('characters.library')}>
      <span className="bb-field-caption">Character</span>
      <AssetSelect
        disabled={busy}
        value={character?.id || ''}
        assets={characterChoices.map((c) => ({ ...c, kind: 'character' }))}
        leading={[{ value: '', label: 'None (controller only)' }]}
        trailing={[{ value: NEW_CHARACTER_VALUE, label: 'New Character…' }]}
        ariaLabel="Character"
        onChange={onCharacterSelectChange}
      />
    </label>
  );

  const playTestClip = (name) => {
    if (ragdollPhysics) return;
    onPlayClip?.(name);
  };

  const openInspectorMenu = (event) => {
    if (!character) return;
    if (event.target.closest('button, a, input, textarea, select, label')) return;
    openFromEvent(event, [
      ...(onRenameCharacter ? [{
        id: 'rename',
        label: 'Rename…',
        onSelect: () => { void onRenameCharacter(); },
      }] : []),
      ...(onDeleteCharacter ? [{
        id: 'delete',
        label: 'Delete',
        onSelect: () => { void onDeleteCharacter(); },
      }] : []),
      ...(onFindReferences ? [{
        id: 'find-references',
        label: 'Find References…',
        onSelect: () => { onFindReferences(); },
      }] : []),
      ...(onOpenMetrics ? [
        { id: 'sep', separator: true },
        {
          id: 'metrics',
          label: 'Metrics…',
          onSelect: () => { onOpenMetrics(); },
        },
      ] : []),
      ...(playingClip ? [
        { id: 'sep-stop', separator: true },
        {
          id: 'stop',
          label: 'Stop clip',
          onSelect: () => { onStopClip?.(); },
        },
      ] : []),
    ]);
  };

  const openClipMenu = (event, clip) => {
    openFromEvent(event, [
      {
        id: 'play',
        label: playingClip === clip.name ? 'Replay' : 'Play',
        disabled: ragdollPhysics,
        onSelect: () => { playTestClip(clip.name); },
      },
      ...(playingClip === clip.name ? [{
        id: 'stop',
        label: 'Stop',
        onSelect: () => { onStopClip?.(); },
      }] : []),
    ]);
  };

  const prefabActive = avatarsPrefabActive(character, activeDocument);
  const saveLabel = prefabActive ? 'Save Prefab' : 'Save Controller';
  const draftDirty = prefabActive ? prefabDirty : controllerDirty;
  const canUndoDraft = prefabActive ? canUndoPrefab : canUndoController;
  const canRedoDraft = prefabActive ? canRedoPrefab : canRedoController;
  const characterActions = (
    <EditorActionBar
      label="Avatars actions"
      groups={[
        {
          label: prefabActive ? 'Character draft' : 'Controller draft',
          actions: [
            {
              label: saveLabel,
              title: saveLabel,
              primary: true,
              large: true,
              disabled: busy || !draftDirty || (!prefabActive && !controller),
              onClick: () => { void (prefabActive ? onSavePrefab?.() : onSaveController?.()); },
              icon: <IconSave width={20} height={20} />,
            },
            {
              label: SAVE_AS_LABEL,
              large: true,
              disabled: busy || !character,
              onClick: () => { void onSaveAsCharacter?.(); },
              icon: <IconSaveAs width={20} height={20} />,
            },
            {
              label: 'Undo',
              large: true,
              disabled: busy || !canUndoDraft,
              onClick: () => { if (prefabActive) onUndoPrefab?.(); else onUndoController?.(); },
              icon: <IconUndo width={20} height={20} />,
            },
            {
              label: 'Redo',
              large: true,
              disabled: busy || !canRedoDraft,
              onClick: () => { if (prefabActive) onRedoPrefab?.(); else onRedoController?.(); },
              icon: <IconRedo width={20} height={20} />,
            },
            {
              label: 'Cancel',
              disabled: busy || !draftDirty,
              onClick: () => { void (prefabActive ? onRevertPrefab?.() : onRevertController?.()); },
              icon: <IconCancel />,
            },
          ],
        },
        {
          label: 'Create character',
          actions: [
            {
              label: 'New',
              disabled: busy,
              onClick: () => { void onNewCharacter?.(); },
              icon: <IconPlus />,
            },
            {
              label: 'Duplicate',
              disabled: busy || !character,
              onClick: () => { void onDuplicateCharacter?.(); },
              icon: <IconCopy />,
            },
            {
              label: 'Rename',
              disabled: busy || !character,
              onClick: () => { void onRenameCharacter?.(); },
              icon: <IconRename />,
            },
            {
              label: 'Delete',
              disabled: busy || !character,
              onClick: () => { void onDeleteCharacter?.(); },
              icon: <IconDelete />,
            },
          ],
        },
      ]}
    />
  );

  if (!character && !controller) {
    return (
      <aside className="bb-characters__inspector" {...tutorialProps('characters.inspector')}>
        <EditorIdentityBar editorId="charactersEditor" />
        {characterActions}
        <p className="bb-muted">Select a controller or character to edit.</p>
      </aside>
    );
  }

  if (!character && controller) {
    return (
      <aside
        className="bb-characters__inspector"
        {...tutorialProps('characters.inspector')}
      >
        <EditorIdentityBar editorId="charactersEditor" />
        <InspectorSearchBody
          helpId="characters.inspectorSearch"
          placeholder="Search inspector"
          ariaLabel="Search inspector"
        >
        <CollapsibleGroup showControls={false} storagePrefixes={['characters.']}>
          <div className="bb-characters__inspector-toolbar">
            {characterActions}
            <CollapsibleGroupToolbar collapseHelpProps={helpProps('characters.collapseSections')} />
          </div>
          <Collapsible title="Character" storageKey="characters.identity" defaultOpen>
            {characterSelect}
          </Collapsible>
          <Collapsible title="Controller" storageKey="characters.controller" defaultOpen>
            <p className="bb-characters__inspector-name">{controller.name}</p>
            <p className="bb-muted">
              Mode:
              {' '}
              {PLAY_CONTROLLER_LABELS[controller.controllerId] || controller.controllerId}
              {controller.builtin ? ' (built-in)' : ''}
            </p>
            <div className="bb-characters__clip-actions">
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy}
                onClick={() => { void onRenameController?.(); }}
              >
                Rename
              </button>
            </div>
          </Collapsible>

          <Collapsible title="Collision" storageKey="characters.collision" defaultOpen>
            <CollisionShapeFields
              shape={collisionShape}
              disabled={busy}
              onChange={onChangeCollision}
              onCommit={onCommitCollision}
              onGestureStart={onCollisionGestureStart}
              onCancel={onCollisionGestureCancel}
              onActivate={onActivateController}
            />
          </Collapsible>

          <Collapsible title="Play / Camera" storageKey="characters.play" defaultOpen>
            <FieldMemoryScope owner={`controller:${controller.id}`}>
            <CharacterPlayFields
              key={controller.id}
              play={controller.play || DEFAULT_CHARACTER_PLAY}
              disabled={busy}
              onSave={onChangeControllerPlay}
            />
            </FieldMemoryScope>
          </Collapsible>

          <Collapsible title="Preview" storageKey="characters.preview" defaultOpen>
            {previewUi && (
              <MeshyPreviewToolbar
                className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
                showViewMode={false}
                light={previewUi.light}
                onLightChange={(v) => patchPreview({ light: v })}
              />
            )}
            <div className="bb-characters__clip-actions">
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                {...helpProps('characters.openMetrics')}
                onClick={() => { onOpenMetrics?.(); }}
              >
                Metrics…
              </button>
            </div>
          </Collapsible>
        </CollapsibleGroup>
        </InspectorSearchBody>
      </aside>
    );
  }

  return (
    <aside
      className="bb-characters__inspector"
      onContextMenu={openInspectorMenu}
      {...tutorialProps('characters.inspector')}
    >
      <EditorIdentityBar editorId="charactersEditor" />
      <InspectorSearchBody
        helpId="characters.inspectorSearch"
        placeholder="Search inspector"
        ariaLabel="Search inspector"
      >
      <FieldMemoryScope owner={`character:${character?.id || ''}`}>
      <CollapsibleGroup showControls={false} storagePrefixes={['characters.']}>
        <div className="bb-characters__inspector-toolbar">
          {characterActions}
          <CollapsibleGroupToolbar collapseHelpProps={helpProps('characters.collapseSections')} />
        </div>
        <AiAuthoringPanel
          domainId="characters"
          storageKey="characters.aiAuthoring"
          disabled={busy || !character}
          contextSnapshot={character}
          buildMessages={({ prompt, refine, contextSnapshot }) => buildCharacterAiMessages({
            prompt,
            refine,
            character: contextSnapshot,
          })}
          parseAndValidate={(raw) => parseAndValidateCharacterAi(raw, character)}
          onApply={(patch) => { void onApplyAiAuthoring?.(patch); }}
        />
        <Collapsible title="Character" storageKey="characters.identity" defaultOpen>
          {characterSelect}
          <div className="bb-characters__clip-actions">
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={busy}
              onClick={() => { void onRenameCharacter?.(); }}
            >
              Rename
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={busy}
              onClick={() => { void onDeleteCharacter?.(); }}
            >
              Delete
            </button>
          </div>
          {character.meshyRigTaskId && (
            <p className="bb-muted">
              Meshy rig task
              {' '}
              {character.meshyRigTaskId.slice(0, 12)}
              …
            </p>
          )}
          {rigLabel && (
            <p className="bb-muted" {...helpProps('characters.meshRig')}>
              Rig:
              {' '}
              {rigLabel}
            </p>
          )}
        </Collapsible>

        <Collapsible title="Mesh" storageKey="characters.mesh" defaultOpen>
          <label className="bb-field" {...helpProps('characters.meshAsset')}>
            <span className="bb-field-caption">Skeletal mesh</span>
            <AssetSelect
              disabled={busy}
              value={character.meshAssetId}
              assets={meshChoices}
              labelFor={(m) => `${m.name}${!isSkeletalMeshAsset(m) ? ' (not skinned)' : ''}`}
              onChange={(id) => { void onChangeMesh?.(id); }}
            />
          </label>
          {!currentMeshIsSkeletal && (
            <p className="bb-muted is-bad">
              Current mesh is not marked skeletal. Pick a rigged / skinned mesh.
            </p>
          )}
          {skeletalMeshCount === 0 && (
            <p className="bb-muted">
              No skeletal meshes in the Content Browser yet. Use Meshy Auto-rig → Import Model.
            </p>
          )}
        </Collapsible>

        {(prefabSelectedSocketId || prefabSelectedActorIds?.[0]) ? (
          <Collapsible title="Prefab node" storageKey="characters.prefabNode" defaultOpen>
            <div
              onFocusCapture={() => onActivatePrefab?.()}
              onPointerDown={() => onActivatePrefab?.()}
            >
              <CharacterPrefabNodeInspector
                session={prefabSession}
                world={prefabWorld}
                selectedActorIds={prefabSelectedActorIds}
                sockets={prefabSockets}
                selectedSocketId={prefabSelectedSocketId}
                meshes={prefabMeshes}
                boneNames={prefabBoneNames}
                bodyMeshAssetId={character?.meshAssetId || null}
                getMeshUrl={getMeshUrl}
                disabled={busy}
                onChangeSocket={onChangePrefabSocket}
              />
            </div>
          </Collapsible>
        ) : null}

        <Collapsible title="Preview" storageKey="characters.preview" defaultOpen>
          {previewUi && (
            <MeshyPreviewToolbar
              className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
              showViewMode={false}
              light={previewUi.light}
              onLightChange={(v) => patchPreview({ light: v })}
            />
          )}
          <div className="bb-characters__clip-actions">
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              {...helpProps('characters.openMetrics')}
              onClick={() => { onOpenMetrics?.(); }}
            >
              Metrics…
            </button>
          </div>
        </Collapsible>

        <Collapsible title="Preview IK" storageKey="characters.previewIk" defaultOpen>
          <PreviewIkControls
            helpNs="characters"
            busy={busy}
            plantFeet={plantFeet}
            onPlantFeet={onPlantFeet}
            plantLeft={plantLeft}
            onPlantLeft={onPlantLeft}
            plantRight={plantRight}
            onPlantRight={onPlantRight}
            plantFeetBlend={plantFeetBlend}
            onPlantFeetBlend={onPlantFeetBlend}
            plantFloorOffset={plantFloorOffset}
            onPlantFloorOffset={onPlantFloorOffset}
            plantHands={plantHands}
            onPlantHands={onPlantHands}
            plantHandLeft={plantHandLeft}
            onPlantHandLeft={onPlantHandLeft}
            plantHandRight={plantHandRight}
            onPlantHandRight={onPlantHandRight}
            plantHandsBlend={plantHandsBlend}
            onPlantHandsBlend={onPlantHandsBlend}
            lookAt={lookAt}
            onLookAt={onLookAt}
            lookAtBlend={lookAtBlend}
            onLookAtBlend={onLookAtBlend}
          />
        </Collapsible>

        <Collapsible title="Mesh info" storageKey="characters.stats" defaultOpen={false}>
          <MeshyPreviewStats
            stats={previewStats}
            className="bb-meshy-preview__stats bb-meshy-preview__stats--panel"
          />
          {!previewStats && (
            <p className="bb-muted">Load a mesh to see triangle / size stats.</p>
          )}
        </Collapsible>

        <CharactersMeshAssetPanel meshAsset={meshAsset} />

        <Collapsible title="Rig check" storageKey="characters.rigCheck" defaultOpen>
          <div {...tutorialProps('characters.rigCheck')}>
          {testClips.length > 0 ? (
            <ul className="bb-characters__clip-list">
              {testClips.map((clip) => {
                const isPlaying = playingClip === clip.name;
                return (
                  <li key={clip.name}>
                    <button
                      type="button"
                      className={`bb-characters__clip${isPlaying ? ' is-playing' : ''}`}
                      disabled={busy || ragdollPhysics}
                      onClick={() => playTestClip(clip.name)}
                      onContextMenu={(e) => openClipMenu(e, clip)}
                    >
                      <span className="bb-characters__clip-name">
                        {isPlaying ? '▶ ' : ''}
                        {clip.name}
                      </span>
                      {clip.duration != null && (
                        <span className="bb-muted">{Number(clip.duration).toFixed(2)}s</span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="bb-muted">Need a skinned mesh for Test/Idle, Wave, Look, Run.</p>
          )}
          {playingClip && (
            <div className="bb-characters__clip-actions">
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy}
                onClick={() => onStopClip?.()}
              >
                Stop
              </button>
            </div>
          )}
          </div>
        </Collapsible>

        <Collapsible title="Play / Camera" storageKey="characters.play" defaultOpen>
          <div {...tutorialProps('characters.play')}>
            <CharacterPlayFields
              key={character.id}
              play={character.play || DEFAULT_CHARACTER_PLAY}
              disabled={busy}
              onSave={onChangePlay}
            />
          </div>
        </Collapsible>

        <Collapsible title="Collision" storageKey="characters.collision" defaultOpen>
            <CollisionShapeFields
              shape={collisionShape}
              disabled={busy}
              onChange={onChangeCollision}
              onCommit={onCommitCollision}
              onGestureStart={onCollisionGestureStart}
              onCancel={onCollisionGestureCancel}
              onActivate={onActivateController}
            />
        </Collapsible>

        <Collapsible title="Settings" storageKey="characters.settings" defaultOpen={false}>
          <div {...tutorialProps('characters.settings')}>
          <CharacterHeightSlider
            key={character.id}
            heightMeters={character.heightMeters}
            disabled={busy}
            onSave={onChangeHeight}
          />
          </div>
        </Collapsible>

        <Collapsible title="Ragdoll" storageKey="characters.ragdoll" defaultOpen>
          <div {...tutorialProps('characters.ragdoll')}>
            <div className="bb-characters__ragdoll-force">
              <button
                type="button"
                className={`bb-btn bb-characters__ragdoll-test${ragdollNavAim ? ' is-active' : ''}`}
                disabled={busy}
                aria-pressed={Boolean(ragdollNavAim)}
                title={ragdollNavAim
                  ? 'Exit Aim mode'
                  : 'Enter Aim mode — hover a bone, left-click to Apply'}
                {...helpProps('characters.ragdollNavAim')}
                onClick={() => onRagdollNavAimChange?.(!ragdollNavAim)}
              >
                Test ragdoll
              </button>

              <button
                type="button"
                className={`bb-btn bb-characters__ragdoll-edit${ragdollEditorOpen ? ' is-active' : ''}`}
                disabled={busy}
                aria-pressed={Boolean(ragdollEditorOpen)}
                title={ragdollEditorOpen
                  ? 'Stop editing ragdoll joints'
                  : 'Edit ragdoll — body presets and joint bend limits on this preview'}
                {...helpProps('characters.ragdollEdit')}
                onClick={() => onRagdollEditorOpenChange?.(!ragdollEditorOpen)}
              >
                Edit ragdoll
              </button>

              <label
                className="bb-field bb-field--row"
                {...helpProps('characters.ragdollShotTrace')}
              >
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={Boolean(ragdollShowShotTrace)}
                  onChange={(e) => onRagdollShowShotTraceChange?.(e.target.checked)}
                />
                <span>Show shot trace</span>
              </label>

              <ReleaseRange
                value={forceUnits}
                onSave={(v) => onChangeRagdoll?.({ impulseStrength: v })}
              >
                {(shown, range) => (
                  <label
                    className="bb-characters__ragdoll-force-slider"
                    {...helpProps('characters.ragdollForceAmount')}
                  >
                    <span className="bb-characters__ragdoll-force-slider-label">Force</span>
                    <input
                      type="range"
                      className="bb-characters__ragdoll-force-range"
                      disabled={busy}
                      min={0}
                      max={1.5}
                      step={0.01}
                      value={shown}
                      aria-label="Force"
                      {...range}
                    />
                    <span className="bb-characters__ragdoll-force-slider-value bb-characters__ragdoll-force-ref">
                      <input
                        type="number"
                        className="bb-input bb-characters__ragdoll-force-units"
                        disabled={busy}
                        min={0}
                        max={1.5}
                        step={0.01}
                        value={Number(shown.toFixed(2))}
                        aria-label="Force units"
                        title="Force units (saved on the character)"
                        onChange={(e) => {
                          const n = Number(e.target.value);
                          if (!Number.isFinite(n)) return;
                          onChangeRagdoll?.({
                            impulseStrength: Math.min(1.5, Math.max(0, n)),
                          });
                        }}
                      />
                      <span
                        className="bb-characters__ragdoll-force-ms"
                        title={`${RAGDOLL_SHOVE_SPEED_PER_UNIT} m/s per Force unit — weapon shove reference`}
                      >
                        {`~${forceShoveMs < 10 ? forceShoveMs.toFixed(1) : Math.round(forceShoveMs)} m/s`}
                      </span>
                    </span>
                  </label>
                )}
              </ReleaseRange>
              <div className="bb-characters__ragdoll-force-actions" role="group" aria-label="Force actions">
                <button
                  type="button"
                  className="bb-btn bb-characters__ragdoll-force-apply"
                  disabled={busy}
                  title="Fire the current Force (arms ragdoll; hips unless Aim mode last hit a bone)"
                  {...helpProps('characters.ragdollForceApply')}
                  onClick={() => {
                    onApplyRagdollHit?.({
                      impulseStrength: ragdollSettings.impulseStrength,
                      torqueStrength: ragdollSettings.torqueStrength,
                      impulseUpBias: ragdollSettings.impulseUpBias,
                      impulseAim: ragdollSettings.impulseAim,
                      impulseTarget: ragdollSettings.impulseTarget,
                    });
                  }}
                >
                  Apply
                </button>
                <button
                  type="button"
                  className="bb-btn bb-characters__ragdoll-force-reset"
                  disabled={busy || !ragdollPhysics}
                  title="Restore standing pose immediately"
                  {...helpProps('characters.ragdollReset')}
                  onClick={() => onResetRagdollPreview?.()}
                >
                  Reset
                </button>
              </div>

              <label
                className="bb-field bb-field--row"
                {...helpProps('characters.ragdollAutoReset')}
              >
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={ragdollAutoReset !== false}
                  onChange={(e) => onRagdollAutoResetChange?.(e.target.checked)}
                />
                <span>Auto reset</span>
              </label>

              <ReleaseRange
                value={Number.isFinite(ragdollSettings.settleStillSeconds)
                  ? ragdollSettings.settleStillSeconds
                  : 2.75}
                onSave={(v) => onChangeRagdoll?.({ settleStillSeconds: v })}
              >
                {(shown, range) => (
                  <label
                    className="bb-characters__ragdoll-force-slider"
                    {...helpProps('characters.ragdollSimLength')}
                  >
                    <span className="bb-characters__ragdoll-force-slider-label">Sim length</span>
                    <input
                      type="range"
                      className="bb-characters__ragdoll-force-range"
                      disabled={busy || ragdollAutoReset === false}
                      min={0.25}
                      max={8}
                      step={0.25}
                      value={shown}
                      aria-label="Sim length"
                      {...range}
                    />
                    <span className="bb-characters__ragdoll-force-slider-value">
                      {Number(shown || 2.75).toFixed(2)}s
                    </span>
                  </label>
                )}
              </ReleaseRange>

              <label
                className="bb-characters__ragdoll-force-slider"
                {...helpProps('characters.ragdollSimSpeed')}
              >
                <span className="bb-characters__ragdoll-force-slider-label">Sim speed</span>
                <input
                  type="range"
                  className="bb-characters__ragdoll-force-range"
                  disabled={busy}
                  min={0.05}
                  max={2}
                  step={0.05}
                  value={Number(ragdollSimSpeed) || 1}
                  aria-label="Sim speed"
                  onChange={(e) => {
                    onRagdollSimSpeedChange?.(Number(e.target.value));
                  }}
                />
                <span className="bb-characters__ragdoll-force-slider-value">
                  {Number(ragdollSimSpeed || 1).toFixed(2)}×
                </span>
              </label>

              <label
                className="bb-field bb-field--row"
                {...helpProps('characters.ragdollShowCollision')}
              >
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={ragdollShowCollision !== false}
                  onChange={(e) => onRagdollShowCollisionChange?.(e.target.checked)}
                />
                <span>Show collision</span>
              </label>
              <div className="bb-characters__clip-actions">
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy || !ragdollPhysics}
                  {...helpProps('characters.ragdollRestartFall')}
                  onClick={() => onRestartRagdoll?.()}
                >
                  Restart fall
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  {...helpProps('characters.ragdollResetDefaults')}
                  onClick={() => onResetRagdollSettings?.()}
                >
                  Reset defaults
                </button>
              </div>
            </div>

            {ragdollEditorOpen ? (
              <RagdollFineTuneFields
                ragdoll={ragdollSettings}
                heightMeters={character?.heightMeters ?? null}
                selectedJointKey={selectedJointKey}
                onSelectJointKey={onSelectJointKey}
                onChangeRagdoll={onChangeRagdoll}
                onChangeHeight={onChangeHeight}
                busy={busy}
                limpActive={ragdollPhysics}
                overlapCount={ragdollOverlapCount}
              />
            ) : null}

            <div className="bb-characters__ragdoll-tune">
              <p className="bb-characters__inspector-subtitle">Presets</p>
              <label className="bb-field" {...helpProps('characters.ragdollPresets')}>
                <span className="bb-field-caption">Preset</span>
                <select
                  className="bb-select"
                  disabled={busy}
                  value={ragdollPresetId}
                  onChange={(e) => {
                    const id = e.target.value;
                    onRagdollPresetId?.(id);
                    onApplyRagdollPreset?.(id);
                  }}
                >
                  {ragdollPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.builtin ? `${p.name} (built-in)` : p.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="bb-characters__clip-actions">
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy || !ragdollPresets.length}
                  onClick={() => onApplyRagdollPreset?.(ragdollPresetId)}
                  title="Re-apply the selected preset (after manual tweaks)"
                  {...helpProps('characters.ragdollPresetApply')}
                >
                  Apply
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  {...helpProps('characters.ragdollPresetSave')}
                  onClick={() => { void onSaveRagdollPreset?.(); }}
                >
                  {SAVE_AS_LABEL}
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy || String(ragdollPresetId).startsWith('builtin:')}
                  {...helpProps('characters.ragdollPresetDelete')}
                  onClick={() => { void onDeleteRagdollPreset?.(); }}
                >
                  Delete
                </button>
              </div>

              <p className="bb-characters__inspector-subtitle">Forces</p>
              <RagdollScrub
                label="Gravity scale"
                helpId="characters.ragdollGravityScale"
                value={ragdollSettings.gravityScale}
                min={0.05}
                max={3}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ gravityScale: v })}
              />
              <RagdollScrub
                label="Death torque"
                helpId="characters.ragdollDeathTorque"
                value={ragdollSettings.torqueStrength}
                min={0}
                max={0.12}
                step={0.002}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ torqueStrength: v })}
              />
              <RagdollScrub
                label="Impulse up bias"
                helpId="characters.ragdollImpulseUpBias"
                value={ragdollSettings.impulseUpBias}
                min={0}
                max={2}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ impulseUpBias: v })}
              />

              <p className="bb-characters__inspector-subtitle">Bodies</p>
              <RagdollScrub
                label="Capsule radius scale"
                helpId="characters.ragdollRadiusScale"
                value={ragdollSettings.radiusScale}
                min={0.25}
                max={2.5}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ radiusScale: v })}
              />
              <RagdollScrub
                label="Density scale"
                helpId="characters.ragdollDensityScale"
                value={ragdollSettings.densityScale}
                min={0.15}
                max={4}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ densityScale: v })}
              />
              <RagdollScrub
                label="Linear damping"
                helpId="characters.ragdollLinearDamping"
                value={ragdollSettings.linearDamping}
                min={0}
                max={5}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ linearDamping: v })}
              />
              <RagdollScrub
                label="Angular damping"
                helpId="characters.ragdollAngularDamping"
                value={ragdollSettings.angularDamping}
                min={0}
                max={5}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ angularDamping: v })}
              />

              <p className="bb-characters__inspector-subtitle">Contacts</p>
              <RagdollScrub
                label="Floor friction"
                helpId="characters.ragdollFloorFriction"
                value={ragdollSettings.floorFriction}
                min={0}
                max={2}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ floorFriction: v })}
              />
              <RagdollScrub
                label="Body friction"
                helpId="characters.ragdollBodyFriction"
                value={ragdollSettings.bodyFriction}
                min={0}
                max={2}
                step={0.05}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ bodyFriction: v })}
              />
              <RagdollScrub
                label="Restitution (bounce)"
                helpId="characters.ragdollRestitution"
                value={ragdollSettings.restitution}
                min={0}
                max={0.8}
                step={0.02}
                disabled={busy}
                onChange={(v) => onChangeRagdoll?.({ restitution: v })}
              />
            </div>
          </div>
        </Collapsible>
      </CollapsibleGroup>
      </FieldMemoryScope>
      </InspectorSearchBody>
    </aside>
  );
}
