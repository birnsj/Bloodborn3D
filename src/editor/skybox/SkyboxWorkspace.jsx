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
import { SkyboxToolBar } from './SkyboxToolBar.jsx';
import {
  dataTransferHasSkyPreviewDrop,
  skyPreviewDropFromDataTransfer,
} from './skyboxPreviewDrop.js';
import {
  getSkyboxEditorAssetId,
  setSkyboxEditorAssetId,
  subscribeSkyboxEditorAsset,
} from './skyboxEditorSession.js';
import { pickDefaultSkyboxAssetId } from './useOpenSkyboxEditor.js';

const KEY_AXES = ['X', 'Y', 'Z'];

/**
 * Skybox Editor body: preview left, details right (dock float or host).
 * Sky scene mesh editing uses the Level dock via beginSkySceneSession (no nested editor).
 */
export function SkyboxWorkspace({ api = null } = {}) {
  const {
    registry,
    selectAsset,
    createNewSkybox,
    duplicateSkybox,
    saveSkyboxDefinition,
    setStatus,
  } = useAssetBrowser();
  const {
    world,
    mode,
    placeEnvironment,
    isSkyScene,
    beginSkySceneSession,
    endSkySceneSession,
    saveLevel,
    isDirty: levelDirty,
  } = useEditor();
  const { confirm } = useEditorDialogs();
  const { setWorkspaceLeaveGuard } = useLayout();
  const [sessionId, setSessionId] = useState(getSkyboxEditorAssetId);
  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewDropHover, setPreviewDropHover] = useState(false);

  useEffect(() => subscribeSkyboxEditorAsset(setSessionId), []);

  const selectedAssetId = sessionId || pickDefaultSkyboxAssetId(registry);

  const dirty = isSkyboxDraftDirty(baseline, draft);
  const registryRef = useRef(registry);
  const dirtyRef = useRef(dirty);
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

  // Leaving Level while a sky scene is loaded in the shell: end the session first.
  useEffect(() => {
    if (!isSkyScene) return undefined;
    setWorkspaceLeaveGuard?.(async () => {
      const result = await endSkySceneSession();
      return result !== false;
    });
    return () => setWorkspaceLeaveGuard?.(null);
  }, [isSkyScene, endSkySceneSession, setWorkspaceLeaveGuard]);

  // Closing the float ends an active sky session (Stay keeps the sky world in Level panels).
  useEffect(() => {
    if (!api?.onDidClose) return undefined;
    const sub = api.onDidClose(() => {
      if (!isSkyScene) return;
      void endSkySceneSession();
    });
    return () => sub?.dispose?.();
  }, [api, isSkyScene, endSkySceneSession]);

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

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  useEffect(() => {
    if (!selectedEntry && library[0]) {
      setSkyboxEditorAssetId(library[0].id);
      selectAsset?.(library[0].id);
    }
  }, [selectedEntry, library, selectAsset]);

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

  const endSkyIfNeeded = useCallback(async () => {
    if (!isSkyScene) return true;
    const result = await endSkySceneSession();
    return result !== false;
  }, [isSkyScene, endSkySceneSession]);

  const discardOk = useCallback(async (title, message, confirmLabel) => {
    if (!(await endSkyIfNeeded())) return false;
    if (!dirtyRef.current) return true;
    return confirm(message, { title, confirmLabel });
  }, [confirm, endSkyIfNeeded]);

  const onSelect = useCallback(async (id) => {
    if (id === selectedAssetId) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and switch skybox?', 'Switch'))) return;
    setSkyboxEditorAssetId(id || null);
    selectAsset?.(id || null);
  }, [discardOk, selectAsset, selectedAssetId]);

  const onCreate = useCallback(async () => {
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and create a new skybox?', 'Create'))) return;
    const result = await createNewSkybox({ name: 'New Skybox' });
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id);
  }, [createNewSkybox, discardOk]);

  const onDuplicate = useCallback(async () => {
    if (!draft?.id) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and duplicate the saved skybox?', 'Duplicate'))) return;
    const result = await duplicateSkybox(draft.id);
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id);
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
    if (!draft?.id || !world || isSkyScene) return;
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
        return;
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
  }, [confirm, draft, isSkyScene, library, onSave, placeEnvironment, setStatus, world]);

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

  const onCreateSkyScene = useCallback(async () => {
    if (!draft?.id) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    const name = normalizeSkySceneLevel(`${draft.id}-scene`);
    if (!name) {
      setStatus('This Skybox id cannot name a sky scene file (letters, digits, - and _ only).');
      return;
    }
    // Sync draftRef before begin so onSceneSaved can link on first save.
    const next = normalizeSkyboxDefinition({ ...draft, skySceneLevel: name });
    draftRef.current = next;
    setDraft(next);
    await beginSkySceneSession({
      sceneName: name,
      createIfMissing: true,
      onSceneSaved,
    });
  }, [beginSkySceneSession, draft, mode, onSceneSaved, setStatus]);

  const onEditSkyScene = useCallback(async () => {
    if (!draft?.skySceneLevel) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    await beginSkySceneSession({
      sceneName: draft.skySceneLevel,
      createIfMissing: false,
      onSceneSaved,
    });
  }, [beginSkySceneSession, draft, mode, onSceneSaved, setStatus]);

  const onDoneSkyScene = useCallback(async () => {
    await endSkySceneSession();
  }, [endSkySceneSession]);

  const onSaveSkyScene = useCallback(async () => {
    await saveLevel();
  }, [saveLevel]);

  const levelSkyboxName = (() => {
    const id = activeSkyboxAssetId(world);
    if (id) return library.find((a) => a.id === id)?.name || id;
    return findSkyboxActor(world) ? '(no asset yet)' : 'none';
  })();

  const lighting = draft?.lighting;

  const onPreviewDragOver = (e) => {
    if (!draft) return;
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
    if (!draft) return;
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
    <div className="bb-skybox-editor-root">
      <SkyboxToolBar />
      <div className="bb-skybox-editor">
        <div className="bb-skybox-editor__viewport" aria-label="Skybox preview">
          <div
            className={`bb-skybox-editor__stage${previewDropHover ? ' is-drop-target' : ''}`}
            onDragOver={onPreviewDragOver}
            onDragLeave={onPreviewDragLeave}
            onDrop={onPreviewDrop}
          >
            {draft ? (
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
                  {/* Sky scene: edited in Level panels via Create / Edit (Part E). */}
                  <label className="bb-field">
                    <span className="bb-field__label">Sky scene level</span>
                    <input
                      className="bb-input"
                      placeholder="None (file in public/assets/skyboxes/)"
                      value={draft.skySceneLevel || ''}
                      onChange={(e) => patchDraft({ skySceneLevel: filterSkySceneLevelInput(e.target.value) })}
                      disabled={isSkyScene}
                    />
                  </label>
                  <div className="bb-skybox-editor__row-actions">
                    {isSkyScene ? (
                      <>
                        <button
                          type="button"
                          className="bb-btn bb-btn--primary"
                          disabled={!levelDirty}
                          onClick={() => void onSaveSkyScene()}
                        >
                          Save sky scene
                        </button>
                        <button type="button" className="bb-btn" onClick={() => void onDoneSkyScene()}>
                          Done editing
                        </button>
                      </>
                    ) : draft.skySceneLevel ? (
                      <button
                        type="button"
                        className="bb-btn"
                        disabled={mode === 'play'}
                        onClick={() => void onEditSkyScene()}
                      >
                        Edit sky scene
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bb-btn"
                        disabled={!draft || mode === 'play'}
                        onClick={() => void onCreateSkyScene()}
                      >
                        Create sky scene
                      </button>
                    )}
                  </div>
                  {isSkyScene ? (
                    <p className="bb-muted" style={{ marginTop: 6 }}>
                      Editing in the Level Viewport, Outliner, and Details. Save with Ctrl+S or Save sky scene.
                    </p>
                  ) : null}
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
                      disabled={!world || mode === 'play' || saving || isSkyScene}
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
