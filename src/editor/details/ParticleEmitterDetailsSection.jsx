import { useMemo } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/**
 * Details → Particle Emitter: bind a Particles/ Content Browser asset.
 */
export function ParticleEmitterDetailsSection({
  emitter,
  disabled = false,
  updateSelectedParticleEmitter,
}) {
  const { registry } = useAssetBrowser();
  const particles = useMemo(
    () => listByKind(registry, ASSET_KINDS.particle)
      .map((entry) => toCatalogAsset(entry, null))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );

  if (!emitter) return null;

  return (
    <Collapsible title="Particle Emitter" storageKey="details.particleEmitter" defaultOpen>
      <label className="bb-field" {...helpProps('details.particleEmitter.asset')}>
        <span className="bb-field__label">Particle system</span>
        <select
          className="bb-select"
          disabled={disabled}
          value={emitter.particleAssetId || ''}
          onChange={(e) => updateSelectedParticleEmitter?.({
            particleAssetId: e.target.value || null,
          })}
        >
          <option value="">Default (built-in spray)</option>
          {particles.map((p) => (
            <option key={p.id} value={p.id}>{p.name || p.id}</option>
          ))}
        </select>
      </label>
      <p className="bb-muted">
        Drag a Particles asset from the Asset Viewer onto the viewport to place an emitter,
        or place from Environment → Particle Emitter on the creation toolbar.
      </p>
    </Collapsible>
  );
}
