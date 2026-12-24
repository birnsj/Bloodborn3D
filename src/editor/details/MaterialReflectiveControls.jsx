import { useEffect, useRef, useState } from 'react';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { DraftSliderField } from './draftSliderField.jsx';
import {
  cloneMaterialDraft,
  materialDraftToSavePayload,
} from '../materials/materialDraft.js';
import {
  applyInstanceEdit,
  isMaterialInstance,
  resolveMaterialInstance,
} from '../../materials/materialInstance.js';

/**
 * Reflection category for Material Editor / Selected Surface.
 * Selected Surface may wrap saveMaterialDefinition to fork a shared asset first.
 */
export function MaterialReflectiveControls({
  materialId,
  disabled = false,
  getMaterialDefinition,
  saveMaterialDefinition,
  emptyHint = 'Assign a material to edit Reflection.',
  onMaterialIdChange = null,
}) {
  const [draft, setDraft] = useState(null);
  const [loadedForId, setLoadedForId] = useState(null);
  const [saving, setSaving] = useState(false);
  const draftRef = useRef(null);
  // Raw parent when the face material is an instance: edits become overrides on the instance.
  const parentRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    if (!materialId || !getMaterialDefinition) return undefined;
    (async () => {
      const raw = await getMaterialDefinition(materialId);
      const parentDef = isMaterialInstance(raw) ? await getMaterialDefinition(raw.parentId) : null;
      return raw ? { raw, parentDef } : null;
    })().then((loaded) => {
      if (cancelled || !loaded) return;
      parentRef.current = loaded.parentDef;
      const d = resolveMaterialInstance(loaded.raw, loaded.parentDef).definition;
      const cloned = cloneMaterialDraft(d);
      draftRef.current = cloned;
      setDraft(cloned);
      setLoadedForId(materialId);
    });
    return () => { cancelled = true; };
  }, [materialId, getMaterialDefinition]);

  if (!materialId) {
    return <p className="bb-muted">{emptyHint}</p>;
  }

  const ready = loadedForId === materialId && draft;
  if (!ready) {
    return <p className="bb-muted">Loading material…</p>;
  }

  const busy = disabled || saving || !saveMaterialDefinition;
  const applyLocal = (next) => {
    const prev = draftRef.current;
    const edited = prev && isMaterialInstance(prev) ? applyInstanceEdit(prev, next, parentRef.current) : next;
    draftRef.current = edited;
    setDraft(edited);
  };

  const persist = async (next) => {
    if (!saveMaterialDefinition) return;
    const payload = materialDraftToSavePayload(next);
    if (!payload) return;
    setSaving(true);
    try {
      const saved = await saveMaterialDefinition(materialId, payload);
      const savedId = saved?.id || materialId;
      if (savedId !== materialId && onMaterialIdChange) {
        onMaterialIdChange(savedId);
      }
      const effective = parentRef.current && isMaterialInstance(saved)
        ? resolveMaterialInstance(saved, parentRef.current).definition
        : saved;
      const cloned = cloneMaterialDraft(effective);
      draftRef.current = cloned;
      setDraft(cloned);
      setLoadedForId(savedId);
    } finally {
      setSaving(false);
    }
  };

  const scrubField = (label, field, helpId, opts = {}) => {
    const value = draft[field] ?? opts.fallback ?? 0;
    const write = (v) => applyLocal({ ...draftRef.current, [field]: v });
    const commit = () => {
      if (draftRef.current) void persist(draftRef.current);
    };
    if (opts.max != null) {
      return (
        <DraftSliderField
          label={label}
          helpId={helpId}
          fieldKey={`material.reflection.${field}`}
          value={value}
          min={opts.min ?? 0}
          max={opts.max}
          step={opts.step ?? 0.05}
          disabled={busy || opts.disabled}
          onChange={write}
          onCommit={commit}
          onCancel={() => applyLocal(draft)}
        />
      );
    }
    return (
      <label className="bb-field" {...helpProps(helpId)}>
        <span className="bb-field__label">{label}</span>
        <ScrubNumberInput
          className="bb-input"
          step={opts.step ?? 0.05}
          min={opts.min ?? 0}
          max={opts.max}
          disabled={busy || opts.disabled}
          value={value}
          onChange={write}
          onCommit={commit}
        />
      </label>
    );
  };

  return (
    <div className="bb-surface-reflective">
      <p className="bb-muted">
        Face material{draft.name ? `: ${draft.name}` : ''}
        {saving ? ' • saving…' : ''}
      </p>
      <p className="bb-muted">
        Edits this material asset. Env Map Intensity sets how much environment / probe light it
        reflects. For a mirror-like floor, use Reflect this surface (Planar Reflector actor).
      </p>
      {scrubField('Env Map Intensity', 'envMapIntensity', 'materials.envMapIntensity', {
        fallback: 1,
      })}
      {scrubField('Roughness', 'roughness', 'materials.reflection.roughness', {
        max: 1,
        fallback: 0.75,
      })}
      {scrubField('Metalness', 'metalness', 'materials.reflection.metalness', {
        max: 1,
        fallback: 0.05,
      })}
    </div>
  );
}
