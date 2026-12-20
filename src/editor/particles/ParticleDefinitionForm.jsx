import { useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { isSpriteSheetTexture } from '../../assets/spriteSheet.js';
import {
  createParticleEmitterDefinition,
  normalizeParticleSystemDefinition,
} from '../../particles/ParticleSystemDefinition.js';
import {
  EMITTER_DIRECTION_PRESETS,
  EMITTER_SHAPES,
  SIMULATION_SPACES,
  directionPresetIdFromVector,
  directionVectorFromPresetId,
  normalizeParticleEmitterDefinition,
} from '../../particles/particleEmitterDefinition.js';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { createId } from '../../core/ids.js';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import {
  buildParticleAiMessages,
  parseAndValidateParticleAi,
} from '../../particles/particleAiPrompt.js';

const BLEND_OPTIONS = [
  { id: 'additive', label: 'Additive' },
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
];

function CurveEditor({ label, helpId, keys, kind = 'number', disabled, onChange }) {
  const rows = Array.isArray(keys) ? keys : [];
  return (
    <div className="bb-field" {...helpProps(helpId)}>
      <span>{label}</span>
      <div className="bb-particle-curve">
        {rows.map((k, i) => (
          <div key={`${i}-${k.t}`} className="bb-particle-curve__row">
            <ScrubNumberInput
              value={k.t}
              min={0}
              max={1}
              step={0.01}
              disabled={disabled}
              onChange={(t) => {
                const next = rows.map((row, j) => (j === i ? { ...row, t } : row));
                onChange(next);
              }}
            />
            {kind === 'color' ? (
              <input
                type="color"
                className="bb-input"
                value={k.value || '#ffffff'}
                disabled={disabled}
                onChange={(e) => {
                  const next = rows.map((row, j) => (j === i ? { ...row, value: e.target.value } : row));
                  onChange(next);
                }}
              />
            ) : (
              <ScrubNumberInput
                value={k.value}
                min={0}
                max={kind === 'opacity' ? 1 : 10}
                step={0.01}
                disabled={disabled}
                onChange={(value) => {
                  const next = rows.map((row, j) => (j === i ? { ...row, value } : row));
                  onChange(next);
                }}
              />
            )}
          </div>
        ))}
        <div className="bb-particle-curve__actions">
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || rows.length >= 8}
            onClick={() => onChange([...rows, { t: 1, value: kind === 'color' ? '#ffffff' : 1 }])}
          >
            Add key
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || rows.length <= 2}
            onClick={() => onChange(rows.slice(0, -1))}
          >
            Remove key
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Particle system property form (V2 multi-emitter). Edits a draft via onChange — does not persist.
 */
export function ParticleDefinitionForm({
  draft,
  onChange,
  disabled = false,
  onGestureBegin,
  onGestureCommit,
  onGestureCancel,
}) {
  const { registry } = useAssetBrowser();
  const [emitterId, setEmitterId] = useState(null);

  const textures = useMemo(() => {
    const all = listByKind(registry, ASSET_KINDS.texture)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean);
    const kenney = all.filter((t) => String(t.id || '').startsWith('tex_particle_'));
    const rest = all.filter((t) => !String(t.id || '').startsWith('tex_particle_'));
    const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));
    return [...kenney.sort(byName), ...rest.sort(byName)];
  }, [registry]);

  if (!draft) return null;

  const emitters = draft.emitters || [];
  const activeId = emitterId && emitters.some((e) => e.id === emitterId)
    ? emitterId
    : emitters[0]?.id;
  const em = emitters.find((e) => e.id === activeId) || emitters[0];

  const patchEffect = (partial) => {
    onChange(normalizeParticleSystemDefinition({ ...draft, ...partial }));
  };

  const patchEmitter = (partial) => {
    if (!em) return;
    const nextEmitters = emitters.map((e) => (
      e.id === em.id ? normalizeParticleEmitterDefinition({ ...e, ...partial }) : e
    ));
    patchEffect({ emitters: nextEmitters });
  };

  const scrubEm = (key, value) => patchEmitter({ [key]: value });

  const addEmitter = () => {
    const next = createParticleEmitterDefinition({ name: `Emitter ${emitters.length + 1}` });
    patchEffect({ emitters: [...emitters, next] });
    setEmitterId(next.id);
  };

  const duplicateEmitter = () => {
    if (!em) return;
    const next = normalizeParticleEmitterDefinition({
      ...em,
      id: createId('em'),
      name: `${em.name} Copy`,
    });
    patchEffect({ emitters: [...emitters, next] });
    setEmitterId(next.id);
  };

  const removeEmitter = () => {
    if (emitters.length <= 1 || !em) return;
    const next = emitters.filter((e) => e.id !== em.id);
    patchEffect({ emitters: next });
    setEmitterId(next[0]?.id || null);
  };

  // Sprite sheets are left out of AI authoring: the model is not told their grids yet.
  const textureIds = textures.filter((t) => t.id && !isSpriteSheetTexture(t)).map((t) => t.id);

  return (
    <CollapsibleGroup>
      <AiAuthoringPanel
        domainId="particles"
        storageKey="particle.aiAuthoring"
        disabled={disabled}
        contextSnapshot={draft}
        buildMessages={({ prompt, refine, contextSnapshot }) => buildParticleAiMessages({
          prompt,
          refine,
          textureIds,
          currentEffect: contextSnapshot,
        })}
        parseAndValidate={(raw, ctx) => parseAndValidateParticleAi(raw, draft, ctx?.refine === true)}
        onApply={(normalized) => {
          onGestureBegin?.();
          const next = normalizeParticleSystemDefinition({
            ...normalized,
            id: draft.id,
          });
          onChange(next);
          onGestureCommit?.(next);
        }}
      />
      <Collapsible title="Identity" storageKey="particle.identity" defaultOpen>
        <label className="bb-field" {...helpProps('particle.name')}>
          <span>Name</span>
          <input
            type="text"
            className="bb-input"
            value={draft.name || ''}
            disabled={disabled}
            onChange={(e) => patchEffect({ name: e.target.value })}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.category')}>
          <span>Category</span>
          <input
            type="text"
            className="bb-input"
            value={draft.category || ''}
            disabled={disabled}
            onChange={(e) => patchEffect({ category: e.target.value })}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.description')}>
          <span>Description</span>
          <textarea
            className="bb-input bb-particle-editor__description"
            rows={6}
            value={draft.description || ''}
            disabled={disabled}
            onChange={(e) => patchEffect({ description: e.target.value })}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.seed')}>
          <span>Seed</span>
          <ScrubNumberInput
            value={draft.seed || 0}
            min={0}
            max={2147483647}
            step={1}
            disabled={disabled}
            onChange={(v) => patchEffect({ seed: Math.round(v) })}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
      </Collapsible>

      <Collapsible title="Emitters" storageKey="particle.emitters" defaultOpen>
        <div className="bb-particle-emitter-list">
          <select
            className="bb-select"
            value={activeId || ''}
            disabled={disabled}
            onChange={(e) => setEmitterId(e.target.value)}
            {...helpProps('particle.emitterList')}
          >
            {emitters.map((e) => (
              <option key={e.id} value={e.id}>
                {e.enabled === false ? '(off) ' : ''}{e.name || e.id}
              </option>
            ))}
          </select>
          <div className="bb-particle-emitter-list__actions">
            <button type="button" className="bb-btn bb-btn--ghost" disabled={disabled} onClick={addEmitter}>Add</button>
            <button type="button" className="bb-btn bb-btn--ghost" disabled={disabled || !em} onClick={duplicateEmitter}>Duplicate</button>
            <button type="button" className="bb-btn bb-btn--ghost" disabled={disabled || emitters.length <= 1} onClick={removeEmitter}>Remove</button>
          </div>
        </div>
        {em && (
          <>
            <label className="bb-field" {...helpProps('particle.emitterName')}>
              <span>Emitter name</span>
              <input
                type="text"
                className="bb-input"
                value={em.name || ''}
                disabled={disabled}
                onChange={(e) => patchEmitter({ name: e.target.value })}
              />
            </label>
            <label className="bb-field bb-field--check" {...helpProps('particle.emitterEnabled')}>
              <input
                type="checkbox"
                checked={em.enabled !== false}
                disabled={disabled}
                onChange={(e) => patchEmitter({ enabled: e.target.checked })}
              />
              <span>Enabled</span>
            </label>
            <label className="bb-field" {...helpProps('particle.maxParticles')}>
              <span>Max particles</span>
              <ScrubNumberInput
                value={em.maxParticles}
                min={1}
                max={4096}
                step={1}
                disabled={disabled}
                onChange={(v) => scrubEm('maxParticles', Math.round(v))}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.emissionRate')}>
              <span>Emission rate</span>
              <ScrubNumberInput
                value={em.emissionRate}
                min={0}
                max={2000}
                step={1}
                disabled={disabled}
                onChange={(v) => scrubEm('emissionRate', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.duration')}>
              <span>Duration (0 = loop)</span>
              <ScrubNumberInput
                value={em.duration}
                min={0}
                max={600}
                step={0.1}
                disabled={disabled}
                onChange={(v) => scrubEm('duration', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.burstCount')}>
              <span>Burst count</span>
              <ScrubNumberInput
                value={em.burstCount}
                min={0}
                max={4096}
                step={1}
                disabled={disabled}
                onChange={(v) => scrubEm('burstCount', Math.round(v))}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.burstInterval')}>
              <span>Burst interval (s)</span>
              <ScrubNumberInput
                value={em.burstInterval}
                min={0}
                max={60}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('burstInterval', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.shape')}>
              <span>Shape</span>
              <select
                className="bb-select"
                value={em.shape}
                disabled={disabled}
                onChange={(e) => patchEmitter({ shape: e.target.value })}
              >
                {EMITTER_SHAPES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('particle.direction')}>
              <span>Direction</span>
              <select
                className="bb-select"
                value={directionPresetIdFromVector(em.direction)}
                disabled={disabled}
                onChange={(e) => patchEmitter({
                  direction: directionVectorFromPresetId(e.target.value),
                })}
              >
                {EMITTER_DIRECTION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('particle.shapeRadius')}>
              <span>Shape radius</span>
              <ScrubNumberInput
                value={em.shapeRadius}
                min={0}
                max={100}
                step={0.01}
                disabled={disabled}
                onChange={(v) => scrubEm('shapeRadius', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.spread')}>
              <span>Spread (°)</span>
              <ScrubNumberInput
                value={em.spread}
                min={0}
                max={180}
                step={1}
                disabled={disabled}
                onChange={(v) => scrubEm('spread', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.speedMin')}>
              <span>Speed min</span>
              <ScrubNumberInput
                value={em.speedMin}
                min={0}
                max={50}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('speedMin', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.speedMax')}>
              <span>Speed max</span>
              <ScrubNumberInput
                value={em.speedMax}
                min={0}
                max={50}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('speedMax', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.lifetimeMin')}>
              <span>Lifetime min</span>
              <ScrubNumberInput
                value={em.lifetimeMin}
                min={0.05}
                max={30}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('lifetimeMin', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.lifetimeMax')}>
              <span>Lifetime max</span>
              <ScrubNumberInput
                value={em.lifetimeMax}
                min={0.05}
                max={30}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('lifetimeMax', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.gravity')}>
              <span>Gravity</span>
              <ScrubNumberInput
                value={em.gravity}
                min={-50}
                max={50}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('gravity', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.drag')}>
              <span>Drag</span>
              <ScrubNumberInput
                value={em.drag}
                min={0}
                max={5}
                step={0.01}
                disabled={disabled}
                onChange={(v) => scrubEm('drag', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.turbulence')}>
              <span>Turbulence</span>
              <ScrubNumberInput
                value={em.turbulence}
                min={0}
                max={50}
                step={0.05}
                disabled={disabled}
                onChange={(v) => scrubEm('turbulence', v)}
                onGestureStart={onGestureBegin}
                onCommit={onGestureCommit}
                onCancel={onGestureCancel}
              />
            </label>
            <label className="bb-field" {...helpProps('particle.angularVelocity')}>
              <span>Angular vel min / max</span>
              <div className="bb-particle-curve__row">
                <ScrubNumberInput
                  value={em.angularVelocityMin}
                  min={-50}
                  max={50}
                  step={0.05}
                  disabled={disabled}
                  onChange={(v) => scrubEm('angularVelocityMin', v)}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
                <ScrubNumberInput
                  value={em.angularVelocityMax}
                  min={-50}
                  max={50}
                  step={0.05}
                  disabled={disabled}
                  onChange={(v) => scrubEm('angularVelocityMax', v)}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
              </div>
            </label>
            <label className="bb-field" {...helpProps('particle.simulationSpace')}>
              <span>Simulation space</span>
              <select
                className="bb-select"
                value={em.simulationSpace}
                disabled={disabled}
                onChange={(e) => patchEmitter({ simulationSpace: e.target.value })}
              >
                {SIMULATION_SPACES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('particle.blending')}>
              <span>Blending</span>
              <select
                className="bb-select"
                value={em.blending}
                disabled={disabled}
                onChange={(e) => patchEmitter({ blending: e.target.value })}
              >
                {BLEND_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('particle.texture')}>
              <span>Texture</span>
              <select
                className="bb-select"
                value={em.textureAssetId || ''}
                disabled={disabled}
                onChange={(e) => patchEmitter({ textureAssetId: e.target.value || null })}
              >
                <option value="">Soft disc (default)</option>
                {textures.map((tex) => (
                  <option key={tex.id} value={tex.id}>{tex.name}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('particle.flipbook')}>
              <span>Flipbook cols / rows / fps</span>
              <div className="bb-particle-curve__row">
                <ScrubNumberInput
                  value={em.flipbook.columns}
                  min={1}
                  max={64}
                  step={1}
                  disabled={disabled}
                  onChange={(v) => patchEmitter({ flipbook: { ...em.flipbook, columns: Math.round(v) } })}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
                <ScrubNumberInput
                  value={em.flipbook.rows}
                  min={1}
                  max={64}
                  step={1}
                  disabled={disabled}
                  onChange={(v) => patchEmitter({ flipbook: { ...em.flipbook, rows: Math.round(v) } })}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
                <ScrubNumberInput
                  value={em.flipbook.fps}
                  min={0}
                  max={120}
                  step={1}
                  disabled={disabled}
                  onChange={(v) => patchEmitter({ flipbook: { ...em.flipbook, fps: v } })}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
              </div>
            </label>
            <label className="bb-field" {...helpProps('particle.sizeRange')}>
              <span>Size min / max</span>
              <div className="bb-particle-curve__row">
                <ScrubNumberInput
                  value={em.sizeMin}
                  min={0.001}
                  max={10}
                  step={0.01}
                  disabled={disabled}
                  onChange={(v) => scrubEm('sizeMin', v)}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
                <ScrubNumberInput
                  value={em.sizeMax}
                  min={0.001}
                  max={10}
                  step={0.01}
                  disabled={disabled}
                  onChange={(v) => scrubEm('sizeMax', v)}
                  onGestureStart={onGestureBegin}
                  onCommit={onGestureCommit}
                  onCancel={onGestureCancel}
                />
              </div>
            </label>
            <CurveEditor
              label="Size over life"
              helpId="particle.sizeOverLife"
              keys={em.sizeOverLife}
              disabled={disabled}
              onChange={(sizeOverLife) => patchEmitter({ sizeOverLife })}
            />
            <CurveEditor
              label="Color over life"
              helpId="particle.colorOverLife"
              keys={em.colorOverLife}
              kind="color"
              disabled={disabled}
              onChange={(colorOverLife) => patchEmitter({ colorOverLife })}
            />
            <CurveEditor
              label="Opacity over life"
              helpId="particle.opacityOverLife"
              keys={em.opacityOverLife}
              kind="opacity"
              disabled={disabled}
              onChange={(opacityOverLife) => patchEmitter({ opacityOverLife })}
            />
            <CurveEditor
              label="Velocity over life"
              helpId="particle.velocityOverLife"
              keys={em.velocityOverLife}
              disabled={disabled}
              onChange={(velocityOverLife) => patchEmitter({ velocityOverLife })}
            />
          </>
        )}
      </Collapsible>
    </CollapsibleGroup>
  );
}
