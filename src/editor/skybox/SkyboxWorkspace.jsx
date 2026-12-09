import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_KINDS,
  findAsset,
  isSkyImageAsset,
  listByKind,
} from '../../assets/AssetRegistry.js';
import {
  normalizeSkySceneLevel,
  SKYBOX_EXPOSURE_MAX,
  SKYBOX_EXPOSURE_MIN,
  SKYBOX_INTENSITY_MAX,
  SKYBOX_PARALLAX_MAX,
  SKYBOX_PARALLAX_MIN,
  filterSkySceneLevelInput,
  isSkyboxDraftDirty,
  normalizeSkyboxDefinition,
  skyboxFromRegistryEntry,
} from '../../skybox/SkyboxDefinition.js';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { activeSkyboxAssetId, findSkyboxActor } from '../../rules/skyboxActorRule.js';
import { SkyboxPreviewCanvas } from './SkyboxPreviewCanvas.jsx';
import { SkyCropSection } from './SkyCropSection.jsx';
import { ConvertSkyHdrSection } from './ConvertSkyHdrSection.jsx';
import { DownloadSkySection } from './DownloadSkySection.jsx';
import { GenerateSkySection } from './GenerateSkySection.jsx';
import { SkySceneEditor } from './SkySceneEditor.jsx';
import { SkyboxToolBar } from './SkyboxToolBar.jsx';
import {
  dataTransferHasSkyPreviewDrop,
  skyPreviewDropFromDataTransfer,
} from './skyboxPreviewDrop.js';

const KEY_AXES = ['X', 'Y', 'Z'];

/**
 * Skybox workspace: preview left, details right (same shape as Lensflare).
 * A Skybox is a Content Browser asset under Skyboxes/; the Sky Box pickers on
 * every 3D preview list these assets.
 */
export function SkyboxWorkspace() {
  const {
    registry,
    selectedAssetId,
    selectAsset,
    createNewSkybox,
    duplicateSkybox,
    saveSkyboxDefinition,
    setStatus,
  } = useAssetBrowser();
  const { setWorkspaceLeaveGuard } = useLayout();
  const { world, mode, placeEnvironment } = useEditor();
  const { confirm } = useEditorDialogs();
  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  // Left area: the skybox preview, or the sky scene editor (its own file, own history).
  const [leftView, setLeftView] = useState('preview');
  const [previewDropHover, setPreviewDropHover] = useState(false);

  const dirty = isSkyboxDraftDirty(baseline, draft);
  // Read from effects/callbacks that must not re-run when these change.
  const registryRef = useRef(registry);
  const dirtyRef = useRef(dirty);
  const sceneDirtyRef = useRef(false);
  const draftRef = useRef(draft);
  const baselineRef = useRef(baseline);
  useEffect(() => {
    registryRef.current = registry;
    dirtyRef.current = dirty;
  }, [registry, dirty]);
  useEffect(() => {
    draftRef.current = draft;
    baselineRef.current = baseline;
  }, [draft, baseline]);

  // Only the guards read this (leave workspace, switch view); nothing renders from it.
  const onSceneDirtyChange = useCallback((value) => {
    sceneDirtyRef.current = value;
  }, []);

  const onLeftViewChange = useCallback(async (next) => {
    if (next === leftView) return;
    if (leftView === 'scene' && sceneDirtyRef.current) {
      const discard = await confirm('Discard unsaved sky scene changes?', {
        title: 'Unsaved sky scene',
        confirmLabel: 'Discard',
        cancelLabel: 'Stay',
      });
      if (!discard) return;
      onSceneDirtyChange(false);
    }
    setLeftView(next);
  }, [confirm, leftView, onSceneDirtyChange]);

  const library = useMemo(
    () => listByKind(registry, ASSET_KINDS.skybox),
    [registry],
  );
  const hdrOptions = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture).filter(isSkyImageAsset),
    [registry],
  );

  const selectedEntry = library.find((a) => a.id === selectedAssetId) || null;
  const savedStamp = selectedEntry?.updatedAt ?? null;

  useEffect(() => {
    setWorkspaceLeaveGuard(async () => {
      if (sceneDirtyRef.current) {
        const discard = await confirm('Discard unsaved sky scene changes?', {
          title: 'Unsaved sky scene',
          confirmLabel: 'Discard',
          cancelLabel: 'Stay',
        });
        if (!discard) return false;
      }
      if (!dirtyRef.current) return true;
      return confirm('Discard unsaved skybox changes?', {
        title: 'Unsaved skybox',
        confirmLabel: 'Discard',
        cancelLabel: 'Stay',
      });
    });
    return () => setWorkspaceLeaveGuard(null);
  }, [confirm, setWorkspaceLeaveGuard]);

  // Land on a skybox when the current selection is not one (e.g. opened from the tab).
  useEffect(() => {
    if (!selectedEntry && library[0]) selectAsset(library[0].id);
  }, [selectedEntry, library, selectAsset]);

  // Reload the draft when the selection changes or the saved copy is rewritten. A rewrite of the
  // same Skybox (a save, or a registry change from elsewhere) only replaces the saved copy, so
  // unsaved edits in the draft are kept. A new selection always loads that Skybox.
  const loadedIdRef = useRef(null);
  useEffect(() => {
    const entry = selectedAssetId ? findAsset(registryRef.current, selectedAssetId) : null;
    const def = entry?.kind === ASSET_KINDS.skybox ? skyboxFromRegistryEntry(entry) : null;
    const sameSkybox = loadedIdRef.current === selectedAssetId;
    loadedIdRef.current = selectedAssetId;
    setBaseline(def);
    setDraft((prev) => (sameSkybox && dirtyRef.current && prev ? prev : def));
  }, [selectedAssetId, savedStamp]);

  const patchDraft = useCallback((partial) => {
    setDraft((prev) => (prev ? normalizeSkyboxDefinition({ ...prev, ...partial }) : prev));
  }, []);

  const patchLighting = useCallback((partial) => {
    setDraft((prev) => (prev
      ? normalizeSkyboxDefinition({ ...prev, lighting: { ...prev.lighting, ...partial } })
      : prev));
  }, []);

  const discardOk = useCallback(async (title, message, confirmLabel) => {
    if (!dirtyRef.current) return true;
    return confirm(message, { title, confirmLabel });
  }, [confirm]);

  const onSelect = useCallback(async (id) => {
    if (id === selectedAssetId) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and switch skybox?', 'Switch'))) return;
    selectAsset(id || null);
  }, [discardOk, selectAsset, selectedAssetId]);

  const onCreate = useCallback(async () => {
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and create a new skybox?', 'Create'))) return;
    await createNewSkybox({ name: 'New Skybox' });
  }, [createNewSkybox, discardOk]);

  const onDuplicate = useCallback(async () => {
    if (!draft?.id) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and duplicate the saved skybox?', 'Duplicate'))) return;
    await duplicateSkybox(draft.id);
  }, [discardOk, draft, duplicateSkybox]);

  const onSave = useCallback(async () => {
    if (!draft?.id) return;
    setSaving(true);
    setStatus('Saving skybox…');
    try {
      await saveSkyboxDefinition(draft.id, draft);
    } finally {
      setSaving(false);
    }
  }, [draft, saveSkyboxDefinition, setStatus]);

  const onRevert = useCallback(() => {
    if (baseline) setDraft(normalizeSkyboxDefinition(baseline));
  }, [baseline]);

  /**
   * Sets this skybox on the level's one Skybox actor. Saves the draft first, and asks before
   * replacing a different skybox already on the level. Placement goes through placeEnvironment,
   * the same undoable path as the creation toolbar and drag-and-drop.
   */
  const onExportToLevel = useCallback(async () => {
    if (!draft?.id || !world) return;
    if (dirtyRef.current) {
      const save = await confirm('Save this skybox before exporting it to the level?', {
        title: 'Unsaved skybox',
        confirmLabel: 'Save and export',
        cancelLabel: 'Cancel',
      });
      if (!save) return;
      try {
        await onSave();
      } catch {
        return; // saveSkyboxDefinition already reported the failure
      }
    }
    const currentId = activeSkyboxAssetId(world);
    if (currentId && currentId !== draft.id) {
      const currentName = library.find((a) => a.id === currentId)?.name || currentId;
      const replace = await confirm(
        `This level already has the Skybox "${currentName}". Replace it with "${draft.name}"?`,
        { title: 'Replace level Skybox', confirmLabel: 'Replace', cancelLabel: 'Cancel' },
      );
      if (!replace) return;
    }
    const placed = placeEnvironment?.('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: draft.id });
    if (placed) setStatus(`Exported "${draft.name}" to the level Skybox.`);
  }, [confirm, draft, library, onSave, placeEnvironment, setStatus, world]);

  /**
   * Names a new sky scene `<skybox id>-scene`. Not the bare id: the folder also holds the
   * Skybox's own definition file under that id. Written on Save sky scene.
   */
  const onCreateSkyScene = useCallback(() => {
    if (!draft?.id) return;
    const name = normalizeSkySceneLevel(`${draft.id}-scene`);
    if (!name) {
      setStatus('This Skybox id cannot name a sky scene file (letters, digits, - and _ only).');
      return;
    }
    patchDraft({ skySceneLevel: name });
  }, [draft, patchDraft, setStatus]);

  /**
   * The sky scene saved to `name`. If this Skybox does not point at it yet, link it by saving
   * the Skybox draft. That saves the whole draft, so the status says so.
   */
  const onSceneSaved = useCallback(async (name) => {
    const current = draftRef.current;
    if (!current?.id || current.skySceneLevel !== name) return;
    if (baselineRef.current?.skySceneLevel === name) return;
    try {
      await saveSkyboxDefinition(current.id, current);
      setStatus(`Linked sky scene "${name}" to this Skybox (the Skybox draft was saved with it).`);
    } catch {
      // saveSkyboxDefinition already reported the failure.
    }
  }, [saveSkyboxDefinition, setStatus]);

  const levelSkyboxName = (() => {
    const id = activeSkyboxAssetId(world);
    if (id) return library.find((a) => a.id === id)?.name || id;
    return findSkyboxActor(world) ? '(no asset yet)' : 'none';
  })();

  const lighting = draft?.lighting;
  const showSceneView = leftView === 'scene' && Boolean(draft?.skySceneLevel);

  const onPreviewDragOver = (e) => {
    if (!draft || leftView !== 'preview') return;
    if (!dataTransferHasSkyPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!previewDropHover) setPreviewDropHover(true);
  };

  const onPreviewDragLeave = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setPreviewDropHover(false);
  };

  const onPreviewDrop = (e) => {
    if (!draft || leftView !== 'preview') return;
    if (!dataTransferHasSkyPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    setPreviewDropHover(false);
    const result = skyPreviewDropFromDataTransfer(e.dataTransfer, registry);
    if (!result) return;
    if (result.error) {
      setStatus(result.error);
      return;
    }
    patchDraft(result.patch);
    setStatus(`Preview sky set to ${result.label}`);
  };

  return (
    <div className="bb-workspace bb-workspace--skybox">
      {/* The sky scene view shows its own copy of this bar, bound to the sky scene editor. */}
      {showSceneView ? null : <SkyboxToolBar />}
      <div className="bb-skybox-editor">
        <div className="bb-skybox-editor__viewport" aria-label="Skybox preview">
          <div className="bb-skybox-editor__switch" role="group" aria-label="Left area view">
            <button
              type="button"
              className={`bb-btn${leftView === 'preview' ? ' bb-btn--primary' : ''}`}
              aria-pressed={leftView === 'preview'}
              onClick={() => void onLeftViewChange('preview')}
            >
              Preview
            </button>
            <button
              type="button"
              className={`bb-btn${leftView === 'scene' ? ' bb-btn--primary' : ''}`}
              aria-pressed={leftView === 'scene'}
              onClick={() => void onLeftViewChange('scene')}
            >
              Sky scene
            </button>
          </div>
          <div
            className={`bb-skybox-editor__stage${previewDropHover ? ' is-drop-target' : ''}`}
            onDragOver={onPreviewDragOver}
            onDragLeave={onPreviewDragLeave}
            onDrop={onPreviewDrop}
          >
            {leftView === 'scene' ? (
              draft?.skySceneLevel ? (
                <SkySceneEditor
                  sceneName={draft.skySceneLevel}
                  onDirtyChange={onSceneDirtyChange}
                  onSceneSaved={onSceneSaved}
                />
              ) : (
                <div className="bb-skybox-editor__empty">
                  <p className="bb-muted">This Skybox has no sky scene yet.</p>
                  <button type="button" className="bb-btn" disabled={!draft} onClick={onCreateSkyScene}>
                    Create sky scene
                  </button>
                </div>
              )
            ) : draft ? (
              <SkyboxPreviewCanvas definition={draft} />
            ) : (
              <p className="bb-muted bb-skybox-editor__empty">Select or create a Skybox asset.</p>
            )}
          </div>
        </div>

        <aside className="bb-skybox-editor__sidebar" aria-label="Skybox details">
          <CollapsibleGroup showControls={false} storagePrefixes={['skyboxEditor.']}>
            <Collapsible title="Library" storageKey="skyboxEditor.library" defaultOpen>
              <label className="bb-field">
                <span className="bb-field__label">Asset</span>
                <select
                  className="bb-select"
                  value={selectedEntry?.id || ''}
                  onChange={(e) => void onSelect(e.target.value)}
                >
                  {!library.length ? <option value="">No skyboxes</option> : null}
                  {library.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
              <div className="bb-skybox-editor__row-actions">
                <button type="button" className="bb-btn" onClick={() => void onCreate()}>New</button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft?.id}
                  onClick={() => void onDuplicate()}
                >
                  Duplicate
                </button>
              </div>
            </Collapsible>

            {draft ? (
              <>
                <Collapsible title="Sky" storageKey="skyboxEditor.sky" defaultOpen>
                  <label className="bb-field">
                    <span className="bb-field__label">Name</span>
                    <input
                      className="bb-input"
                      value={draft.name}
                      onChange={(e) => patchDraft({ name: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Sky image</span>
                    <select
                      className="bb-select"
                      value={draft.imageAssetId || ''}
                      onChange={(e) => patchDraft({ imageAssetId: e.target.value || null })}
                    >
                      <option value="">None (flat color)</option>
                      {hdrOptions.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.backgroundColor}
                      onChange={(e) => patchDraft({ backgroundColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ground color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.groundColor}
                      onChange={(e) => patchDraft({ groundColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Rotation</span>
                    <ScrubNumberInput
                      value={draft.rotation}
                      min={0}
                      max={360}
                      step={1}
                      onChange={(v) => patchDraft({ rotation: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Exposure</span>
                    <ScrubNumberInput
                      value={draft.exposure}
                      min={SKYBOX_EXPOSURE_MIN}
                      max={SKYBOX_EXPOSURE_MAX}
                      step={0.05}
                      onChange={(v) => patchDraft({ exposure: Number(v) || 1 })}
                    />
                  </label>
                  {/* Sky scene: a level file drawn behind the level (see docs/ACCEPTANCE_SKYBOX_WORKSPACE.md, Part D). */}
                  <label className="bb-field">
                    <span className="bb-field__label">Sky scene level</span>
                    {/* Characters outside letters, digits, - and _ are dropped as typed, so the draft stays a valid name. */}
                    <input
                      className="bb-input"
                      placeholder="None (file in public/assets/skyboxes/)"
                      value={draft.skySceneLevel || ''}
                      onChange={(e) => patchDraft({ skySceneLevel: filterSkySceneLevelInput(e.target.value) })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Sky parallax</span>
                    <ScrubNumberInput
                      value={draft.parallaxScale}
                      min={SKYBOX_PARALLAX_MIN}
                      max={SKYBOX_PARALLAX_MAX}
                      step={0.05}
                      onChange={(v) => patchDraft({ parallaxScale: Number(v) || 0 })}
                    />
                  </label>
                  {/* Opt-in: the sky scene is lit by this Skybox's lights; the level keeps its own. */}
                  <label className="bb-field bb-field--check">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.skySceneUseLighting)}
                      onChange={(e) => patchDraft({ skySceneUseLighting: e.target.checked })}
                    />
                    <span>Use Skybox lighting for the sky scene</span>
                  </label>
                </Collapsible>

                <SkyCropSection onCropped={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <ConvertSkyHdrSection onConverted={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <DownloadSkySection onDownloaded={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <GenerateSkySection onGenerated={(asset) => patchDraft({ imageAssetId: asset.id })} />

                <Collapsible title="Lights" storageKey="skyboxEditor.lights" defaultOpen>
                  <label className="bb-field">
                    <span className="bb-field__label">Key color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={lighting.keyColor}
                      onChange={(e) => patchLighting({ keyColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Key intensity</span>
                    <ScrubNumberInput
                      value={lighting.keyIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ keyIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <div className="bb-field">
                    <span className="bb-field__label">Key from</span>
                    <div className="bb-skybox-editor__triple">
                      {KEY_AXES.map((axis, i) => (
                        <ScrubNumberInput
                          key={axis}
                          value={lighting.keyDirection[i]}
                          min={-10}
                          max={10}
                          step={0.05}
                          onChange={(v) => {
                            const keyDirection = [...lighting.keyDirection];
                            keyDirection[i] = Number(v) || 0;
                            patchLighting({ keyDirection });
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <label className="bb-field">
                    <span className="bb-field__label">Fill</span>
                    <ScrubNumberInput
                      value={lighting.fillIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ fillIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Rim</span>
                    <ScrubNumberInput
                      value={lighting.rimIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ rimIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ambient color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={lighting.ambientColor}
                      onChange={(e) => patchLighting({ ambientColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ambient</span>
                    <ScrubNumberInput
                      value={lighting.ambientIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ ambientIntensity: Number(v) || 0 })}
                    />
                  </label>
                </Collapsible>

                <Collapsible title="Save" storageKey="skyboxEditor.save" defaultOpen>
                  <dl className="bb-asset-preview__fields">
                    <div><dt>ID</dt><dd>{draft.id}</dd></div>
                    <div><dt>Status</dt><dd>{dirty ? 'Unsaved' : 'Saved'}</dd></div>
                  </dl>
                  <div className="bb-skybox-editor__row-actions">
                    <button
                      type="button"
                      className="bb-btn bb-btn--primary"
                      disabled={!dirty || saving}
                      onClick={() => void onSave()}
                    >
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                    <button type="button" className="bb-btn" disabled={!dirty} onClick={onRevert}>
                      Revert
                    </button>
                  </div>
                </Collapsible>

                <Collapsible title="Level" storageKey="skyboxEditor.level" defaultOpen>
                  <dl className="bb-asset-preview__fields">
                    <div><dt>Level Skybox</dt><dd>{levelSkyboxName}</dd></div>
                  </dl>
                  <div className="bb-skybox-editor__row-actions">
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={!world || mode === 'play' || saving}
                      onClick={() => void onExportToLevel()}
                    >
                      Export to level
                    </button>
                  </div>
                </Collapsible>
              </>
            ) : null}
          </CollapsibleGroup>
        </aside>
      </div>
    </div>
  );
}
