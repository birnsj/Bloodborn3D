import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ASSET_KINDS, findAsset, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import {
  isLensflareDraftDirty,
  lensflareDefinitionForDuplicate,
  normalizeLensflareDefinition,
} from '../../lensflare/LensflareDefinition.js';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';
import { bakeLensflareTexturePng } from '../../lensflare/bakeLensflareTexturePng.js';
import {
  LENSFLARE_TEXTURE_RECIPES,
  getLensflareTextureRecipe,
  recipeIdFromTextureAssetId,
} from '../../lensflare/lensflareTextureRecipes.js';
import { createLensflareFromPreset } from '../../components/LightComponent.js';
import { lensflareBakePartial } from './applyLensflareAsset.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  Collapsible,
  CollapsibleGroup,
  CollapsibleGroupToolbar,
} from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { LensflarePreviewCanvas } from './LensflarePreviewCanvas.jsx';
import { MeasuringStageChrome } from '../layout/MeasuringDisplayChip.jsx';
import { LensflareGeneratePreview } from './LensflareGeneratePreview.jsx';
import { LensflareTextureDropdown } from './LensflareTextureDropdown.jsx';
import {
  getLensflareEditorAssetId,
  setLensflareEditorAssetId,
  subscribeLensflareEditorAsset,
} from './lensflareEditorSession.js';
import { pickDefaultLensflareAssetId } from './useOpenLensflareEditor.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';

const TEX_OPTIONS_FALLBACK = [
  { id: 'tex_flare_main', name: 'Lensflare Main' },
  { id: 'tex_flare_hex', name: 'Lensflare Hex' },
  { id: 'tex_flare_ring', name: 'Lensflare Ring' },
  { id: 'tex_flare_streak', name: 'Anamorphic Streak' },
  { id: 'tex_flare_iris', name: 'Aperture Iris' },
  { id: 'tex_flare_cross', name: 'Cross Spike' },
  { id: 'tex_flare_ghost', name: 'Ghost Orbs' },
  { id: 'tex_flare_halo', name: 'Thin Halo' },
  { id: 'tex_flare_star4', name: '4-Point Star' },
  { id: 'tex_flare_star6', name: '6-Point Star' },
  { id: 'tex_flare_star8', name: '8-Point Starburst' },
  { id: 'tex_flare_twinkle', name: 'Twinkle Star' },
  { id: 'tex_flare_nova', name: 'Nova Star' },
  { id: 'tex_flare_spark', name: 'Sci-Fi Spark' },
  { id: 'tex_flare_burst', name: 'Sci-Fi Burst' },
];

/**
 * Lensflare Editor body: preview left, details right (dock float or host).
 * Same Texture Editor–style layout as before; asset id comes from lensflareEditorSession.
 */
export function LensflareWorkspace({ api = null } = {}) {
  const {
    registry,
    revision,
    selectAsset,
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    importTexture,
    notify,
    setStatus,
  } = useAssetBrowser();
  const { selectedActorIds, world, updateSelectedLight } = useEditor();
  const { setWorkspace } = useLayout();
  const { confirm, prompt } = useEditorDialogs();

  const [sessionId, setSessionId] = useState(getLensflareEditorAssetId);
  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generateRecipeId, setGenerateRecipeId] = useState('streak');
  /** Per-element Generate shape override (null = follow Shape / texture). */
  const [generateRecipeOverride, setGenerateRecipeOverride] = useState({});
  const [generateSmoothness, setGenerateSmoothness] = useState(0.35);
  const [generatingIndex, setGeneratingIndex] = useState(null);

  useEffect(() => subscribeLensflareEditorAsset(setSessionId), []);

  const selectedAssetId = sessionId || pickDefaultLensflareAssetId(registry);

  const resolveGenerateRecipeId = useCallback((index, textureAssetId) => {
    const override = generateRecipeOverride[index];
    if (override && getLensflareTextureRecipe(override)) return override;
    return recipeIdFromTextureAssetId(textureAssetId) || generateRecipeId;
  }, [generateRecipeId, generateRecipeOverride]);
  const loadTokenRef = useRef(0);
  const fileInputRef = useRef(null);
  const replaceElementIndexRef = useRef(null);

  const rootRef = useRef(null);
  const dirty = isLensflareDraftDirty(baseline, draft);
  const dirtyRef = useRef(dirty);
  const saveRef = useRef(null);
  dirtyRef.current = dirty;

  const library = useMemo(
    () => listByKind(registry, ASSET_KINDS.lensflare).map((e) => toCatalogAsset(e)),
    [registry, revision],
  );

  const textureOptions = useMemo(() => {
    const entries = listByKind(registry, ASSET_KINDS.texture);
    const byId = new Map();
    for (const entry of entries) {
      byId.set(entry.id, {
        id: entry.id,
        name: entry.name,
        lensflare: (entry.tags || []).includes('lensflare') || String(entry.id).includes('flare'),
        asset: toCatalogAsset(entry),
      });
    }
    for (const fallback of TEX_OPTIONS_FALLBACK) {
      if (!byId.has(fallback.id)) {
        const entry = findAsset(registry, fallback.id);
        byId.set(fallback.id, {
          id: fallback.id,
          name: fallback.name,
          lensflare: true,
          asset: entry ? toCatalogAsset(entry) : {
            id: fallback.id,
            name: fallback.name,
            type: 'texture',
            preview: {},
          },
        });
      }
    }
    // Keep any in-use element texture visible even if it left the registry mid-edit.
    for (const el of draft?.elements || []) {
      const id = el?.textureAssetId;
      if (id && !byId.has(id)) {
        const entry = findAsset(registry, id);
        byId.set(id, {
          id,
          name: entry?.name || id,
          lensflare: false,
          asset: entry ? toCatalogAsset(entry) : {
            id,
            name: id,
            type: 'texture',
            preview: {},
          },
        });
      }
    }
    const all = [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
    const shapes = all.filter((t) => t.lensflare);
    const other = all.filter((t) => !t.lensflare);
    return { shapes, other, all, byId };
  }, [registry, revision, draft?.elements]);

  const selectedLights = useMemo(() => {
    if (!world || !selectedActorIds?.length) return [];
    return selectedActorIds
      .map((id) => world.getActor?.(id))
      .filter((a) => a?.getComponent?.('Light'));
  }, [world, selectedActorIds]);

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  useEffect(() => {
    if (!selectedAssetId && library[0]) {
      setLensflareEditorAssetId(library[0].id);
      selectAsset?.(library[0].id);
    }
  }, [selectedAssetId, library, selectAsset]);

  useEffect(() => {
    const entry = library.find((a) => a.id === selectedAssetId);
    if (!entry || entry.type !== 'lensflare') {
      setBaseline(null);
      setDraft(null);
      setLoading(false);
      return undefined;
    }
    const token = ++loadTokenRef.current;
    setLoading(true);
    void getLensflareDefinition(entry.id).then((def) => {
      if (token !== loadTokenRef.current) return;
      const normalized = normalizeLensflareDefinition(def || { id: entry.id, name: entry.name });
      setBaseline(normalized);
      setDraft(normalized);
      setLoading(false);
    });
    return undefined;
  }, [selectedAssetId, library, getLensflareDefinition]);

  const discardOk = useCallback(async (title, message, confirmLabel) => {
    if (!dirtyRef.current) return true;
    return confirm(message, { title, confirmLabel });
  }, [confirm]);

  const onSelect = useCallback(async (id) => {
    if (id === selectedAssetId) return;
    if (!(await discardOk('Unsaved lensflare', 'Discard unsaved changes and switch lensflare?', 'Switch'))) {
      return;
    }
    setLensflareEditorAssetId(id || null);
    selectAsset?.(id || null);
  }, [discardOk, selectAsset, selectedAssetId]);

  const patchDraft = useCallback((partial) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return normalizeLensflareDefinition({ ...prev, ...partial, updatedAt: Date.now() });
    });
  }, []);

  const patchElement = useCallback((index, partial) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const elements = prev.elements.map((el, i) => (
        i === index ? { ...el, ...partial } : el
      ));
      return normalizeLensflareDefinition({ ...prev, elements, updatedAt: Date.now() });
    });
  }, []);

  const addElement = useCallback(() => {
    setDraft((prev) => {
      if (!prev) return prev;
      const elements = [
        ...prev.elements,
        {
          id: `flare_${prev.elements.length}`,
          textureAssetId: 'tex_flare_hex',
          color: '#aaccff',
          size: 80,
          distance: Math.min(0.95, 0.2 + prev.elements.length * 0.15),
          opacity: 1,
          falloff: 0.7,
          enabled: true,
        },
      ];
      return normalizeLensflareDefinition({ ...prev, elements });
    });
  }, []);

  const removeElement = useCallback((index) => {
    setDraft((prev) => {
      if (!prev || prev.elements.length <= 1) return prev;
      const elements = prev.elements.filter((_, i) => i !== index);
      return normalizeLensflareDefinition({ ...prev, elements });
    });
  }, []);

  const moveElement = useCallback((index, delta) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = index + delta;
      if (next < 0 || next >= prev.elements.length) return prev;
      const elements = [...prev.elements];
      const tmp = elements[index];
      elements[index] = elements[next];
      elements[next] = tmp;
      return normalizeLensflareDefinition({ ...prev, elements });
    });
  }, []);

  const onCreate = useCallback(async () => {
    if (!(await discardOk('Unsaved lensflare', 'Discard unsaved changes and create a new lensflare?', 'Create'))) {
      return;
    }
    const created = await createNewLensflare({
      name: 'New Lensflare',
      elements: createLensflareFromPreset('soft'),
    });
    if (created?.asset?.id) setLensflareEditorAssetId(created.asset.id);
  }, [createNewLensflare, discardOk]);

  const onDuplicate = useCallback(async () => {
    if (!draft?.id) return;
    if (!(await discardOk('Unsaved lensflare', 'Discard unsaved changes and duplicate the saved asset?', 'Duplicate'))) {
      return;
    }
    const created = await duplicateLensflare(draft.id);
    if (created?.asset?.id) setLensflareEditorAssetId(created.asset.id);
  }, [discardOk, draft, duplicateLensflare]);

  const onSave = useCallback(async () => {
    if (!draft?.id || !dirtyRef.current) return;
    setSaving(true);
    setStatus('Saving lensflare…');
    try {
      const result = await saveLensflareDefinition(draft.id, draft);
      const next = normalizeLensflareDefinition(result.definition);
      setBaseline(next);
      setDraft(next);
      setStatus(`Saved lensflare ${next.name}.`);
    } catch (err) {
      notify(err.message || 'Save failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [draft, notify, saveLensflareDefinition, setStatus]);

  // The draft, unsaved edits included, becomes a new lensflare; the open one stays as last saved.
  const onSaveAs = useCallback(async () => {
    if (!draft?.id) return;
    const name = await promptSaveAsName(prompt, { kindLabel: 'Lensflare', currentName: draft.name });
    if (!name) return;
    setSaving(true);
    try {
      const created = await createNewLensflare(saveAsPayload(lensflareDefinitionForDuplicate(draft), name));
      if (created?.asset?.id) setLensflareEditorAssetId(created.asset.id);
    } catch (err) {
      notify(err.message || 'Save As failed');
    } finally {
      setSaving(false);
    }
  }, [createNewLensflare, draft, notify, prompt]);

  useEffect(() => {
    saveRef.current = onSave;
  });

  useEffect(() => registerSaveAllModule({
    id: 'lensflare-draft',
    label: 'Lensflare',
    isDirty: () => dirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);

  useDraftSaveHotkey({
    rootRef,
    dirty,
    saving,
    save: onSave,
  });

  const onCancel = useCallback(() => {
    if (!baseline) return;
    setDraft(normalizeLensflareDefinition(baseline));
  }, [baseline]);

  const onApplyToSelection = useCallback(() => {
    if (!draft || !selectedLights.length || !updateSelectedLight) {
      notify('Select one or more lights in the Level Editor first.');
      return;
    }
    updateSelectedLight(lensflareBakePartial(draft));
    notify(`Applied “${draft.name}” to ${selectedLights.length} light(s).`);
  }, [draft, notify, selectedLights, updateSelectedLight]);

  const onImportForElement = useCallback(async (index, file) => {
    if (!file) return;
    const asset = await importTexture(file, {
      name: file.name.replace(/\.[^.]+$/, ''),
      tags: ['lensflare'],
      notify: true,
      select: false,
    });
    if (asset?.id) patchElement(index, { textureAssetId: asset.id });
  }, [importTexture, patchElement]);

  const onPickImport = useCallback((index) => {
    replaceElementIndexRef.current = index;
    fileInputRef.current?.click();
  }, []);

  const onGenerateForElement = useCallback(async (index) => {
    const textureAssetId = draft?.elements?.[index]?.textureAssetId;
    const recipeId = resolveGenerateRecipeId(index, textureAssetId);
    const recipe = getLensflareTextureRecipe(recipeId);
    if (!recipe || generatingIndex != null) return;
    setGeneratingIndex(index);
    try {
      const file = await bakeLensflareTexturePng(recipe.id, {
        name: `flare_${recipe.id}`,
        smoothness: generateSmoothness,
      });
      const asset = await importTexture(file, {
        name: recipe.name,
        tags: ['lensflare'],
        notify: true,
        select: false,
      });
      if (asset?.id) {
        patchElement(index, { textureAssetId: asset.id });
        setGenerateRecipeOverride((prev) => {
          if (!(index in prev)) return prev;
          const next = { ...prev };
          delete next[index];
          return next;
        });
        setGenerateRecipeId(recipe.id);
      }
    } catch (err) {
      notify(`Lensflare generate failed: ${err?.message || err}`);
      setStatus(`Lensflare generate failed: ${err?.message || err}`);
    } finally {
      setGeneratingIndex(null);
    }
  }, [
    draft?.elements,
    generateSmoothness,
    generatingIndex,
    importTexture,
    notify,
    patchElement,
    resolveGenerateRecipeId,
    setStatus,
  ]);

  return (
    <div
      className="bb-lensflare-editor-root"
      ref={rootRef}
      {...tutorialProps('workspace.lensflare')}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,.ktx2"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          const idx = replaceElementIndexRef.current;
          e.target.value = '';
          if (file != null && idx != null) void onImportForElement(idx, file);
        }}
      />

      <div className="bb-lensflare-editor">
        <div className="bb-lensflare-editor__viewport" aria-label="Lensflare preview">
          {draft ? (
            <>
            <MeasuringStageChrome />
            <LensflarePreviewCanvas
              elements={draft.elements}
              lightColor={draft.elements[0]?.color || '#ffffff'}
              spread={draft.spread}
            />
            </>
          ) : (
            <p className="bb-muted bb-lensflare-editor__empty">Select or create a lensflare asset.</p>
          )}
        </div>

        <aside className="bb-lensflare-editor__sidebar" aria-label="Lensflare details">
          <CollapsibleGroup showControls={false} storagePrefixes={['lensflareEditor.']}>
            <div className="bb-lensflare-editor__sidebar-toolbar">
              <CollapsibleGroupToolbar
                mode="collapse"
                className="bb-collapse-group__actions bb-lensflare-editor__collapse-actions"
                collapseHelpProps={helpProps('details.collapseAll')}
              />
            </div>

            <Collapsible title="Library" storageKey="lensflareEditor.library" defaultOpen>
              <label className="bb-field" {...helpProps('lensflare.library.select')}>
                <span className="bb-field__label">Asset</span>
                <select
                  className="bb-select"
                  value={selectedAssetId || ''}
                  onChange={(e) => void onSelect(e.target.value || null)}
                >
                  {!library.length ? <option value="">No lensflares</option> : null}
                  {library.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
              <div className="bb-lensflare-editor__row-actions">
                <button
                  type="button"
                  className="bb-btn"
                  onClick={() => void onCreate()}
                  {...helpProps('lensflare.library.new')}
                >
                  New
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft?.id}
                  onClick={() => void onDuplicate()}
                  {...helpProps('lensflare.library.duplicate')}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!dirty || saving}
                  onClick={onCancel}
                  {...helpProps('lensflare.identity.cancel')}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--primary"
                  disabled={!dirty || saving}
                  onClick={() => void onSave()}
                  {...helpProps('lensflare.identity.save')}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft?.id || saving}
                  onClick={() => void onSaveAs()}
                  {...helpProps('lensflare.identity.saveAs')}
                >
                  {SAVE_AS_LABEL}
                </button>
              </div>
              {draft ? (
                <p className="bb-muted">
                  {dirty ? 'Unsaved changes · Ctrl+S' : 'Saved'}
                </p>
              ) : null}
            </Collapsible>

            <Collapsible title="Identity" storageKey="lensflareEditor.identity" defaultOpen>
              {loading || !draft ? (
                <p className="bb-muted">Loading…</p>
              ) : (
                <>
                  <label className="bb-field" {...helpProps('lensflare.identity.name')}>
                    <span className="bb-field__label">Name</span>
                    <input
                      className="bb-input"
                      value={draft.name}
                      onChange={(e) => patchDraft({ name: e.target.value })}
                    />
                  </label>
                  <label className="bb-field" {...helpProps('lensflare.identity.spread')}>
                    <span className="bb-field__label">Spread</span>
                    <ScrubNumberInput
                      value={draft.spread ?? 1}
                      min={0}
                      max={3}
                      step={0.05}
                      onChange={(v) => patchDraft({ spread: Number(v) || 0 })}
                    />
                  </label>
                  <dl className="bb-asset-preview__fields">
                    <div><dt>ID</dt><dd>{draft.id}</dd></div>
                    <div><dt>Elements</dt><dd>{draft.elements.length}</dd></div>
                    <div><dt>Status</dt><dd>{dirty ? 'Unsaved' : 'Saved'}</dd></div>
                  </dl>
                </>
              )}
            </Collapsible>

            <Collapsible title="Elements" storageKey="lensflareEditor.elements" defaultOpen>
              <div className="bb-lensflare-editor__elements-list">
              {!draft ? null : draft.elements.map((el, index) => {
                const texName = textureOptions.byId.get(el.textureAssetId)?.name
                  || el.textureAssetId
                  || 'Texture';
                const title = el.enabled === false
                  ? `Element ${index + 1} · ${texName} · Off`
                  : `Element ${index + 1} · ${texName}`;
                return (
                  <Collapsible
                    key={el.id || index}
                    title={title}
                    storageKey={`lensflareEditor.el.${el.id || index}`}
                    defaultOpen={index === 0}
                  >
                    <div className={`bb-lensflare-editor__element${el.enabled === false ? ' is-disabled' : ''}`}>
                      <div className="bb-lensflare-editor__element-head">
                        <label
                          className="bb-lensflare-editor__element-enable"
                          {...helpProps('lensflare.element.enable')}
                        >
                          <input
                            type="checkbox"
                            checked={el.enabled !== false}
                            onChange={(e) => patchElement(index, { enabled: e.target.checked })}
                          />
                          <span>Enabled</span>
                        </label>
                        <div className="bb-lensflare-editor__row-actions">
                          <button type="button" className="bb-btn bb-btn--tiny" disabled={index === 0} onClick={() => moveElement(index, -1)}>↑</button>
                          <button type="button" className="bb-btn bb-btn--tiny" disabled={index >= draft.elements.length - 1} onClick={() => moveElement(index, 1)}>↓</button>
                          <button type="button" className="bb-btn bb-btn--tiny" disabled={draft.elements.length <= 1} onClick={() => removeElement(index)}>Remove</button>
                        </div>
                      </div>
                      <LensflareTextureDropdown
                        value={el.textureAssetId || ''}
                        shapes={textureOptions.shapes}
                        byId={textureOptions.byId}
                        onChange={(id) => {
                          patchElement(index, { textureAssetId: id });
                          setGenerateRecipeOverride((prev) => {
                            if (!(index in prev)) return prev;
                            const next = { ...prev };
                            delete next[index];
                            return next;
                          });
                          const rid = recipeIdFromTextureAssetId(id);
                          if (rid) setGenerateRecipeId(rid);
                        }}
                      />
                      <div className="bb-lensflare-editor__generate">
                        <div className="bb-lensflare-editor__generate-row">
                          <LensflareGeneratePreview
                            recipeId={resolveGenerateRecipeId(index, el.textureAssetId)}
                            smoothness={generateSmoothness}
                          />
                          <div className="bb-lensflare-editor__generate-controls">
                            <label
                              className="bb-field bb-lensflare-editor__generate-recipe"
                              {...helpProps('lensflare.element.generateShape')}
                            >
                              <span className="bb-field__label">Generate shape</span>
                              <select
                                className="bb-select"
                                value={resolveGenerateRecipeId(index, el.textureAssetId)}
                                onChange={(e) => {
                                  const id = e.target.value;
                                  setGenerateRecipeId(id);
                                  setGenerateRecipeOverride((prev) => ({ ...prev, [index]: id }));
                                }}
                                disabled={generatingIndex != null}
                              >
                                {LENSFLARE_TEXTURE_RECIPES.map((r) => (
                                  <option key={r.id} value={r.id}>{r.name}</option>
                                ))}
                              </select>
                            </label>
                            <label
                              className="bb-field bb-lensflare-editor__generate-smooth"
                              {...helpProps('lensflare.element.smooth')}
                            >
                              <span className="bb-field__label">Smooth</span>
                              <ScrubNumberInput
                                value={generateSmoothness}
                                min={0}
                                max={1}
                                step={0.05}
                                disabled={generatingIndex != null}
                                onChange={(v) => setGenerateSmoothness(Number(v) || 0)}
                              />
                            </label>
                          </div>
                        </div>
                        <div className="bb-lensflare-editor__row-actions">
                          <button
                            type="button"
                            className="bb-btn"
                            disabled={generatingIndex != null}
                            onClick={() => void onGenerateForElement(index)}
                            {...helpProps('lensflare.element.generate')}
                          >
                            {generatingIndex === index ? 'Generating…' : 'Generate…'}
                          </button>
                          <button
                            type="button"
                            className="bb-btn"
                            disabled={generatingIndex != null}
                            onClick={() => onPickImport(index)}
                            {...helpProps('lensflare.element.import')}
                          >
                            Import new…
                          </button>
                        </div>
                      </div>
                      <label className="bb-field" {...helpProps('lensflare.element.color')}>
                        <span className="bb-field__label">Color</span>
                        <input
                          className="bb-input"
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(el.color) ? el.color : '#ffffff'}
                          onChange={(e) => patchElement(index, { color: e.target.value })}
                        />
                      </label>
                      <label className="bb-field" {...helpProps('lensflare.element.size')}>
                        <span className="bb-field__label">Size (px)</span>
                        <ScrubNumberInput
                          value={el.size}
                          min={1}
                          max={1024}
                          step={1}
                          onChange={(v) => patchElement(index, { size: Number(v) || 1 })}
                        />
                      </label>
                      <label className="bb-field" {...helpProps('lensflare.element.distance')}>
                        <span className="bb-field__label">Distance</span>
                        <ScrubNumberInput
                          value={el.distance}
                          min={0}
                          max={1}
                          step={0.01}
                          onChange={(v) => patchElement(index, { distance: Number(v) || 0 })}
                        />
                      </label>
                      <label className="bb-field" {...helpProps('lensflare.element.opacity')}>
                        <span className="bb-field__label">Opacity</span>
                        <ScrubNumberInput
                          value={el.opacity ?? 1}
                          min={0}
                          max={1}
                          step={0.01}
                          onChange={(v) => patchElement(index, { opacity: Number(v) || 0 })}
                        />
                      </label>
                      <label className="bb-field" {...helpProps('lensflare.element.falloff')}>
                        <span className="bb-field__label">Falloff</span>
                        <ScrubNumberInput
                          value={el.falloff ?? 0.7}
                          min={0}
                          max={1}
                          step={0.01}
                          onChange={(v) => patchElement(index, { falloff: Number(v) || 0 })}
                        />
                      </label>
                    </div>
                  </Collapsible>
                );
              })}
              </div>
              <button
                type="button"
                className="bb-btn"
                disabled={!draft}
                onClick={addElement}
                {...helpProps('lensflare.element.add')}
              >
                Add element
              </button>
              <div className="bb-lensflare-editor__row-actions">
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft}
                  onClick={() => patchDraft({ elements: createLensflareFromPreset('soft') })}
                  {...helpProps('lensflare.element.resetSoft')}
                >
                  Reset soft
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft}
                  onClick={() => patchDraft({ elements: createLensflareFromPreset('bright') })}
                  {...helpProps('lensflare.element.resetBright')}
                >
                  Reset bright
                </button>
              </div>
            </Collapsible>

            <Collapsible title="Apply" storageKey="lensflareEditor.apply" defaultOpen>
              <p className="bb-muted">
                {selectedLights.length
                  ? `${selectedLights.length} light(s) selected in Level Editor.`
                  : 'No lights selected — switch to Level Editor and select light(s).'}
              </p>
              <div className="bb-lensflare-editor__row-actions">
                <button
                  type="button"
                  className="bb-btn bb-btn--primary"
                  disabled={!draft || !selectedLights.length}
                  onClick={onApplyToSelection}
                  {...helpProps('lensflare.apply')}
                >
                  Apply to selected lights
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  onClick={() => void setWorkspace('level')}
                  {...helpProps('lensflare.apply.levelEditor')}
                >
                  Level Editor
                </button>
              </div>
            </Collapsible>
          </CollapsibleGroup>
        </aside>
      </div>
    </div>
  );
}
