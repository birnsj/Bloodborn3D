import {
  DEFAULT_CHARACTER_PLAY,
  DEFAULT_CHARACTER_RAGDOLL,
  RAGDOLL_IMPULSE_AIMS,
  RAGDOLL_IMPULSE_TARGETS,
} from '../../characters/characterSchema.js';
import { PLAY_CONTROLLER_LABELS } from '../../core/worldPlay.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from '../meshy/meshyPreviewChrome.jsx';
import { PlayCameraFields } from '../play/PlayCameraFields.jsx';
import { CollisionShapeFields } from './CollisionShapeFields.jsx';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';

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
  onDeleteCharacter,
  onRenameController,
  collisionShape = null,
  onChangeCollision,
  onOpenMetrics,
  ragdoll = null,
  ragdollEnabled: ragdollEnabledProp = null,
  ragdollShowCollision = true,
  onRagdollShowCollisionChange = null,
  ragdollSimSpeed = 1,
  onRagdollSimSpeedChange = null,
  previewUi,
  showSkyRig = false,
  onPreviewUiChange,
  previewStats = null,
  onFocusPreview,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const ragdollSettings = ragdoll || character?.ragdoll || DEFAULT_CHARACTER_RAGDOLL;
  const ragdollEnabled = ragdollEnabledProp != null
    ? ragdollEnabledProp
    : ragdollSettings.enabled === true;
  const patchPreview = (partial) => onPreviewUiChange?.(partial);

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
    if (ragdollEnabled) return;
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
        disabled: ragdollEnabled,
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
            <p className="bb-muted bb-characters__inspector-note">
              Pick a skeletal character to edit its mesh and ragdoll, or leave None to author
              the Controller pawn. New Character… requires a skeletal mesh in Content Browser.
            </p>
          </Collapsible>
          <Collapsible title="Controller" storageKey="characters.controller" defaultOpen>
            <p className="bb-characters__inspector-name">{controller.name}</p>
            <p className="bb-muted bb-characters__inspector-note">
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
            <p className="bb-muted bb-characters__inspector-note">
              Default Characters setup — edit Collision and Play / Camera here. Bind a Character
              on Player Spawn to override at play time.
            </p>
          </Collapsible>

          <Collapsible title="Collision" storageKey="characters.collision" defaultOpen>
            <p className="bb-muted bb-characters__inspector-note">
              Primary body collider (editor units). Preview updates live.
            </p>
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
                showSkyRig={showSkyRig}
                onFocus={onFocusPreview}
              />
            )}
            <label className="bb-field bb-field--row" {...helpProps('characters.castShadows')}>
              <input
                type="checkbox"
                checked={Boolean(previewUi?.castShadows)}
                onChange={(e) => patchPreview({ castShadows: e.target.checked })}
              />
              <span className="bb-muted">Cast shadows</span>
            </label>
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
            <p className="bb-muted bb-characters__inspector-note">
              Meshy rig task
              {' '}
              {character.meshyRigTaskId.slice(0, 12)}
              …
            </p>
          )}
          <p className="bb-muted bb-characters__inspector-note">
            Body / rig (skeletal meshes only). Motion clips are authored in the Animation workspace.
          </p>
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
              showSkyRig={showSkyRig}
              onFocus={onFocusPreview}
            />
          )}
          <label className="bb-field bb-field--row" {...helpProps('characters.castShadows')}>
            <input
              type="checkbox"
              checked={Boolean(previewUi?.castShadows)}
              onChange={(e) => patchPreview({ castShadows: e.target.checked })}
            />
            <span className="bb-muted">Cast shadows</span>
          </label>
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
          <p className="bb-muted bb-characters__inspector-note">
            Procedural Test/Idle · Wave · Look · Run for skeleton validation. Clip authoring is in Animation.
            {ragdollEnabled ? ' Disabled while ragdoll is active.' : ''}
          </p>
          {testClips.length > 0 ? (
            <ul className="bb-characters__clip-list">
              {testClips.map((clip) => {
                const isPlaying = playingClip === clip.name;
                return (
                  <li key={clip.name}>
                    <button
                      type="button"
                      className={`bb-characters__clip${isPlaying ? ' is-playing' : ''}`}
                      disabled={busy || ragdollEnabled}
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
            <p className="bb-muted bb-characters__inspector-note">
              Same fields as World Settings → Play / Camera. Bind this character on a Player Spawn
              to use them in Play. Pawn hierarchy is on the left.
            </p>
            <PlayCameraFields
              play={character.play || DEFAULT_CHARACTER_PLAY}
              disabled={busy}
              onChange={(partial) => onChangePlay?.(partial)}
            />
          </div>
        </Collapsible>

        <Collapsible title="Collision" storageKey="characters.collision" defaultOpen>
          <p className="bb-muted bb-characters__inspector-note">
            Primary body collider (editor units). Full shape series is under Hierarchy → Collision.
          </p>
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
            <input
              className="bb-input"
              type="number"
              min={0.1}
              max={4}
              step={0.01}
              disabled={busy}
              value={character.heightMeters ?? ''}
              placeholder="e.g. 1.7"
              onChange={(e) => {
                const v = e.target.value === '' ? null : Number(e.target.value);
                onChangeHeight?.(Number.isFinite(v) && v > 0 ? v : null);
              }}
            />
          </label>
          </div>
        </Collapsible>

        <Collapsible title="Ragdoll" storageKey="characters.ragdoll" defaultOpen>
          <div {...tutorialProps('characters.ragdoll')}>
            <p className="bb-muted bb-characters__inspector-note">
              Preview limp on the grid. Enable stops Test clips (death). Tune below — changes rebuild the fall live.
            </p>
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
                disabled={busy || !ragdollEnabled}
                checked={ragdollShowCollision !== false}
                onChange={(e) => onRagdollShowCollisionChange?.(e.target.checked)}
              />
              <span>Show collision</span>
            </label>
            <div className="bb-characters__clip-actions">
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={busy || !ragdollEnabled}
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
            <label className="bb-field">
              <span className="bb-field-caption">
                Sim speed
                <span className="bb-settings__value" style={{ float: 'right' }}>
                  {Number(ragdollSimSpeed).toFixed(2)}×
                </span>
              </span>
              <input
                type="range"
                className="bb-settings__range"
                min={0.05}
                max={2}
                step={0.05}
                disabled={busy || !ragdollEnabled}
                value={Number(ragdollSimSpeed) || 1}
                onChange={(e) => onRagdollSimSpeedChange?.(Number(e.target.value))}
              />
            </label>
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
              label="Death impulse"
              value={ragdollSettings.impulseStrength}
              min={0}
              max={0.75}
              step={0.01}
              disabled={busy}
              onChange={(v) => onChangeRagdoll?.({ impulseStrength: v })}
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
            <label className="bb-field">
              <span className="bb-field-caption">Impulse aim</span>
              <select
                className="bb-select"
                disabled={busy}
                value={ragdollSettings.impulseAim || 'random'}
                onChange={(e) => onChangeRagdoll?.({ impulseAim: e.target.value })}
              >
                {RAGDOLL_IMPULSE_AIMS.map((aim) => (
                  <option key={aim} value={aim}>
                    {aim === 'random' ? 'Random'
                      : aim === 'forward' ? 'Forward (−Z)'
                        : aim === 'back' ? 'Back (+Z)'
                          : aim === 'left' ? 'Left (−X)'
                            : 'Right (+X)'}
                  </option>
                ))}
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field-caption">Impulse on</span>
              <select
                className="bb-select"
                disabled={busy}
                value={ragdollSettings.impulseTarget || 'hips'}
                onChange={(e) => onChangeRagdoll?.({ impulseTarget: e.target.value })}
              >
                {RAGDOLL_IMPULSE_TARGETS.map((t) => (
                  <option key={t} value={t}>
                    {t === 'hips' ? 'Hips' : t === 'chest' ? 'Chest' : 'Head'}
                  </option>
                ))}
              </select>
            </label>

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
              <span>Body collision (limbs vs torso)</span>
            </label>
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                disabled={busy}
                checked={ragdollSettings.jointLimits !== false}
                onChange={(e) => onChangeRagdoll?.({ jointLimits: e.target.checked })}
              />
              <span>Knee / elbow limits</span>
            </label>
          </div>
        </Collapsible>
      </CollapsibleGroup>
    </aside>
  );
}
