import { useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  generateRandomParticleEffect,
  hueToHex,
  randomizeParticleEffect,
} from '../../particles/particleRandomGenerate.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { spriteSheetsById } from '../../particles/particleSpriteSheet.js';

function PaletteSlider({
  hue,
  color,
  disabled,
  helpId,
  onHue,
}) {
  return (
    <label className="bb-particle-ai__palette" {...helpProps(helpId)}>
      <input
        type="range"
        min={0}
        max={360}
        step={1}
        value={hue}
        disabled={disabled}
        aria-label="Colour palette"
        onChange={(e) => onHue(Number(e.target.value))}
      />
      <span className="bb-particle-ai__palette-chip" style={{ background: color }} />
    </label>
  );
}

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
  const [includeFlipbooks, setIncludeFlipbooks] = useState(false);
  const [includeEmitters, setIncludeEmitters] = useState(true);
  const [emitterLoop, setEmitterLoop] = useState(true);
  const [flipbookLoop, setFlipbookLoop] = useState(true);
  const [emitterHue, setEmitterHue] = useState(120);
  const [flipbookHue, setFlipbookHue] = useState(200);
  const [emitterColorRandom, setEmitterColorRandom] = useState(true);
  const [flipbookColorRandom, setFlipbookColorRandom] = useState(true);
  const [status, setStatus] = useState('');
  const emitterColor = hueToHex(emitterHue);
  const flipbookColor = hueToHex(flipbookHue);

  const { textureIds, spriteSheets } = useMemo(() => {
    const entries = listByKind(registry, ASSET_KINDS.texture)
      .filter((e) => String(e.id).startsWith('tex_particle_'));
    return { textureIds: entries.map((e) => e.id), spriteSheets: spriteSheetsById(entries) };
  }, [registry]);

  const applyRandom = (refine) => {
    if (disabled) return;
    if (!includeEmitters && !includeFlipbooks) {
      setStatus('Check Emitter or Flipbook.');
      return;
    }
    try {
      const colorOpts = {
        emitterColor,
        flipbookColor,
        emitterColorRandom,
        flipbookColorRandom,
      };
      const definition = refine && draft
        ? randomizeParticleEffect(draft, {
          textureIds,
          spriteSheets,
          includeFlipbooks,
          includeEmitters,
          emitterLoop,
          flipbookLoop,
          prompt,
          keepName: false,
          ...colorOpts,
        })
        : generateRandomParticleEffect({
          textureIds,
          spriteSheets,
          includeFlipbooks,
          includeEmitters,
          emitterLoop,
          flipbookLoop,
          prompt,
          preserveId: draft?.id || null,
          ...colorOpts,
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
          placeholder="Optional hint: red smoke, blue rain, yellow stars, big slow sparks…"
          onChange={(e) => setPrompt(e.target.value)}
        />
      </label>
      <div className="bb-particle-ai__types">
        <div className="bb-particle-ai__type-row">
          <label className="bb-field bb-field--check" {...helpProps('particle.aiEmitter')}>
            <input
              type="checkbox"
              checked={includeEmitters}
              disabled={disabled}
              onChange={(e) => setIncludeEmitters(e.target.checked)}
            />
            <span>Emitter</span>
          </label>
          <label className="bb-field bb-field--check" {...helpProps('particle.aiEmitterLoop')}>
            <input
              type="checkbox"
              checked={emitterLoop}
              disabled={disabled || !includeEmitters}
              onChange={(e) => setEmitterLoop(e.target.checked)}
            />
            <span>Loop</span>
          </label>
          <PaletteSlider
            hue={emitterHue}
            color={emitterColor}
            disabled={disabled || !includeEmitters}
            helpId="particle.aiEmitterColor"
            onHue={(next) => {
              setEmitterHue(next);
              setEmitterColorRandom(false);
            }}
          />
          <label className="bb-field bb-field--check" {...helpProps('particle.aiEmitterColorRandom')}>
            <input
              type="checkbox"
              checked={emitterColorRandom}
              disabled={disabled || !includeEmitters}
              onChange={(e) => setEmitterColorRandom(e.target.checked)}
            />
            <span>Random</span>
          </label>
        </div>
        <div className="bb-particle-ai__type-row">
          <label className="bb-field bb-field--check" {...helpProps('particle.aiFlipbook')}>
            <input
              type="checkbox"
              checked={includeFlipbooks}
              disabled={disabled}
              onChange={(e) => setIncludeFlipbooks(e.target.checked)}
            />
            <span>Flipbook</span>
          </label>
          <label className="bb-field bb-field--check" {...helpProps('particle.aiFlipbookLoop')}>
            <input
              type="checkbox"
              checked={flipbookLoop}
              disabled={disabled || !includeFlipbooks}
              onChange={(e) => setFlipbookLoop(e.target.checked)}
            />
            <span>Loop</span>
          </label>
          <PaletteSlider
            hue={flipbookHue}
            color={flipbookColor}
            disabled={disabled || !includeFlipbooks}
            helpId="particle.aiFlipbookColor"
            onHue={(next) => {
              setFlipbookHue(next);
              setFlipbookColorRandom(false);
            }}
          />
          <label className="bb-field bb-field--check" {...helpProps('particle.aiFlipbookColorRandom')}>
            <input
              type="checkbox"
              checked={flipbookColorRandom}
              disabled={disabled || !includeFlipbooks}
              onChange={(e) => setFlipbookColorRandom(e.target.checked)}
            />
            <span>Random</span>
          </label>
        </div>
      </div>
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
