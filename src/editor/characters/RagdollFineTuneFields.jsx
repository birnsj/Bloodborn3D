import { useMemo } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  RAGDOLL_BUILD_OPTIONS,
  RAGDOLL_HEIGHT_OPTIONS,
  RAGDOLL_WEIGHT_OPTIONS,
  applyRagdollBodyPresets,
  normalizeRagdollBodyPresets,
  ragdollBodyPresetSummary,
} from '../../characters/ragdollBodyPresets.js';
import { listEditableRagdollJoints } from '../../runtime/ragdoll/ragdollJointCatalog.js';
import {
  lookupRagdollLinkTemplate,
  poseAwareShoulderLimits,
  resolveRagdollLinkTemplate,
} from '../meshy/ragdollHumanTemplate.js';

const RAD2DEG = 180 / Math.PI;
const DEG2RAD = Math.PI / 180;

function toDeg(rad) {
  return Math.round((Number(rad) || 0) * RAD2DEG * 10) / 10;
}

function clampDeg(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(180, Math.max(-180, n));
}

/**
 * Characters → Ragdoll fine-tune: Height / Build / Weight and joint bend limits.
 * Joint picking and the cyan arc stay on the main character preview.
 */
export function RagdollFineTuneFields({
  ragdoll = null,
  heightMeters = null,
  selectedJointKey = null,
  onSelectJointKey = null,
  onChangeRagdoll = null,
  onChangeHeight = null,
  busy = false,
  limpActive = false,
  overlapCount = 0,
}) {
  const joints = useMemo(() => listEditableRagdollJoints(), []);
  const bodyPresets = normalizeRagdollBodyPresets(ragdoll?.bodyPresets);
  const overrides = ragdoll?.jointOverrides && typeof ragdoll.jointOverrides === 'object'
    ? ragdoll.jointOverrides
    : {};

  const selected = useMemo(
    () => joints.find((j) => j.key === selectedJointKey) || null,
    [joints, selectedJointKey],
  );

  const defaults = selected
    ? lookupRagdollLinkTemplate(selected.parentKey, selected.childKey)
    : null;
  const standingDefaults = defaults?.role === 'shoulder'
    ? {
      ...defaults,
      ...poseAwareShoulderLimits(defaults, 0, 2, selected.childKey),
    }
    : defaults;
  const effective = selected
    ? (Object.prototype.hasOwnProperty.call(overrides, selected.key)
      ? resolveRagdollLinkTemplate(selected.parentKey, selected.childKey, ragdoll)
      : standingDefaults)
    : null;

  const onBodyChange = (field, value) => {
    const applied = applyRagdollBodyPresets(ragdoll, { [field]: value });
    onChangeRagdoll?.(applied.ragdollPartial);
    if (field === 'height' && Number.isFinite(applied.heightMeters)) {
      onChangeHeight?.(applied.heightMeters);
    }
  };

  const setJointLimitsDeg = (minDeg, maxDeg) => {
    if (!selected) return;
    let lo = clampDeg(minDeg) * DEG2RAD;
    let hi = clampDeg(maxDeg) * DEG2RAD;
    if (lo > hi) {
      const t = lo;
      lo = hi;
      hi = t;
    }
    const next = { ...overrides, [selected.key]: { limitMin: lo, limitMax: hi } };
    onChangeRagdoll?.({ jointOverrides: next });
  };

  const resetJoint = () => {
    if (!selected) return;
    const next = { ...overrides };
    delete next[selected.key];
    onChangeRagdoll?.({ jointOverrides: next });
  };

  const minDeg = effective ? toDeg(effective.limitMin) : 0;
  const maxDeg = effective ? toDeg(effective.limitMax) : 0;
  const defMin = standingDefaults ? toDeg(standingDefaults.limitMin) : 0;
  const defMax = standingDefaults ? toDeg(standingDefaults.limitMax) : 0;
  const hasOverride = selected && Object.prototype.hasOwnProperty.call(overrides, selected.key);

  return (
    <div className="bb-characters__ragdoll-fine">
      <p className="bb-characters__inspector-subtitle">Fine tune</p>
      <p className="bb-muted bb-characters__ragdoll-fine-summary">
        {ragdollBodyPresetSummary(bodyPresets)}
        {Number.isFinite(heightMeters) ? ` · ${heightMeters.toFixed(2)} m` : ''}
      </p>
      <p
        className="bb-muted bb-characters__ragdoll-overlap"
        aria-live="polite"
        {...helpProps('characters.ragdollEditorOverlap')}
      >
        {limpActive ? 'Live limp' : 'Standing'}
        {' · '}
        {overlapCount > 0
          ? `${overlapCount} overlap${overlapCount === 1 ? '' : 's'}`
          : 'No overlaps'}
      </p>

      <label className="bb-field" {...helpProps('characters.ragdollHeight')}>
        <span>Height</span>
        <select
          disabled={busy}
          value={bodyPresets.height}
          onChange={(e) => onBodyChange('height', e.target.value)}
        >
          {RAGDOLL_HEIGHT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="bb-field" {...helpProps('characters.ragdollBuild')}>
        <span>Build</span>
        <select
          disabled={busy}
          value={bodyPresets.build}
          onChange={(e) => onBodyChange('build', e.target.value)}
        >
          {RAGDOLL_BUILD_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>
      <label className="bb-field" {...helpProps('characters.ragdollWeight')}>
        <span>Weight</span>
        <select
          disabled={busy}
          value={bodyPresets.weight}
          onChange={(e) => onBodyChange('weight', e.target.value)}
        >
          {RAGDOLL_WEIGHT_OPTIONS.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </label>

      <p className="bb-muted bb-characters__ragdoll-fine-hint">
        Click a joint on the character, or pick from the list.
      </p>
      <label className="bb-field" {...helpProps('characters.ragdollJointList')}>
        <span>Joint</span>
        <select
          disabled={busy}
          value={selectedJointKey || ''}
          onChange={(e) => {
            const key = e.target.value || null;
            onSelectJointKey?.(key);
          }}
        >
          <option value="">— Select —</option>
          {joints.map((j) => (
            <option key={j.key} value={j.key}>
              {j.label}{Object.prototype.hasOwnProperty.call(overrides, j.key) ? ' •' : ''}
            </option>
          ))}
        </select>
      </label>

      {selected && effective ? (
        <>
          <label className="bb-field" {...helpProps('characters.ragdollBendMin')}>
            <span>Bend min (°)</span>
            <input
              type="number"
              step={1}
              disabled={busy}
              value={minDeg}
              onChange={(e) => setJointLimitsDeg(e.target.value, maxDeg)}
            />
          </label>
          <input
            className="bb-characters__ragdoll-bend-range"
            type="range"
            min={-180}
            max={180}
            step={1}
            disabled={busy}
            value={minDeg}
            onChange={(e) => setJointLimitsDeg(e.target.value, maxDeg)}
            aria-label="Bend min degrees"
          />
          <label className="bb-field" {...helpProps('characters.ragdollBendMax')}>
            <span>Bend max (°)</span>
            <input
              type="number"
              step={1}
              disabled={busy}
              value={maxDeg}
              onChange={(e) => setJointLimitsDeg(minDeg, e.target.value)}
            />
          </label>
          <input
            className="bb-characters__ragdoll-bend-range"
            type="range"
            min={-180}
            max={180}
            step={1}
            disabled={busy}
            value={maxDeg}
            onChange={(e) => setJointLimitsDeg(minDeg, e.target.value)}
            aria-label="Bend max degrees"
          />
          <p className="bb-muted bb-characters__ragdoll-fine-hint">
            Default {defMin}° … {defMax}°
            {hasOverride ? ' (custom)' : ''}
          </p>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={busy || !hasOverride}
            onClick={resetJoint}
            {...helpProps('characters.ragdollResetJoint')}
          >
            Reset joint
          </button>
        </>
      ) : null}

      <p className="bb-muted bb-characters__ragdoll-fine-hint">
        Use Test ragdoll → Apply to feel the change.
      </p>
    </div>
  );
}
