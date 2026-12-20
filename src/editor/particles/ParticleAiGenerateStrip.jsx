import { useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  generateRandomParticleEffect,
  randomizeParticleEffect,
} from '../../particles/particleRandomGenerate.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { spriteSheetsById } from '../../particles/particleSpriteSheet.js';

/**
 * Offline random particle composer strip.
 * Builds effects from Kenney particle textures / shapes — no OpenAI, no spend.
 */
export function ParticleAiGenerateStrip({
  draft,
  onApplyDefinition,
  disabled = false,
}) {
  const { registry } = useAssetBrowser();
  const [prompt, setPrompt] = useState('');
  const [status, setStatus] = useState('');

  const { textureIds, spriteSheets } = useMemo(() => {
    const entries = listByKind(registry, ASSET_KINDS.texture)
      .filter((e) => String(e.id).startsWith('tex_particle_'));
    return { textureIds: entries.map((e) => e.id), spriteSheets: spriteSheetsById(entries) };
  }, [registry]);

  const applyRandom = (refine) => {
    if (disabled) return;
    try {
      const definition = refine && draft
        ? randomizeParticleEffect(draft, {
          textureIds,
          spriteSheets,
          prompt,
          keepName: false,
        })
        : generateRandomParticleEffect({
          textureIds,
          spriteSheets,
          prompt,
          preserveId: draft?.id || null,
        });
      onApplyDefinition?.(definition);
      setStatus(refine
        ? `Re-rolled — ${definition.name} (${definition.emitters.length} emitters).`
        : `Generated — ${definition.name} (${definition.emitters.length} emitters).`);
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  };

  return (
    <div className="bb-particle-ai">
      <label className="bb-field" {...helpProps('particle.aiPrompt')}>
        <span>Random generate</span>
        <textarea
          className="bb-input bb-particle-ai__prompt"
          rows={6}
          value={prompt}
          disabled={disabled}
          placeholder="Optional hint: fire, poison gas, sparks, rain…"
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      <div className="bb-particle-ai__actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={disabled}
          onClick={() => applyRandom(false)}
          {...helpProps('particle.aiGenerate')}
        >
          Generate
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={disabled || !draft}
          onClick={() => applyRandom(true)}
          {...helpProps('particle.aiRefine')}
        >
          Re-roll
        </button>
      </div>
      {status ? <p className="bb-muted bb-particle-ai__status">{status}</p> : null}
    </div>
  );
}
