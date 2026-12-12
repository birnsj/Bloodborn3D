import { useEffect, useRef, useState } from 'react';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  cloneMaterialDraft,
  materialDraftToSavePayload,
} from '../materials/materialDraft.js';

/**
 * Compact Reflective + Env Map Intensity for level Details.
 * Edits the shared material asset (not a per-face flag).
 */
export function MaterialReflectiveControls({
  materialId,
  disabled = false,
  getMaterialDefinition,
  saveMaterialDefinition,
  emptyHint = 'Assign a material to edit Reflective.',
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
      const cloned = cloneMaterialDraft(saved);
      draftRef.current = cloned;
      setDraft(cloned);
      setLoadedForId(materialId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bb-surface-reflective">
      <p className="bb-muted">
        Shared material{draft.name ? `: ${draft.name}` : ''}
        {saving ? ' • saving…' : ''}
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
      <label className="bb-field" {...helpProps('materials.reflective')}>
        <span className="bb-field__label">Env Map Intensity</span>
        <ScrubNumberInput
          className="bb-input"
          step={0.05}
          min={0}
          disabled={busy || draft.reflective !== true}
          value={draft.envMapIntensity ?? 1}
          onChange={(v) => {
            applyLocal({ ...draftRef.current, envMapIntensity: v });
          }}
          onCommit={() => {
            if (draftRef.current) void persist(draftRef.current);
          }}
        />
      </label>
    </div>
  );
}
