import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { InspectorSearchBody } from '../../ui/InspectorSearchBody.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import {
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from '../meshy/meshyPreviewChrome.jsx';
import { PreviewIkControls } from '../meshy/PreviewIkControls.jsx';
import { previewRigLabel } from '../meshy/detectSkeletonRig.js';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import {
  buildAnimationAiMessages,
  parseAndValidateAnimationAi,
} from '../../animation/animationAiPrompt.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { SAVE_AS_LABEL } from '../saveAs.js';
import {
  IconCopy,
  IconDelete,
  IconPlus,
  IconRename,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';
/**
 * Right-hand Animation inspector: target, preview chrome, stats, TTM, clip —
 * Details-style collapsible sections.
 */
export function AnimationInspectorPanel({
  characters = [],
  targetCharacter = null,
  targetCharacterId = null,
  onTargetCharacterChange,
  targetKind = 'character',
  onTargetKindChange = null,
  weapons = [],
  targetWeaponId = null,
  onTargetWeaponChange = null,
  onSaveClip = null,
  onUndoClip = null,
  onRedoClip = null,
  canUndoClip = false,
  canRedoClip = false,
  clipDirty = false,
  onNewClip = null,
  canNewClip = false,
  selectedClip = null,
  busy = false,
  motionPrompt = '',
  motionMode = 'swift',
  motionDuration = 3,
  motionStatus = null,
  motionBusy = false,
  onMotionPrompt,
  onMotionMode,
  onMotionDuration,
  onGenerateMotion,
  onMeshyAutoRigTarget = null,
  hasMeshForAutoRig = false,
  onClearMotionPreview,
  onShowLastMotionResult,
  hasMotionPreview = false,
  hasLastMotionJob = false,
  onAddMotionToLibrary,
  disableRootMotion = true,
  onDisableRootMotion,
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
  onRenameClip,
  onDuplicateClip = null,
  onSaveAsClip = null,
  onApplyAiAuthoring = null,
  onDeleteClip,
  previewUi = null,
  onPreviewUiChange,
  previewStats = null,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const canGenerate = Boolean(targetCharacter?.meshyRigTaskId);
  const patchPreview = (partial) => onPreviewUiChange?.(partial);
  const rigLabel = previewRigLabel(previewStats);

  const openInspectorMenu = (event) => {
    if (event.target.closest('button, a, input, textarea, select, label')) return;
    const items = [];
    if (canGenerate && motionPrompt.trim()) {
      items.push({
        id: 'generate',
        label: motionBusy ? 'Generating…' : 'Generate…',
        disabled: busy || motionBusy,
        onSelect: () => { void onGenerateMotion?.(); },
      });
    }
    if (!hasMotionPreview) {
      items.push({
        id: 'show-last',
        label: 'Show last result',
        disabled: busy || motionBusy,
        onSelect: () => { void onShowLastMotionResult?.(); },
      });
    }
    if (hasMotionPreview) {
      items.push(
        {
          id: 'add',
          label: 'Add to library…',
          disabled: busy || motionBusy,
          onSelect: () => { void onAddMotionToLibrary?.(); },
        },
        {
          id: 'clear',
          label: 'Clear preview',
          disabled: busy || motionBusy,
          onSelect: () => { onClearMotionPreview?.(); },
        },
      );
    }
    items.push(
      { id: 'sep-root', separator: true },
      {
        id: 'root-motion',
        label: disableRootMotion ? 'Enable root motion' : 'Disable root motion',
        onSelect: () => { onDisableRootMotion?.(!disableRootMotion); },
      },
    );
    if (selectedClip) {
      items.push(
        { id: 'sep-clip', separator: true },
        {
          id: 'rename',
          label: 'Rename clip…',
          disabled: busy,
          onSelect: () => { void onRenameClip?.(); },
        },
        {
          id: 'delete',
          label: 'Delete clip',
          disabled: busy,
          onSelect: () => { void onDeleteClip?.(); },
        },
      );
    }
    if (!items.length) return;
    openFromEvent(event, items);
  };

  return (
    <aside
      className="bb-animation__inspector"
      onContextMenu={openInspectorMenu}
      {...tutorialProps('animation.inspector')}
    >
      <EditorIdentityBar editorId="animationEditor" />
      <InspectorSearchBody
        helpId="animation.inspectorSearch"
        placeholder="Search inspector"
        ariaLabel="Search inspector"
      >
      <CollapsibleGroup showControls={false} storagePrefixes={['animation.']}>
        <div className="bb-animation__inspector-toolbar">
          <EditorActionBar
            label="Motion Shop actions"
            groups={[
              {
                label: 'Clip draft',
                actions: [
                  {
                    label: 'Save',
                    large: true,
                    disabled: busy || !selectedClip || !clipDirty,
                    onClick: () => { void onSaveClip?.(); },
                    icon: <IconSave width={20} height={20} />,
                    help: helpProps('animation.saveClip'),
                  },
                  {
                    label: SAVE_AS_LABEL,
                    large: true,
                    disabled: busy || !selectedClip,
                    onClick: () => { void onSaveAsClip?.(); },
                    icon: <IconSaveAs width={20} height={20} />,
                    help: helpProps('animation.saveAs'),
                  },
                  {
                    label: 'Undo',
                    disabled: busy || !canUndoClip,
                    onClick: () => { onUndoClip?.(); },
                    icon: <IconUndo />,
                    help: helpProps('animation.undoClip'),
                  },
                  {
                    label: 'Redo',
                    disabled: busy || !canRedoClip,
                    onClick: () => { onRedoClip?.(); },
                    icon: <IconRedo />,
                    help: helpProps('animation.redoClip'),
                  },
                ],
              },
              {
                label: 'Create clip',
                actions: [
                  {
                    label: 'New',
                    disabled: busy || !canNewClip,
                    onClick: () => { void onNewClip?.(); },
                    icon: <IconPlus />,
                    help: helpProps('animation.newWeaponClip'),
                  },
                  {
                    label: 'Duplicate',
                    disabled: busy || !selectedClip,
                    onClick: () => { void onDuplicateClip?.(); },
                    icon: <IconCopy />,
                    help: helpProps('animation.duplicate'),
                  },
                  {
                    label: 'Rename',
                    disabled: busy || !selectedClip,
                    onClick: () => { void onRenameClip?.(); },
                    icon: <IconRename />,
                    help: helpProps('animation.rename'),
                  },
                  {
                    label: 'Delete',
                    disabled: busy || !selectedClip,
                    onClick: () => { void onDeleteClip?.(); },
                    icon: <IconDelete />,
                  },
                ],
              },
            ]}
          />
          <CollapsibleGroupToolbar collapseHelpProps={helpProps('animation.collapseSections')} />
        </div>
        <AiAuthoringPanel
          domainId="animation"
          storageKey="animation.aiAuthoring"
          disabled={busy || !selectedClip}
          contextSnapshot={selectedClip}
          buildMessages={({ prompt, refine, contextSnapshot }) => buildAnimationAiMessages({
            prompt,
            refine,
            clip: contextSnapshot,
          })}
          parseAndValidate={parseAndValidateAnimationAi}
          onApply={(meta) => { void onApplyAiAuthoring?.(meta); }}
        />
        <Collapsible title="Target" storageKey="animation.target" defaultOpen>
          <label className="bb-field" {...helpProps('animation.targetKind')}>
            <span className="bb-field-caption">Target</span>
            <select
              className="bb-select"
              disabled={busy || motionBusy}
              value={targetKind === 'weapon' ? 'weapon' : 'character'}
              aria-label="Target"
              onChange={(e) => onTargetKindChange?.(e.target.value === 'weapon' ? 'weapon' : 'character')}
            >
              <option value="character">Character</option>
              <option value="weapon">Weapon</option>
            </select>
          </label>
          {targetKind === 'weapon' ? (
            <>
              <label className="bb-field" {...helpProps('animation.targetWeapon')}>
                <span className="bb-field-caption">Weapon</span>
                <AssetSelect
                  disabled={busy || motionBusy || weapons.length === 0}
                  value={targetWeaponId || ''}
                  assets={weapons.map((w) => ({ ...w, kind: 'prefab' }))}
                  leading={weapons.length === 0 ? [{ value: '', label: '— No weapons —' }] : []}
                  onChange={(id) => onTargetWeaponChange?.(id || null)}
                />
              </label>
              {weapons.length === 0 && (
                <p className="bb-muted is-bad">
                  No Weapon prefabs yet. Create one in Prefabs.
                </p>
              )}
            </>
          ) : (
            <>
              <label className="bb-field" {...helpProps('animation.targetCharacter')}>
                <span className="bb-field-caption">Character</span>
                <AssetSelect
                  disabled={busy || motionBusy || characters.length === 0}
                  value={targetCharacterId || ''}
                  assets={characters.map((c) => ({ ...c, kind: 'character' }))}
                  leading={characters.length === 0 ? [{ value: '', label: '— No characters —' }] : []}
                  onChange={(id) => onTargetCharacterChange?.(id || null)}
                />
              </label>
              {characters.length === 0 && (
                <p className="bb-muted is-bad">
                  No characters yet. Create one in Characters (or Meshy Auto-rig → Create Character).
                </p>
              )}
              {rigLabel && (
                <p className="bb-muted" {...helpProps('animation.targetRig')}>
                  Rig:
                  {' '}
                  {rigLabel}
                </p>
              )}
            </>
          )}
        </Collapsible>

        <Collapsible title="Preview" storageKey="animation.preview" defaultOpen>
          {previewUi && (
            <MeshyPreviewToolbar
              className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
              showViewMode={false}
              light={previewUi.light}
              onLightChange={(v) => patchPreview({ light: v })}
            />
          )}
          <label className="bb-field bb-field--row" {...helpProps('animation.disableRootMotion')}>
            <input
              type="checkbox"
              disabled={busy}
              checked={disableRootMotion}
              onChange={(e) => onDisableRootMotion?.(e.target.checked)}
            />
            <span>Disable root motion</span>
          </label>
          {hasMotionPreview && (
            <p className="bb-muted">Previewing staged Text-to-Motion</p>
          )}
          {selectedClip && !hasMotionPreview && (
            <p className="bb-muted">Playing: {selectedClip.name}</p>
          )}
        </Collapsible>

        <Collapsible title="Preview IK" storageKey="animation.previewIk" defaultOpen>
          <PreviewIkControls
            helpNs="animation"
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

        <Collapsible title="Mesh info" storageKey="animation.stats" defaultOpen={false}>
          <MeshyPreviewStats
            stats={previewStats}
            className="bb-meshy-preview__stats bb-meshy-preview__stats--panel"
          />
          {!previewStats && (
            <p className="bb-muted">Select a target character with a mesh to see stats.</p>
          )}
        </Collapsible>

        <Collapsible title="Text to Motion" storageKey="animation.ttm" defaultOpen>
          <div {...tutorialProps('animation.textToMotion')}>
            {!targetCharacter ? (
              <p className="bb-muted">Select a target character above to generate.</p>
            ) : !canGenerate ? (
              <>
                <p className="bb-muted is-bad">
                  This character has no Meshy rig task id. Run Meshy Auto-rig on its mesh
                  (paid) so Text-to-Motion can retarget.
                </p>
                <div className="bb-animation__clip-actions">
                  <button
                    type="button"
                    className="bb-btn bb-btn--primary"
                    disabled={busy || motionBusy || !hasMeshForAutoRig}
                    onClick={() => { void onMeshyAutoRigTarget?.(); }}
                    {...helpProps('animation.meshyAutoRig')}
                  >
                    {motionBusy ? 'Working…' : 'Meshy Auto-rig…'}
                  </button>
                </div>
                {!hasMeshForAutoRig && (
                  <p className="bb-muted">Target mesh must be a .glb in the Content Browser.</p>
                )}
                {motionStatus && <p className="bb-muted">{motionStatus}</p>}
              </>
            ) : (
              <>
                <label className="bb-field">
                  <span className="bb-field-caption">Prompt</span>
                  <textarea
                    className="bb-input bb-ai-prompt bb-animation__motion-prompt"
                    rows={3}
                    maxLength={400}
                    disabled={busy || motionBusy}
                    value={motionPrompt}
                    placeholder='e.g. a character running forward'
                    onChange={(e) => onMotionPrompt?.(e.target.value)}
                  />
                </label>
                <label className="bb-field">
                  <span className="bb-field-caption">Mode</span>
                  <select
                    className="bb-select"
                    disabled={busy || motionBusy}
                    value={motionMode}
                    onChange={(e) => onMotionMode?.(e.target.value)}
                  >
                    <option value="swift">Swift (~3 + 3 credits)</option>
                    <option value="prime">Prime (~10 + 3 credits)</option>
                  </select>
                </label>
                <DraftSliderField
                  label="Duration (s)"
                  fieldKey="animation.motionDuration"
                  labelClassName="bb-field-caption"
                  min={2}
                  max={10}
                  step={0.5}
                  disabled={busy || motionBusy}
                  value={motionDuration}
                  onChange={(v) => onMotionDuration?.(v)}
                />
                <div className="bb-animation__clip-actions">
                  <button
                    type="button"
                    className="bb-btn bb-btn--primary"
                    disabled={busy || motionBusy || !motionPrompt.trim()}
                    onClick={() => { void onGenerateMotion?.(); }}
                  >
                    {motionBusy ? 'Working…' : 'Generate…'}
                  </button>
                  {!hasMotionPreview && (
                    <button
                      type="button"
                      className="bb-btn bb-btn--ghost"
                      disabled={busy || motionBusy}
                      onClick={() => { void onShowLastMotionResult?.(); }}
                      title={hasLastMotionJob ? 'Open the staged Text-to-Motion GLB' : 'Look up the latest finished job'}
                    >
                      Show last result
                    </button>
                  )}
                  {hasMotionPreview && (
                    <>
                      <button
                        type="button"
                        className="bb-btn bb-btn--primary"
                        disabled={busy || motionBusy}
                        onClick={() => { void onAddMotionToLibrary?.(); }}
                        {...helpProps('animation.addToLibrary')}
                      >
                        Add to library
                      </button>
                      <button
                        type="button"
                        className="bb-btn bb-btn--ghost"
                        disabled={busy || motionBusy}
                        onClick={() => onClearMotionPreview?.()}
                      >
                        Clear preview
                      </button>
                    </>
                  )}
                </div>
                {motionStatus && <p className="bb-muted">{motionStatus}</p>}
              </>
            )}
          </div>
        </Collapsible>

        {selectedClip && (
          <Collapsible title="Selected clip" storageKey="animation.clip" defaultOpen>
            <div {...tutorialProps('animation.clipDetails')}>
              <p className="bb-muted">
                {selectedClip.tracks?.length || 0} tracks ·{' '}
                {selectedClip.duration?.toFixed?.(2) ?? selectedClip.duration}s
                {selectedClip.source?.kind ? ` · ${selectedClip.source.kind}` : ''}
              </p>
              {selectedClip.source?.prompt && (
                <p className="bb-muted">“{selectedClip.source.prompt}”</p>
              )}
              <div className="bb-animation__clip-actions">
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  onClick={() => { void onRenameClip?.(); }}
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  onClick={() => { void onDeleteClip?.(); }}
                >
                  Delete
                </button>
              </div>
            </div>
          </Collapsible>
        )}
      </CollapsibleGroup>
      </InspectorSearchBody>
    </aside>
  );
}
