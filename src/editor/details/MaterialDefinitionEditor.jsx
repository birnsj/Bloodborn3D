import { useEffect, useState } from 'react';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MaterialDefinitionForm } from '../materials/MaterialDefinitionForm.jsx';
import { MaterialInstancePanel } from '../materials/MaterialInstancePanel.jsx';
import {
  applyInstanceEdit,
  isMaterialInstance,
  listOverrides,
  parentProblem,
  rebaseInstanceDraft,
  resetAllOverrides,
  resetOverride,
  resolveMaterialInstance,
} from '../../materials/materialInstance.js';
import {
  cloneMaterialDraft,
  isMaterialDraftDirty,
  materialDraftToSavePayload,
} from '../materials/materialDraft.js';
import {
  dropMaterialDraft,
  getMaterialDraft,
  keepMaterialDraft,
  useKeptMaterialDraft,
} from './materialDraftStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';

export function MaterialDefinitionEditor({
  materialId,
  disabled,
  getMaterialDefinition,
  saveMaterialDefinition,
  /** Called with the new material id after Save As (an actor's Details assigns it). */
  onSavedAs = null,
}) {
  const openMaterialEditor = useOpenMaterialEditor();
  const { createNewMaterial, notify } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  /** The material on disk, with the id it was read for. */
  const [loaded, setLoaded] = useState(null);
  const [saving, setSaving] = useState(false);
  // Raw parent when the shared material is an instance; its form edits become overrides.
  const [parent, setParent] = useState(null);
  const kept = useKeptMaterialDraft(materialId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const raw = await getMaterialDefinition(materialId);
      const parentDef = isMaterialInstance(raw) ? await getMaterialDefinition(raw.parentId) : null;
      return { raw, parentDef };
    })().then(({ raw, parentDef }) => {
      if (cancelled || !raw) return;
      setParent(parentDef);
      setLoaded({
        id: materialId,
        definition: cloneMaterialDraft(resolveMaterialInstance(raw, parentDef).definition),
      });
    });
    return () => { cancelled = true; };
  }, [materialId, getMaterialDefinition]);

  const baseline = loaded?.id === materialId ? loaded.definition : null;
  const draft = baseline ? (kept?.draft ?? baseline) : null;

  if (!draft) {
    return <p className="bb-muted">Loading material…</p>;
  }

  const dirty = isMaterialDraftDirty(baseline, draft);
  const savedElsewhere = Boolean(kept) && isMaterialDraftDirty(kept.saved, baseline);

  const setDraft = (next) => {
    if (!next || !isMaterialDraftDirty(baseline, next)) {
      dropMaterialDraft(materialId);
      return;
    }
    keepMaterialDraft(materialId, {
      draft: next,
      saved: kept?.saved ?? baseline,
      load: getMaterialDefinition,
      persist: saveMaterialDefinition,
    });
  };

  const onCancel = () => dropMaterialDraft(materialId);

  const onSave = async () => {
    if (!dirty || disabled) return;
    const payload = materialDraftToSavePayload(draft);
    if (!payload) return;
    setSaving(true);
    try {
      const saved = resolveMaterialInstance(await saveMaterialDefinition(materialId, payload), parent).definition;
      setLoaded({ id: materialId, definition: cloneMaterialDraft(saved) });
      dropMaterialDraft(materialId);
    } finally {
      setSaving(false);
    }
  };

  // The draft, unsaved edits included, becomes a new material; the original keeps its last save.
  const onSaveAs = async () => {
    if (disabled) return;
    const name = await promptSaveAsName(prompt, { kindLabel: 'Material', currentName: draft.name });
    if (!name) return;
    setSaving(true);
    try {
      const result = await createNewMaterial(saveAsPayload(materialDraftToSavePayload(draft), name));
      if (result?.asset?.id) {
        // The edits now live in the new material; the original keeps its last save.
        dropMaterialDraft(materialId);
        onSavedAs?.(result.asset.id);
      }
    } catch (err) {
      notify?.(err.message || 'Save As failed');
    } finally {
      setSaving(false);
    }
  };

  const onFormChange = (next) => {
    // Read the store, so two changes before a re-render build on each other.
    const prev = getMaterialDraft(materialId)?.draft ?? baseline;
    setDraft(isMaterialInstance(prev) ? applyInstanceEdit(prev, next, parent) : next);
  };
  const instance = isMaterialInstance(draft)
    ? {
      parent,
      parentId: draft.parentId,
      problem: parentProblem(draft, parent),
      overrides: listOverrides(draft, parent),
      resetOverride: (key) => setDraft(rebaseInstanceDraft(resetOverride(draft, key), parent)),
      resetAll: () => setDraft(rebaseInstanceDraft(resetAllOverrides(draft), parent)),
    }
    : null;

  return (
    <div className="bb-material-def">
      <div className="bb-field-caption">
        {instance ? 'Material instance' : 'Shared material asset'}
        {dirty ? ' • unsaved' : ''}
      </div>
      {savedElsewhere ? (
        <p className="bb-muted">
          Saved elsewhere since you started editing. Save replaces that; Cancel takes it.
        </p>
      ) : null}
      <div className="bb-field-row" style={{ gap: 6, marginBottom: 6 }}>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !dirty || saving}
          onClick={onCancel}
          {...helpProps('details.material.cancel', !dirty ? 'No unsaved material changes.' : null)}
        >
          Cancel
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={disabled || !dirty || saving}
          onClick={() => { void onSave(); }}
          {...helpProps('details.material.save', !dirty ? 'No unsaved material changes.' : null)}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || saving}
          onClick={() => { void onSaveAs(); }}
          {...helpProps('details.material.saveAs')}
        >
          {SAVE_AS_LABEL}
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled}
          onClick={() => openMaterialEditor(materialId)}
          title="Open this material in the Material Editor"
          {...helpProps('details.material.openWorkspace')}
        >
          Materials…
        </button>
      </div>
      {instance ? (
        <MaterialInstancePanel
          instance={instance}
          onOpenParent={(id) => openMaterialEditor(id)}
          disabled={disabled || saving}
        />
      ) : null}
      <MaterialDefinitionForm
        isInstance={Boolean(instance)}
        draft={draft}
        onChange={onFormChange}
        disabled={disabled || saving}
      />
    </div>
  );
}
