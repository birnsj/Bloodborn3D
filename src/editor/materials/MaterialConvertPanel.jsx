import { useEffect, useState } from 'react';
import { diffMaterialFields, overridesFromDiff } from '../../materials/materialInstance.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

// These are not overridable, so converting would drop them. Shown so the loss is a choice.
const DROPPED_KEYS = ['pbrGenerator', 'reflective', 'planarMix'];

function fieldLabel(key) {
  return key
    .replace(/MapId$/, ' map')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/^./, (c) => c.toUpperCase());
}

function formatValue(value) {
  if (value === undefined || value === null || value === '') return 'none';
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(3);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/**
 * Guided "Convert to Instance of...": pick a standalone parent, see exactly which fields would become
 * overrides (and anything that would be dropped), then confirm. Nothing changes until Convert.
 *
 * @param {{
 *   material: object,
 *   candidates: object[],
 *   initialParentId?: string,
 *   getMaterialDefinition: (id: string) => Promise<object|null>,
 *   onConvert: (parentDef: object, overrides: object) => Promise<void>,
 *   onClose: () => void,
 *   busy?: boolean,
 * }} props
 */
export function MaterialConvertPanel({
  material,
  candidates,
  initialParentId = '',
  getMaterialDefinition,
  onConvert,
  onClose,
  busy = false,
}) {
  const [parentId, setParentId] = useState(initialParentId || '');
  useEffect(() => {
    setParentId(initialParentId || '');
  }, [initialParentId]);
  // Keyed by id so a slow load for an earlier choice is never shown for the current one.
  const [loaded, setLoaded] = useState({ id: '', def: null });
  const parentDef = loaded.id === parentId ? loaded.def : null;

  useEffect(() => {
    let cancelled = false;
    if (!parentId) return undefined;
    getMaterialDefinition(parentId).then((def) => {
      if (!cancelled) setLoaded({ id: parentId, def });
    });
    return () => { cancelled = true; };
  }, [parentId, getMaterialDefinition]);

  const diff = parentDef ? diffMaterialFields(material, parentDef) : [];
  const overrides = parentDef ? overridesFromDiff(material, parentDef) : null;
  const dropped = parentDef
    ? DROPPED_KEYS.filter((key) => JSON.stringify(material[key]) !== JSON.stringify(parentDef[key]))
    : [];

  return (
    <div className="bb-material-convert">
      <div className="bb-field-caption">
        Convert
        {' '}
        <strong>{material.name}</strong>
        {' '}
        to an instance
      </div>
      <p className="bb-muted">
        The material keeps its name and id, so everything that uses it keeps working. Fields that differ from the
        parent become overrides; every other field will follow the parent from now on.
      </p>
      <label className="bb-field">
        <span className="bb-field__label">Parent material</span>
        <AssetSelect
          value={parentId}
          disabled={busy}
          assets={candidates}
          leading={[{ value: '', label: 'Choose a parent…' }]}
          onChange={setParentId}
        />
      </label>
      {parentDef && overrides && (
        <>
          {diff.length === 0 ? (
            <p className="bb-muted">Identical to the parent: it will have no overrides.</p>
          ) : (
            <ul className="bb-material-instance__list">
              {diff.map(({ key, from, to }) => (
                <li key={key} className="bb-material-instance__row">
                  <span className="bb-material-instance__name">{fieldLabel(key)}</span>
                  <span className="bb-material-instance__values">
                    {formatValue(from)}
                    {' '}
                    <span className="bb-muted">
                      (parent:
                      {' '}
                      {formatValue(to)}
                      )
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {dropped.length > 0 && (
            <p className="bb-material-instance__problem">
              These settings cannot be overridden and will be lost:
              {' '}
              {dropped.map(fieldLabel).join(', ')}
              .
            </p>
          )}
        </>
      )}
      <div className="bb-field-row" style={{ gap: 6 }}>
        <button type="button" className="bb-btn" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !parentDef || !overrides}
          onClick={() => { void onConvert(parentDef, overrides); }}
        >
          {busy ? 'Converting…' : 'Convert'}
        </button>
      </div>
    </div>
  );
}
