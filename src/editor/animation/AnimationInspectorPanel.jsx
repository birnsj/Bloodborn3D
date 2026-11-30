import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from '../meshy/meshyPreviewChrome.jsx';

/**
 * Right-hand Animation inspector: target, preview chrome, stats, TTM, clip —
 * Details-style collapsible sections.
 */
export function AnimationInspectorPanel({
  characters = [],
  targetCharacter = null,
  targetCharacterId = null,
  onTargetCharacterChange,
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
  onClearMotionPreview,
  onShowLastMotionResult,
  hasMotionPreview = false,
  hasLastMotionJob = false,
  onAddMotionToLibrary,
  disableRootMotion = true,
  onDisableRootMotion,
  onRenameClip,
  onDeleteClip,
  previewUi = null,
  onPreviewUiChange,
  previewStats = null,
  hasSkeleton = false,
  onFocusPreview,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const canGenerate = Boolean(targetCharacter?.meshyRigTaskId);
  const patchPreview = (partial) => onPreviewUiChange?.(partial);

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
      {...helpProps('animation.inspector')}
    >
      <CollapsibleGroup showControls={false} storagePrefixes={['animation.']}>
        <div className="bb-animation__inspector-toolbar">
          <CollapsibleGroupToolbar collapseHelpProps={helpProps('animation.collapseSections')} />
        </div>
        <Collapsible title="Target character" storageKey="animation.target" defaultOpen>
          <label className="bb-field" {...helpProps('animation.targetCharacter')}>
            <span className="bb-field-caption">Character</span>
            <select
              className="bb-select"
              disabled={busy || motionBusy}
              value={targetCharacterId || ''}
              onChange={(e) => onTargetCharacterChange?.(e.target.value || null)}
            >
              <option value="">— Select character —</option>
              {characters.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          {characters.length === 0 && (
            <p className="bb-muted is-bad">
              No characters yet. Create one in Characters (or Meshy Auto-rig → Create Character).
            </p>
          )}
        </Collapsible>

        <Collapsible title="Preview" storageKey="animation.preview" defaultOpen>
          {previewUi && (
            <MeshyPreviewToolbar
              className="bb-meshy-preview__toolbar bb-meshy-preview__toolbar--stacked"
              viewMode={previewUi.viewMode}
              onViewModeChange={(v) => patchPreview({ viewMode: v })}
              light={previewUi.light}
              onLightChange={(v) => patchPreview({ light: v })}
              enableRigOverlay
              showRig={previewUi.showRig}
              onShowRigChange={(v) => patchPreview({ showRig: v })}
              hasSkeleton={hasSkeleton}
              onFocus={onFocusPreview}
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
            <p className="bb-muted bb-animation__inspector-note">
              Previewing staged Text-to-Motion. Add to library to keep the clip, or Clear preview.
            </p>
          )}
          {selectedClip && !hasMotionPreview && (
            <p className="bb-muted bb-animation__inspector-note">
              Playing library clip: {selectedClip.name}
            </p>
          )}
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
          <div {...helpProps('animation.textToMotion')}>
            <p className="bb-animation__inspector-note bb-muted">
              Generate a clip from text, retarget onto the selected character’s Meshy rig, then save to the library.
            </p>
            {!targetCharacter ? (
              <p className="bb-muted">Select a target character above to generate.</p>
            ) : !canGenerate ? (
              <p className="bb-muted is-bad">
                This character has no Meshy rig task. Auto-rig in AI Assets, then Create Character.
              </p>
            ) : (
              <>
                <label className="bb-field">
                  <span className="bb-field-caption">Prompt</span>
                  <textarea
                    className="bb-input bb-animation__motion-prompt"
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
                <label className="bb-field">
                  <span className="bb-field-caption">Duration (s)</span>
                  <input
                    className="bb-input"
                    type="number"
                    min={2}
                    max={10}
                    step={0.5}
                    disabled={busy || motionBusy}
                    value={motionDuration}
                    onChange={(e) => onMotionDuration?.(Number(e.target.value))}
                  />
                </label>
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
            <div {...helpProps('animation.clipDetails')}>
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
    </aside>
  );
}
