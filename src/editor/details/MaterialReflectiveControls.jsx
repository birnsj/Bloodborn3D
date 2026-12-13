import { useEffect, useRef, useState } from 'react';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  cloneMaterialDraft,
  materialDraftToSavePayload,
} from '../materials/materialDraft.js';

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

  useEffect(() => {
    let cancelled = false;
    if (!materialId || !getMaterialDefinition) return undefined;
    getMaterialDefinition(materialId).then((d) => {
      if (cancelled || !d) return;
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
  const reflOff = draft.reflective !== true;

  const applyLocal = (next) => {
    draftRef.current = next;
    setDraft(next);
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
      const cloned = cloneMaterialDraft(saved);
      draftRef.current = cloned;
      setDraft(cloned);
      setLoadedForId(savedId);
    } finally {
      setSaving(false);
    }
  };

  const scrubField = (label, field, helpId, opts = {}) => (
    <label className="bb-field" {...helpProps(helpId)}>
      <span className="bb-field__label">{label}</span>
      <ScrubNumberInput
        className="bb-input"
        step={opts.step ?? 0.05}
        min={opts.min ?? 0}
        max={opts.max}
        disabled={busy || opts.disabled}
        value={draft[field] ?? opts.fallback ?? 0}
        onChange={(v) => {
          applyLocal({ ...draftRef.current, [field]: v });
        }}
        onCommit={() => {
          if (draftRef.current) void persist(draftRef.current);
        }}
      />
    </label>
  );

  return (
    <div className="bb-surface-reflective">
      <p className="bb-muted">
        Face material{draft.name ? `: ${draft.name}` : ''}
        {saving ? ' • saving…' : ''}
      </p>
      <p className="bb-muted">
        Edits this material asset. Planar Mix dials character reflections (no PP);
        Roughness / Metalness still affect the lit look and soft planar response.
      </p>
      <label className="bb-field bb-field--row" {...helpProps('materials.reflective')}>
        <input
          type="checkbox"
          checked={draft.reflective === true}
          disabled={busy}
          onChange={(e) => {
            const next = { ...draftRef.current, reflective: e.target.checked };
            applyLocal(next);
            void persist(next);
          }}
        />
        <span>Reflective</span>
      </label>
      {scrubField('Env Map Intensity', 'envMapIntensity', 'materials.envMapIntensity', {
        disabled: reflOff,
        fallback: 1,
      })}
      {scrubField('Planar Mix', 'planarMix', 'materials.planarMix', {
        disabled: reflOff,
        max: 1,
        fallback: 0.28,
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
