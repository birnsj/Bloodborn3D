import {
  DEFAULT_CHARACTER_PLAY,
  DEFAULT_CHARACTER_RAGDOLL,
  RAGDOLL_IMPULSE_TARGET_LABELS,
  RAGDOLL_IMPULSE_TARGETS,
} from '../../characters/characterSchema.js';
import {
  RAGDOLL_FORCE_DIRECTIONS,
  RAGDOLL_FORCE_DROP,
} from '../../characters/ragdollHitActions.js';
import { PLAY_CONTROLLER_LABELS } from '../../core/worldPlay.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from '../meshy/meshyPreviewChrome.jsx';
import { PreviewIkControls } from '../meshy/PreviewIkControls.jsx';
import { previewRigLabel } from '../meshy/detectSkeletonRig.js';
import { PlayCameraFields } from '../play/PlayCameraFields.jsx';
import { CollisionShapeFields } from './CollisionShapeFields.jsx';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import {
  buildCharacterAiMessages,
  parseAndValidateCharacterAi,
} from '../../characters/characterAiPrompt.js';

const NEW_CHARACTER_VALUE = '__new_character__';

function RagdollScrub({
  label,
  value,
  onChange,
  min,
  max,
  step,
  disabled,
}) {
  return (
    <label className="bb-field">
      <span className="bb-field-caption">{label}</span>
      <ScrubNumberInput
        className="bb-input"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={onChange}
      />
    </label>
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
  /** Clear pad + pick a natural random body part / mild Force jitter (does not fire). */
  onRandomizeRagdollHit = null,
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
  onChangePlay,
  onChangeControllerPlay,
  onRenameCharacter,
  onApplyAiAuthoring = null,
  onDeleteCharacter,
  onRenameController,
  collisionShape = null,
  onChangeCollision,
  onOpenMetrics,
  onFindReferences = null,
  ragdoll = null,
  ragdollEnabled: ragdollEnabledProp = null,
  /** True while the limp sim is running (after a hit). */
  ragdollPhysicsActive = false,
  ragdollShowCollision = true,
  onRagdollShowCollisionChange = null,
  ragdollShowShotTrace = false,
  onRagdollShowShotTraceChange = null,
  ragdollNavAim = false,
  onRagdollNavAimChange = null,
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
  onFocusPreview,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const ragdollSettings = ragdoll || character?.ragdoll || DEFAULT_CHARACTER_RAGDOLL;
  const ragdollEnabled = ragdollEnabledProp != null
    ? ragdollEnabledProp
    : ragdollSettings.enabled === true;
  const ragdollPhysics = Boolean(ragdollPhysicsActive);
  const patchPreview = (partial) => onPreviewUiChange?.(partial);
  const rigLabel = previewRigLabel(previewStats);

  const onCharacterSelectChange = (event) => {
    const value = event.target.value;
    if (value === NEW_CHARACTER_VALUE) {
      void onNewCharacter?.();
      return;
    }
    onSelectCharacter?.(value || null);
  };

  const characterSelect = (
    <label className="bb-field" {...helpProps('characters.library')}>
      <span className="bb-field-caption">Character</span>
      <select
        className="bb-select"
        disabled={busy}
        value={character?.id || ''}
        onChange={onCharacterSelectChange}
        aria-label="Character"
      >
        <option value="">None (controller only)</option>
        {characterChoices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name || c.id}
          </option>
        ))}
        <option value={NEW_CHARACTER_VALUE}>New Character…</option>
      </select>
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

  if (!character && !controller) {
    return (
      <aside className="bb-characters__inspector" {...tutorialProps('characters.inspector')}>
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
        <CollapsibleGroup showControls={false} storagePrefixes={['characters.']}>
          <div className="bb-characters__inspector-toolbar">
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
            />
          </Collapsible>

          <Collapsible title="Play / Camera" storageKey="characters.play" defaultOpen>
            <PlayCameraFields
              play={controller.play || DEFAULT_CHARACTER_PLAY}
              disabled={busy}
              onChange={(partial) => onChangeControllerPlay?.(partial)}
            />
          </Collapsible>

          <Collapsible title="Preview" storageKey="characters.preview" defaultOpen>
            {previewUi && (
              <MeshyPreviewToolbar
                className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
                viewMode={previewUi.viewMode}
                onViewModeChange={(v) => patchPreview({ viewMode: v })}
                light={previewUi.light}
                onLightChange={(v) => patchPreview({ light: v })}
                onFocus={onFocusPreview}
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
      </aside>
    );
  }

  return (
    <aside
      className="bb-characters__inspector"
      onContextMenu={openInspectorMenu}
      {...tutorialProps('characters.inspector')}
    >
      <CollapsibleGroup showControls={false} storagePrefixes={['characters.']}>
        <div className="bb-characters__inspector-toolbar">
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
            <select
              className="bb-select"
              disabled={busy}
              value={character.meshAssetId}
              onChange={(e) => { void onChangeMesh?.(e.target.value); }}
            >
              {meshChoices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {!isSkeletalMeshAsset(m) ? ' (not skinned)' : ''}
                </option>
              ))}
            </select>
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

        <Collapsible title="Preview" storageKey="characters.preview" defaultOpen>
          {previewUi && (
            <MeshyPreviewToolbar
              className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
              viewMode={previewUi.viewMode}
              onViewModeChange={(v) => patchPreview({ viewMode: v })}
              light={previewUi.light}
              onLightChange={(v) => patchPreview({ light: v })}
              onFocus={onFocusPreview}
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
            <PlayCameraFields
              play={character.play || DEFAULT_CHARACTER_PLAY}
              disabled={busy}
              onChange={(partial) => onChangePlay?.(partial)}
            />
          </div>
        </Collapsible>

        <Collapsible title="Collision" storageKey="characters.collision" defaultOpen>
          <CollisionShapeFields
            shape={collisionShape}
            disabled={busy}
            onChange={onChangeCollision}
          />
        </Collapsible>

        <Collapsible title="Settings" storageKey="characters.settings" defaultOpen={false}>
          <div {...tutorialProps('characters.settings')}>
          <label className="bb-field">
            <span className="bb-field-caption">Height (m)</span>
            <ScrubNumberInput
              className="bb-input"
              min={0.1}
              max={4}
              step={0.01}
              disabled={busy}
              value={character.heightMeters ?? 1.7}
              placeholder="e.g. 1.7"
              onChange={(v) => {
                onChangeHeight?.(Number.isFinite(v) && v > 0 ? v : null);
              }}
            />
          </label>
          </div>
        </Collapsible>

        <Collapsible title="Ragdoll" storageKey="characters.ragdoll" defaultOpen>
          <div {...tutorialProps('characters.ragdoll')}>
            <div className="bb-characters__ragdoll-force" {...helpProps('characters.ragdollForce')}>
              <p className="bb-characters__inspector-subtitle">Force direction</p>
              <div className="bb-characters__ragdoll-dir-pad" role="group" aria-label="Force direction">
                {[...RAGDOLL_FORCE_DIRECTIONS, RAGDOLL_FORCE_DROP].map((dir) => {
                  const active = !ragdollNavAim && ragdollSettings.impulseAim === dir.id;
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      className={`bb-btn bb-characters__ragdoll-dir${
                        dir.id === 'drop' ? ' bb-characters__ragdoll-dir--drop' : ''
                      }${active ? ' is-active' : ''}`}
                      style={{ gridColumn: dir.col, gridRow: dir.row }}
                      disabled={busy || Boolean(ragdollNavAim)}
                      title={ragdollNavAim ? 'Turn off Nav aim to use the pad' : dir.title}
                      aria-label={dir.label}
                      aria-pressed={active}
                      onClick={() => {
                        // Toggle off → random (no pad selection).
                        const nextAim = active ? 'random' : dir.id;
                        onChangeRagdoll?.({ impulseAim: nextAim });
                        // While limp is running, re-shove in the new direction with current Force.
                        if (ragdollPhysics && nextAim !== 'random') {
                          onApplyRagdollHit?.('nudge', {
                            impulseStrength: ragdollSettings.impulseStrength,
                            torqueStrength: ragdollSettings.torqueStrength,
                            impulseUpBias: ragdollSettings.impulseUpBias,
                            impulseAim: nextAim,
                            impulseTarget: ragdollSettings.impulseTarget,
                          });
                        }
                      }}
                    >
                      {dir.id === 'drop' ? 'Drop' : dir.arrow}
                    </button>
                  );
                })}
              </div>

              <label
                className="bb-field bb-field--row"
                {...helpProps('characters.ragdollNavAim')}
              >
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={Boolean(ragdollNavAim)}
                  onChange={(e) => onRagdollNavAimChange?.(e.target.checked)}
                />
                <span>Nav aim</span>
              </label>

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
                  value={Number.isFinite(ragdollSettings.impulseStrength)
                    ? ragdollSettings.impulseStrength
                    : 0}
                  aria-label="Force"
                  onChange={(e) => {
                    onChangeRagdoll?.({ impulseStrength: Number(e.target.value) });
                  }}
                />
                <span className="bb-characters__ragdoll-force-slider-value">
                  {Number(ragdollSettings.impulseStrength || 0).toFixed(2)}
                </span>
              </label>
              <div className="bb-characters__ragdoll-force-actions" role="group" aria-label="Force actions">
                <button
                  type="button"
                  className="bb-btn bb-characters__ragdoll-force-apply"
                  disabled={busy || !ragdollEnabled}
                  title={ragdollEnabled
                    ? 'Fire the current Force, direction, and body part'
                    : 'Enable ragdoll first'}
                  {...helpProps('characters.ragdollForceApply')}
                  onClick={() => {
                    onApplyRagdollHit?.('apply', {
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
                  disabled={busy || (!ragdollEnabled && !ragdollPhysics)}
                  title="Restore standing pose immediately (keeps Enable on)"
                  {...helpProps('characters.ragdollReset')}
                  onClick={() => onResetRagdollPreview?.()}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="bb-btn bb-characters__ragdoll-force-random"
                  disabled={busy}
                  title="Clear direction and pick a natural random body part / Force (then Apply)"
                  {...helpProps('characters.ragdollForceRandom')}
                  onClick={() => onRandomizeRagdollHit?.()}
                >
                  Random
                </button>
              </div>

              <label
                className="bb-characters__ragdoll-force-slider"
                {...helpProps('characters.ragdollSimLength')}
              >
                <span className="bb-characters__ragdoll-force-slider-label">Sim length</span>
                <input
                  type="range"
                  className="bb-characters__ragdoll-force-range"
                  disabled={busy}
                  min={0.25}
                  max={8}
                  step={0.25}
                  value={Number.isFinite(ragdollSettings.settleStillSeconds)
                    ? ragdollSettings.settleStillSeconds
                    : 1}
                  aria-label="Sim length"
                  onChange={(e) => {
                    onChangeRagdoll?.({ settleStillSeconds: Number(e.target.value) });
                  }}
                />
                <span className="bb-characters__ragdoll-force-slider-value">
                  {Number(ragdollSettings.settleStillSeconds || 1).toFixed(2)}s
                </span>
              </label>

              <label className="bb-field" {...helpProps('characters.ragdollBodyPart')}>
                <span className="bb-field-caption">Body part</span>
                <select
                  className="bb-select"
                  disabled={busy}
                  value={ragdollSettings.impulseTarget || 'hips'}
                  onChange={(e) => onChangeRagdoll?.({ impulseTarget: e.target.value })}
                >
                  {RAGDOLL_IMPULSE_TARGETS.map((t) => (
                    <option key={t} value={t}>
                      {RAGDOLL_IMPULSE_TARGET_LABELS[t] || t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollEnabled}
                onChange={(e) => onChangeRagdoll?.({ enabled: e.target.checked })}
              />
              <span>Enable ragdoll</span>
            </label>
            <label className="bb-field bb-field--row">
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
                onClick={() => onRestartRagdoll?.()}
              >
                Restart fall
              </button>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy}
                onClick={() => onResetRagdollSettings?.()}
              >
                Reset defaults
              </button>
            </div>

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
              >
                Apply
              </button>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy}
                onClick={() => { void onSaveRagdollPreset?.(); }}
              >
                Save as…
              </button>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy || String(ragdollPresetId).startsWith('builtin:')}
                onClick={() => { void onDeleteRagdollPreset?.(); }}
              >
                Delete
              </button>
            </div>

            <p className="bb-characters__inspector-subtitle">Forces</p>
            <RagdollScrub
              label="Sim speed"
              value={Number(ragdollSimSpeed) || 1}
              min={0.05}
              max={2}
              step={0.05}
              disabled={busy || !ragdollPhysics}
              onChange={(v) => onRagdollSimSpeedChange?.(v)}
            />
            <RagdollScrub
              label="Gravity scale"
              value={ragdollSettings.gravityScale}
              min={0.05}
              max={3}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ gravityScale: v })}
            />
            <RagdollScrub
              label="Death torque"
              value={ragdollSettings.torqueStrength}
              min={0}
              max={0.12}
              step={0.002}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ torqueStrength: v })}
            />
            <RagdollScrub
              label="Impulse up bias"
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
              value={ragdollSettings.radiusScale}
              min={0.25}
              max={2.5}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ radiusScale: v })}
            />
            <RagdollScrub
              label="Density scale"
              value={ragdollSettings.densityScale}
              min={0.15}
              max={4}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ densityScale: v })}
            />
            <RagdollScrub
              label="Linear damping"
              value={ragdollSettings.linearDamping}
              min={0}
              max={5}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ linearDamping: v })}
            />
            <RagdollScrub
              label="Angular damping"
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
              value={ragdollSettings.floorFriction}
              min={0}
              max={2}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ floorFriction: v })}
            />
            <RagdollScrub
              label="Body friction"
              value={ragdollSettings.bodyFriction}
              min={0}
              max={2}
              step={0.05}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ bodyFriction: v })}
            />
            <RagdollScrub
              label="Restitution (bounce)"
              value={ragdollSettings.restitution}
              min={0}
              max={0.8}
              step={0.02}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ restitution: v })}
            />
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.includeArms !== false}
                onChange={(e) => onChangeRagdoll?.({ includeArms: e.target.checked })}
              />
              <span>Include arms</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.includeHead !== false}
                onChange={(e) => onChangeRagdoll?.({ includeHead: e.target.checked })}
              />
              <span>Include head</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy || ragdollSettings.includeArms === false}
                checked={ragdollSettings.includeHands !== false}
                onChange={(e) => onChangeRagdoll?.({ includeHands: e.target.checked })}
              />
              <span>Include hands</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.includeFeet !== false}
                onChange={(e) => onChangeRagdoll?.({ includeFeet: e.target.checked })}
              />
              <span>Include feet</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.selfCollision !== false}
                onChange={(e) => onChangeRagdoll?.({ selfCollision: e.target.checked })}
              />
              <span>Body collision</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.jointLimits !== false}
                onChange={(e) => onChangeRagdoll?.({ jointLimits: e.target.checked })}
              />
              <span>Joint limits (shoulders / elbows / knees)</span>
            </label>
          </div>
        </Collapsible>
      </CollapsibleGroup>
    </aside>
  );
}
