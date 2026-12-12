import { useMemo } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

const BLEND_OPTIONS = [
  { id: 'additive', label: 'Additive' },
  { id: 'normal', label: 'Normal' },
  { id: 'multiply', label: 'Multiply' },
];

/**
 * Particle system property form. Edits a draft via onChange — does not persist.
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
  const textures = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );

  if (!draft) return null;

  const patch = (partial) => {
    onChange(normalizeParticleSystemDefinition({ ...draft, ...partial }));
  };

  const scrub = (key, value) => {
    patch({ [key]: value });
  };

  return (
    <CollapsibleGroup>
      <Collapsible title="Identity" storageKey="particle.identity" defaultOpen>
        <label className="bb-field" {...helpProps('particle.name')}>
          <span>Name</span>
          <input
            type="text"
            className="bb-input"
            value={draft.name || ''}
            disabled={disabled}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
      </Collapsible>

      <Collapsible title="Emitter" storageKey="particle.emitter" defaultOpen>
        <label className="bb-field" {...helpProps('particle.maxParticles')}>
          <span>Max particles</span>
          <ScrubNumberInput
            value={draft.maxParticles}
            min={1}
            max={4096}
            step={1}
            disabled={disabled}
            onChange={(v) => scrub('maxParticles', Math.round(v))}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.emissionRate')}>
          <span>Emission rate</span>
          <ScrubNumberInput
            value={draft.emissionRate}
            min={0}
            max={2000}
            step={1}
            disabled={disabled}
            onChange={(v) => scrub('emissionRate', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.duration')}>
          <span>Duration (0 = loop)</span>
          <ScrubNumberInput
            value={draft.duration}
            min={0}
            max={600}
            step={0.1}
            disabled={disabled}
            onChange={(v) => scrub('duration', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.burstCount')}>
          <span>Burst count</span>
          <ScrubNumberInput
            value={draft.burstCount}
            min={0}
            max={4096}
            step={1}
            disabled={disabled}
            onChange={(v) => scrub('burstCount', Math.round(v))}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
      </Collapsible>

      <Collapsible title="Particle" storageKey="particle.particle" defaultOpen>
        <label className="bb-field" {...helpProps('particle.lifetime')}>
          <span>Lifetime</span>
          <ScrubNumberInput
            value={draft.lifetime}
            min={0.05}
            max={30}
            step={0.05}
            disabled={disabled}
            onChange={(v) => scrub('lifetime', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.lifetimeRandom')}>
          <span>Lifetime random</span>
          <ScrubNumberInput
            value={draft.lifetimeRandom}
            min={0}
            max={1}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('lifetimeRandom', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.startSize')}>
          <span>Start size</span>
          <ScrubNumberInput
            value={draft.startSize}
            min={0.001}
            max={10}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('startSize', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.endSize')}>
          <span>End size</span>
          <ScrubNumberInput
            value={draft.endSize}
            min={0}
            max={10}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('endSize', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.startColor')}>
          <span>Start color</span>
          <input
            type="color"
            className="bb-input bb-input--color"
            value={draft.startColor || '#ffffff'}
            disabled={disabled}
            onChange={(e) => patch({ startColor: e.target.value })}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.endColor')}>
          <span>End color</span>
          <input
            type="color"
            className="bb-input bb-input--color"
            value={draft.endColor || '#ffffff'}
            disabled={disabled}
            onChange={(e) => patch({ endColor: e.target.value })}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.startOpacity')}>
          <span>Start opacity</span>
          <ScrubNumberInput
            value={draft.startOpacity}
            min={0}
            max={1}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('startOpacity', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.endOpacity')}>
          <span>End opacity</span>
          <ScrubNumberInput
            value={draft.endOpacity}
            min={0}
            max={1}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('endOpacity', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.speed')}>
          <span>Speed</span>
          <ScrubNumberInput
            value={draft.speed}
            min={0}
            max={50}
            step={0.05}
            disabled={disabled}
            onChange={(v) => scrub('speed', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.speedRandom')}>
          <span>Speed random</span>
          <ScrubNumberInput
            value={draft.speedRandom}
            min={0}
            max={1}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('speedRandom', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.spread')}>
          <span>Spread (°)</span>
          <ScrubNumberInput
            value={draft.spread}
            min={0}
            max={180}
            step={1}
            disabled={disabled}
            onChange={(v) => scrub('spread', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.gravity')}>
          <span>Gravity</span>
          <ScrubNumberInput
            value={draft.gravity}
            min={-50}
            max={50}
            step={0.05}
            disabled={disabled}
            onChange={(v) => scrub('gravity', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
        <label className="bb-field" {...helpProps('particle.drag')}>
          <span>Drag</span>
          <ScrubNumberInput
            value={draft.drag}
            min={0}
            max={5}
            step={0.01}
            disabled={disabled}
            onChange={(v) => scrub('drag', v)}
            onGestureStart={onGestureBegin}
            onCommit={onGestureCommit}
            onCancel={onGestureCancel}
          />
        </label>
      </Collapsible>

      <Collapsible title="Render" storageKey="particle.render" defaultOpen>
        <label className="bb-field" {...helpProps('particle.blending')}>
          <span>Blending</span>
          <select
            className="bb-select"
            value={draft.blending || 'additive'}
            disabled={disabled}
            onChange={(e) => patch({ blending: e.target.value })}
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
            value={draft.textureAssetId || ''}
            disabled={disabled}
            onChange={(e) => patch({ textureAssetId: e.target.value || null })}
          >
            <option value="">Soft disc (default)</option>
            {textures.map((tex) => (
              <option key={tex.id} value={tex.id}>{tex.name}</option>
            ))}
          </select>
        </label>
        <label className="bb-field bb-field--check" {...helpProps('particle.sizeAttenuation')}>
          <input
            type="checkbox"
            checked={draft.sizeAttenuation !== false}
            disabled={disabled}
            onChange={(e) => patch({ sizeAttenuation: e.target.checked })}
          />
          <span>Size attenuation</span>
        </label>
        <label className="bb-field bb-field--check" {...helpProps('particle.depthWrite')}>
          <input
            type="checkbox"
            checked={draft.depthWrite === true}
            disabled={disabled}
            onChange={(e) => patch({ depthWrite: e.target.checked })}
          />
          <span>Depth write</span>
        </label>
      </Collapsible>
    </CollapsibleGroup>
  );
}
