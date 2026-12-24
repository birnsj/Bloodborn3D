import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  generateRandomParticleEffect,
  hueToHex,
  randomizeParticleEffect,
  refineRandomParticleEffect,
} from '../../particles/particleRandomGenerate.js';
import { assembleOpenArtParticleDefinition } from '../../particles/particleOpenArtAssemble.js';
import {
  OPENART_EMITTER_STILLS,
  OPENART_FLIPBOOK_SHEET,
  OPENART_CHAOS_MAX,
  OPENART_GENERATION_SLIDERS,
  OPENART_PARTICLE_DEFAULTS,
  OPENART_PARTICLE_STYLES,
  OPENART_PARTICLE_STYLE_DEFAULT,
  normalizeOpenArtFlipbookSheet,
  scaleOpenArtFlipbookGrid,
} from '../../particles/particleOpenArtJobs.js';
import { openArtDraftSheetEntry, openArtDraftSheetPreviewUrl } from './particleOpenArtPreview.js';
import { writeLatestParticleOpenArt } from './particleOpenArtLatest.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { SettingSliderNumber } from '../details/worldSettingSlider.jsx';
import { ParticleOpenArtFlipbookTemplate } from './ParticleOpenArtFlipbookTemplate.jsx';
import { ParticleOpenArtProgress } from './ParticleOpenArtProgress.jsx';
import {
  particleOpenArtPhaseFromProgress,
  particleOpenArtProgressIsActive,
} from './particleOpenArtProgress.js';
import { resolveGenerationPixelSize } from '../aiAssets/generationFrame.js';
import { spriteSheetsById } from '../../particles/particleSpriteSheet.js';
import {
  composeParticleFxPromptPreset,
  getParticleFxPromptPreset,
  parseParticleFxPromptPresetChoice,
  particleFxPromptPresetChoiceValue,
  particleFxPromptPresetChoices,
} from '../../particles/particleFxPromptPresets.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  estimateParticleOpenArtJobs,
  estimateParticleOpenArtRefine,
  loadParticleOpenArtCatalog,
  loadParticleOpenArtModelForm,
  runParticleOpenArtGenerate,
  texturesFromParticleOpenArtImport,
} from './particleOpenArtGenerate.js';

function GenerationSlider({
  label,
  value,
  disabled,
  helpId,
  max = 100,
  onChange,
}) {
  return (
    <div className="bb-particle-ai__slider bb-field--slider" {...helpProps(helpId)}>
      <span>{label}</span>
      <SettingSliderNumber
        fieldKey={`particle.openArt.${label}`}
        label={label}
        value={value}
        min={0}
        max={max}
        step={1}
        disabled={disabled}
        onLive={onChange}
        onUndo={onChange}
      />
    </div>
  );
}

function PaletteSlider({
  hue,
  color,
  disabled,
  idle,
  helpId,
  onHue,
}) {
  return (
    <label
      className={`bb-particle-ai__palette${idle ? ' is-idle' : ''}`}
      {...helpProps(helpId)}
    >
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
      <span
        className="bb-particle-ai__palette-chip"
        style={{ background: idle ? undefined : color }}
      />
    </label>
  );
}

function GenerateTypeRows({
  disabled,
  includeEmitters,
  includeFlipbooks,
  emitterLoop,
  flipbookLoop,
  emitterHue,
  flipbookHue,
  emitterColor,
  flipbookColor,
  emitterColorRandom,
  flipbookColorRandom,
  setIncludeEmitters,
  setIncludeFlipbooks,
  setEmitterLoop,
  setFlipbookLoop,
  setEmitterHue,
  setFlipbookHue,
  setEmitterColorRandom,
  setFlipbookColorRandom,
}) {
  return (
    <div className="bb-particle-ai__types-block">
      <p className="bb-particle-ai__types-label">What to generate</p>
      <p className="bb-muted bb-particle-ai__types-note">
        These boxes choose the next generate. They do not edit the particle below.
      </p>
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
            idle={emitterColorRandom}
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
            idle={flipbookColorRandom}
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
    </div>
  );
}

function OpenArtDrawControls({
  disabled,
  kind,
  flipbookLoop,
  hue,
  color,
  keepColours,
  flipbookColumns,
  flipbookRows,
  flipbookFps,
  onKind,
  onFlipbookLoop,
  onHue,
  onKeepColours,
  setFlipbookColumns,
  setFlipbookRows,
  setFlipbookFps,
}) {
  const flipbook = kind === 'flipbook';
  return (
    <div className="bb-particle-ai__types-block">
      <p className="bb-muted bb-particle-ai__types-note">
        OpenArt draws either an Emitter stills sheet or a Flipbook, not both. The Emitters and Flipbook dropdowns set this.
      </p>
      <div className="bb-particle-ai__types">
        <div className="bb-particle-ai__type-row">
          <label className="bb-field bb-field--check" {...helpProps('particle.aiEmitter')}>
            <input
              type="checkbox"
              checked={!flipbook}
              disabled={disabled}
              onChange={() => onKind('emitter')}
            />
            <span>Emitter</span>
          </label>
          <label className="bb-field bb-field--check" {...helpProps('particle.aiFlipbook')}>
            <input
              type="checkbox"
              checked={flipbook}
              disabled={disabled}
              onChange={() => onKind('flipbook')}
            />
            <span>Flipbook</span>
          </label>
          {flipbook ? (
            <label className="bb-field bb-field--check" {...helpProps('particle.aiFlipbookLoop')}>
              <input
                type="checkbox"
                checked={flipbookLoop}
                disabled={disabled}
                onChange={(e) => onFlipbookLoop(e.target.checked)}
              />
              <span>Loop</span>
            </label>
          ) : null}
          <PaletteSlider
            hue={hue}
            color={color}
            disabled={disabled}
            idle={keepColours}
            helpId={flipbook ? 'particle.openArtFlipbookColor' : 'particle.openArtEmitterColor'}
            onHue={onHue}
          />
          <label className="bb-field bb-field--check" {...helpProps(flipbook ? 'particle.openArtFlipbookKeepColor' : 'particle.openArtEmitterKeepColor')}>
            <input
              type="checkbox"
              checked={keepColours}
              disabled={disabled}
              onChange={(e) => onKeepColours(e.target.checked)}
            />
            <span>Keep colours</span>
          </label>
        </div>
      </div>
      {flipbook ? (
        <div className="bb-particle-ai__grid" {...helpProps('particle.openArtFlipbookGrid')}>
          <span className="bb-particle-ai__grid-label">Flipbook cols / rows / fps</span>
          <div className="bb-particle-ai__grid-fields">
            <label>
              <span>Cols</span>
              <ScrubNumberInput
                value={flipbookColumns}
                min={1}
                max={64}
                step={1}
                disabled={disabled}
                onChange={(v) => setFlipbookColumns(Math.round(v))}
              />
            </label>
            <label>
              <span>Rows</span>
              <ScrubNumberInput
                value={flipbookRows}
                min={1}
                max={64}
                step={1}
                disabled={disabled}
                onChange={(v) => setFlipbookRows(Math.round(v))}
              />
            </label>
            <label>
              <span>Fps</span>
              <ScrubNumberInput
                value={flipbookFps}
                min={0}
                max={120}
                step={1}
                disabled={disabled}
                onChange={(v) => setFlipbookFps(v)}
              />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Visual FX generate block.
 * Random generate and OpenArt each have their own prompt, plus the same
 * Emitter / Flipbook / Loop / colour controls.
 * OpenArt keeps the last generate and can refine the current sheet.
 */
export function ParticleAiGenerateStrip({
  draft,
  onApplyDefinition,
  disabled = false,
}) {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const [randomPrompt, setRandomPrompt] = useState('');
  const [openArtPrompt, setOpenArtPrompt] = useState('');
  const [openArtRefinePrompt, setOpenArtRefinePrompt] = useState('');
  const [fxPresetId, setFxPresetId] = useState('');
  const [includeFlipbooks, setIncludeFlipbooks] = useState(false);
  const [includeEmitters, setIncludeEmitters] = useState(true);
  const [openArtKind, setOpenArtKind] = useState('emitter');
  const [openArtKindTouched, setOpenArtKindTouched] = useState(false);
  const [openArtBlackAndWhite, setOpenArtBlackAndWhite] = useState(false);
  const [emitterLoop, setEmitterLoop] = useState(true);
  const [flipbookLoop, setFlipbookLoop] = useState(true);
  const [openArtFlipbookLoop, setOpenArtFlipbookLoop] = useState(true);
  const [emitterHue, setEmitterHue] = useState(120);
  const [flipbookHue, setFlipbookHue] = useState(200);
  const [emitterColorRandom, setEmitterColorRandom] = useState(true);
  const [flipbookColorRandom, setFlipbookColorRandom] = useState(true);
  const [flipbookColumns, setFlipbookColumns] = useState(OPENART_FLIPBOOK_SHEET.columns);
  const [flipbookRows, setFlipbookRows] = useState(OPENART_FLIPBOOK_SHEET.rows);
  const [flipbookFps, setFlipbookFps] = useState(OPENART_FLIPBOOK_SHEET.fps);
  const [openArtChaos, setOpenArtChaos] = useState(OPENART_GENERATION_SLIDERS.chaos);
  const [openArtSize, setOpenArtSize] = useState(OPENART_GENERATION_SLIDERS.size);
  const [openArtStyle, setOpenArtStyle] = useState(OPENART_PARTICLE_STYLE_DEFAULT);
  const [status, setStatus] = useState('');
  const [openArtModels, setOpenArtModels] = useState([]);
  const [openArtModelId, setOpenArtModelId] = useState(OPENART_PARTICLE_DEFAULTS.modelId);
  const [openArtAspect, setOpenArtAspect] = useState(OPENART_PARTICLE_DEFAULTS.aspectRatio);
  const [openArtResolution, setOpenArtResolution] = useState(OPENART_PARTICLE_DEFAULTS.resolution);
  const [openArtResolutionField, setOpenArtResolutionField] = useState('resolution');
  const [aspectOptions, setAspectOptions] = useState([OPENART_PARTICLE_DEFAULTS.aspectRatio]);
  const [resolutionOptions, setResolutionOptions] = useState([OPENART_PARTICLE_DEFAULTS.resolution]);
  const [openArtReady, setOpenArtReady] = useState(false);
  const [openArtBusy, setOpenArtBusy] = useState(false);
  const [openArtPhase, setOpenArtPhase] = useState(null);
  const [openArtBusyStartedAt, setOpenArtBusyStartedAt] = useState(null);
  const [progressNow, setProgressNow] = useState(() => Date.now());
  const [openArtEstimate, setOpenArtEstimate] = useState(null);
  const estimateKeyRef = useRef('');
  const presetFillRef = useRef({ prompt: '' });
  const emitterColor = hueToHex(emitterHue);
  const flipbookColor = hueToHex(flipbookHue);
  const flipbookPreviewUrl = openArtDraftSheetPreviewUrl(registry, draft, 'flipbook');
  const emitterPreviewUrl = openArtDraftSheetPreviewUrl(registry, draft, 'emitter');
  const refineKind = flipbookPreviewUrl ? 'flipbook' : (emitterPreviewUrl ? 'emitter' : null);
  const refinePreviewUrl = flipbookPreviewUrl || emitterPreviewUrl;
  const flipbookPreviewEntry = openArtDraftSheetEntry(registry, draft, 'flipbook');
  const emitterPreviewEntry = openArtDraftSheetEntry(registry, draft, 'emitter');
  const flipbookPreviewSheet = flipbookPreviewEntry?.meta?.spriteSheet || null;
  const emitterPreviewSheet = emitterPreviewEntry?.meta?.spriteSheet || null;
  const refineSheet = refineKind === 'flipbook' ? flipbookPreviewSheet : emitterPreviewSheet;
  const displayedOpenArtKind = openArtKindTouched || !refineKind
    ? openArtKind
    : (refineKind === 'flipbook' ? 'flipbook' : 'emitter');

  const { textureIds, spriteSheets } = useMemo(() => {
    const entries = listByKind(registry, ASSET_KINDS.texture)
      .filter((e) => String(e.id).startsWith('tex_particle_'));
    return { textureIds: entries.map((e) => e.id), spriteSheets: spriteSheetsById(entries) };
  }, [registry]);

  const jobKey = [
    openArtRefinePrompt.trim() ? 'refine' : 'generate',
    openArtRefinePrompt.trim() || openArtPrompt.trim(),
    displayedOpenArtKind,
    openArtFlipbookLoop ? '1' : '0',
    openArtBlackAndWhite ? '1' : '0',
    openArtModelId,
    openArtAspect,
    openArtResolution,
    displayedOpenArtKind === 'flipbook' ? String(flipbookColumns) : '',
    displayedOpenArtKind === 'flipbook' ? String(flipbookRows) : '',
    displayedOpenArtKind === 'flipbook' ? String(flipbookFps) : '',
    String(openArtChaos),
    String(openArtSize),
    openArtStyle,
    refinePreviewUrl || '',
  ].join('|');

  const flipbookSheet = normalizeOpenArtFlipbookSheet({
    columns: flipbookColumns,
    rows: flipbookRows,
    fps: flipbookFps,
  });
  const flipbookOutput = resolveGenerationPixelSize({
    aspectRatio: openArtAspect,
    resolution: openArtResolution,
  });
  const flipbookBase = resolveGenerationPixelSize({
    aspectRatio: openArtAspect,
    resolution: '1K',
  });
  const flipbookGrid = scaleOpenArtFlipbookGrid({
    columns: flipbookSheet.columns,
    rows: flipbookSheet.rows,
    fps: flipbookSheet.fps,
    width: flipbookOutput.width,
    height: flipbookOutput.height,
    baseWidth: flipbookBase.width,
    baseHeight: flipbookBase.height,
  });
  const currentFxFlags = {
    flipbookLoop: openArtFlipbookLoop,
    openArtKind: displayedOpenArtKind,
    blackAndWhite: openArtBlackAndWhite,
    chaos: openArtChaos,
    size: openArtSize,
    style: openArtStyle,
  };
  const openArtIncludeEmitters = displayedOpenArtKind === 'emitter';
  const openArtIncludeFlipbooks = displayedOpenArtKind === 'flipbook';
  const selectedFxChoice = parseParticleFxPromptPresetChoice(fxPresetId);
  const fillFxPreset = (preset, flags, { fillRandom = false } = {}) => {
    const next = composeParticleFxPromptPreset(preset, flags);
    presetFillRef.current = { prompt: next.prompt, hint: next.hint };
    setOpenArtPrompt(next.prompt);
    if (fillRandom) setRandomPrompt(next.hint);
  };

  const refreshFxPreset = (flags) => {
    const choice = parseParticleFxPromptPresetChoice(fxPresetId);
    if (!choice) return;
    const filled = presetFillRef.current;
    if (openArtPrompt !== filled.prompt) return;
    fillFxPreset(choice.preset, flags);
  };

  const applyFxPresetKind = (kind, preset, { fillRandom = false } = {}) => {
    const isFlipbook = kind === 'flipbook';
    setOpenArtKindTouched(true);
    setOpenArtKind(kind);
    if (fillRandom) {
      setIncludeEmitters(!isFlipbook);
      setIncludeFlipbooks(isFlipbook);
      if (isFlipbook) setFlipbookLoop(preset.flipbookLoop);
      else setEmitterLoop(preset.emitterLoop);
    }
    if (isFlipbook) setOpenArtFlipbookLoop(preset.flipbookLoop);
    fillFxPreset(preset, {
      openArtKind: kind,
      includeEmitters: !isFlipbook,
      includeFlipbooks: isFlipbook,
      emitterLoop: preset.emitterLoop,
      flipbookLoop: preset.flipbookLoop,
      blackAndWhite: openArtBlackAndWhite,
      chaos: openArtChaos,
      size: openArtSize,
      style: openArtStyle,
    }, { fillRandom });
  };

  const onFxPreset = (kind, id) => {
    const preset = getParticleFxPromptPreset(id);
    if (!preset) {
      setFxPresetId('');
      presetFillRef.current = { prompt: '', hint: '' };
      return;
    }
    setFxPresetId(particleFxPromptPresetChoiceValue(kind, preset.id));
    applyFxPresetKind(kind, preset, { fillRandom: true });
  };

  const typeRowProps = {
    includeEmitters,
    includeFlipbooks,
    emitterLoop,
    flipbookLoop,
    emitterHue,
    flipbookHue,
    emitterColor,
    flipbookColor,
    emitterColorRandom,
    flipbookColorRandom,
    setIncludeEmitters,
    setIncludeFlipbooks,
    setEmitterLoop,
    setFlipbookLoop,
    setEmitterHue,
    setFlipbookHue,
    setEmitterColorRandom,
    setFlipbookColorRandom,
  };

  const setOpenArtDrawKind = (kind) => {
    const choice = parseParticleFxPromptPresetChoice(fxPresetId);
    if (choice) {
      setFxPresetId(particleFxPromptPresetChoiceValue(kind, choice.id));
      applyFxPresetKind(kind, choice.preset, { fillRandom: true });
      return;
    }
    setOpenArtKindTouched(true);
    setOpenArtKind(kind);
  };

  useEffect(() => {
    let cancelled = false;
    loadParticleOpenArtCatalog({ modelId: OPENART_PARTICLE_DEFAULTS.modelId })
      .then((catalog) => {
        if (cancelled) return;
        if (!catalog.ok) {
          setOpenArtReady(false);
          setStatus(catalog.error || 'OpenArt unavailable');
          return;
        }
        setOpenArtModels(catalog.models);
        setOpenArtModelId(catalog.modelId);
        setAspectOptions(catalog.aspectRatios);
        setResolutionOptions(catalog.resolutions);
        setOpenArtResolutionField(catalog.resolutionField || 'resolution');
        setOpenArtAspect(catalog.aspectRatio);
        setOpenArtResolution(catalog.resolution);
        setOpenArtReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setOpenArtReady(false);
        setStatus(err?.message || String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!particleOpenArtProgressIsActive(openArtPhase)) return undefined;
    const id = setInterval(() => setProgressNow(Date.now()), 400);
    return () => clearInterval(id);
  }, [openArtPhase]);

  useEffect(() => {
    if (openArtEstimate && estimateKeyRef.current !== jobKey) {
      setOpenArtEstimate(null);
    }
  }, [jobKey, openArtEstimate]);

  const applyRandom = (mode) => {
    if (disabled) return;
    if (mode !== 'refine' && !includeEmitters && !includeFlipbooks) {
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
      const shared = {
        textureIds,
        spriteSheets,
        includeFlipbooks,
        includeEmitters,
        emitterLoop,
        flipbookLoop,
        prompt: randomPrompt,
        ...colorOpts,
      };
      const definition = mode === 'refine' && draft
        ? refineRandomParticleEffect(draft, shared)
        : mode === 'reroll' && draft
          ? randomizeParticleEffect(draft, {
            ...shared,
            keepName: false,
          })
          : generateRandomParticleEffect({
            ...shared,
            preserveId: draft?.id || null,
          });
      onApplyDefinition?.(definition);
      const verb = mode === 'refine' ? 'Refined' : mode === 'reroll' ? 'Re-rolled' : 'Generated';
      setStatus(`${verb} — ${definition.name} (${definition.emitters.length} emitters).`);
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  };

  const onOpenArtModel = async (modelId) => {
    setOpenArtModelId(modelId);
    setOpenArtEstimate(null);
    try {
      const form = await loadParticleOpenArtModelForm({
        modelId,
        aspectRatio: openArtAspect,
        resolution: openArtResolution,
      });
      setAspectOptions(form.aspectRatios);
      setResolutionOptions(form.resolutions);
      setOpenArtResolutionField(form.resolutionField || 'resolution');
      setOpenArtAspect(form.aspectRatio);
      setOpenArtResolution(form.resolution);
    } catch (err) {
      setStatus(err?.message || String(err));
    }
  };

  const refining = Boolean(openArtRefinePrompt.trim());
  const refineGrid = {
    columns: refineSheet?.columns || (refineKind === 'emitter' ? OPENART_EMITTER_STILLS.columns : flipbookSheet.columns),
    rows: refineSheet?.rows || (refineKind === 'emitter' ? OPENART_EMITTER_STILLS.rows : flipbookSheet.rows),
    fps: refineKind === 'emitter' ? 0 : (Number(refineSheet?.fps) > 0 ? Number(refineSheet.fps) : flipbookSheet.fps),
    frameCount: refineSheet?.frameCount,
  };

  const onEstimate = async () => {
    if (disabled || openArtBusy) return;
    if (refining) {
      if (!refinePreviewUrl || !refineKind) {
        setStatus('Generate or reopen an OpenArt sheet before refining.');
        return;
      }
    } else if (!openArtPrompt.trim()) {
      setStatus('Enter an OpenArt prompt.');
      return;
    }
    setOpenArtBusy(true);
    setOpenArtPhase('estimating');
    setOpenArtBusyStartedAt(Date.now());
    setProgressNow(Date.now());
    setStatus(refining ? 'Estimating OpenArt refine…' : 'Estimating OpenArt…');
    try {
      const estimated = refining
        ? await estimateParticleOpenArtRefine({
          refinePrompt: openArtRefinePrompt,
          kind: refineKind,
          looping: openArtFlipbookLoop,
          blackAndWhite: openArtBlackAndWhite,
          chaos: openArtChaos,
          size: openArtSize,
          style: openArtStyle,
          modelId: openArtModelId,
          aspectRatio: openArtAspect,
          resolution: openArtResolution,
          resolutionField: openArtResolutionField,
          columns: refineGrid.columns,
          rows: refineGrid.rows,
          fps: refineGrid.fps,
          frameCount: refineGrid.frameCount,
          previewUrl: refinePreviewUrl,
        })
        : await estimateParticleOpenArtJobs({
          hint: openArtPrompt,
          includeEmitters: openArtIncludeEmitters,
          includeFlipbooks: openArtIncludeFlipbooks,
          emitterLoop: true,
          flipbookLoop: openArtFlipbookLoop,
          blackAndWhite: openArtBlackAndWhite,
          chaos: openArtChaos,
          size: openArtSize,
          style: openArtStyle,
          modelId: openArtModelId,
          aspectRatio: openArtAspect,
          resolution: openArtResolution,
          resolutionField: openArtResolutionField,
          flipbookColumns: flipbookSheet.columns,
          flipbookRows: flipbookSheet.rows,
          flipbookFps: flipbookSheet.fps,
        });
      estimateKeyRef.current = jobKey;
      setOpenArtEstimate(estimated);
      const jobWord = estimated.estimates.length === 1 ? 'job' : 'jobs';
      setStatus(`OpenArt estimate: ${estimated.totalCredits} credits (${estimated.estimates.length} ${jobWord}).`);
    } catch (err) {
      setOpenArtEstimate(null);
      setStatus(err?.message || String(err));
    } finally {
      setOpenArtBusy(false);
      setOpenArtPhase(null);
    }
  };

  const onOpenArtGenerate = async () => {
    if (disabled || openArtBusy) return;
    if (refining) {
      if (!refinePreviewUrl || !refineKind) {
        setStatus('Generate or reopen an OpenArt sheet before refining.');
        return;
      }
    } else if (!openArtPrompt.trim()) {
      setStatus('Enter an OpenArt prompt.');
      return;
    }
    if (!openArtEstimate?.estimates?.length || estimateKeyRef.current !== jobKey) {
      setStatus('Estimate the cost before generating');
      return;
    }
    const credits = openArtEstimate.totalCredits;
    const jobLines = openArtEstimate.estimates
      .map((row) => `${row.kind}: ${row.prompt.split('\n')[0]}`)
      .join('\n');
    const spendFlipbook = refining ? refineKind === 'flipbook' : openArtIncludeFlipbooks;
    const ok = await confirm(
      `Spend ${credits ?? '?'} OpenArt credits to ${refining ? 'refine' : 'generate'} ${openArtEstimate.estimates.length} particle image${openArtEstimate.estimates.length === 1 ? '' : 's'}?\n\n`
      + `Model: ${openArtModelId}\n`
      + `Aspect: ${openArtAspect} · Resolution: ${openArtResolution}\n`
      + (spendFlipbook
        ? `Flipbook: ${refining ? refineGrid.columns : flipbookGrid.columns}×${refining ? refineGrid.rows : flipbookGrid.rows}, ${refining ? (refineGrid.frameCount || refineGrid.columns * refineGrid.rows) : flipbookGrid.frameCount} frames, ${refining ? refineGrid.fps : flipbookGrid.fps} fps\n`
        : 'Emitter: stills sheet of random sprite variations\n')
      + `${jobLines}\n\n`
      + 'This cannot be undone and will not auto-retry.',
      {
        title: 'Approve OpenArt spend',
        confirmLabel: `Spend ${credits ?? '?'} credits`,
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      setStatus('OpenArt generation cancelled');
      return;
    }
    setOpenArtBusy(true);
    setOpenArtPhase('submitting');
    setOpenArtBusyStartedAt(Date.now());
    setProgressNow(Date.now());
    setStatus('OpenArt generation submitted…');
    try {
      const applyHint = refining ? openArtRefinePrompt : openArtPrompt;
      const result = await runParticleOpenArtGenerate({
        estimates: openArtEstimate.estimates,
        confirmSpend: true,
        hint: applyHint,
        onProgress: (message) => {
          setStatus(message);
          const nextPhase = particleOpenArtPhaseFromProgress(message);
          if (nextPhase) setOpenArtPhase(nextPhase);
        },
      });
      await refreshRegistry?.();
      setOpenArtEstimate(null);
      if (!result.assemble) {
        setStatus(result.error || 'Imported art was kept; the particle was not assembled.');
        return;
      }
      const ids = texturesFromParticleOpenArtImport(result.imported);
      const spriteJob = result.imported.find((row) => row.kind === 'sprite');
      const flipbookJob = result.imported.find((row) => row.kind === 'flipbook');
      const assembledSheet = flipbookJob?.spriteSheet || (refining ? refineGrid : flipbookGrid);
      const includeFlipbooks = Boolean(flipbookJob);
      const includeEmitters = Boolean(spriteJob);
      const definition = assembleOpenArtParticleDefinition({
        draft,
        hint: applyHint,
        includeEmitters,
        includeFlipbooks,
        spriteSheet: spriteJob?.spriteSheet || null,
        emitterLoop: true,
        flipbookLoop: openArtFlipbookLoop,
        emitterColor,
        flipbookColor,
        emitterColorRandom,
        flipbookColorRandom,
        flipbookColumns: assembledSheet.columns,
        flipbookRows: assembledSheet.rows,
        flipbookFps: includeFlipbooks ? (assembledSheet.fps || flipbookGrid.fps) : 0,
        flipbookFrameCount: assembledSheet.frameCount,
        ...ids,
      });
      onApplyDefinition?.(definition);
      writeLatestParticleOpenArt({
        particleId: definition.id,
        definition,
        textureId: ids.flipbookTextureId || ids.spriteTextureId,
        kind: includeFlipbooks ? 'flipbook' : 'sprite',
        prompt: applyHint,
      });
      setStatus(`OpenArt applied — ${definition.name} (${definition.emitters.length} emitters). Save to keep it.`);
    } catch (err) {
      setOpenArtEstimate(null);
      setStatus(err?.message || String(err));
    } finally {
      setOpenArtBusy(false);
      setOpenArtPhase(null);
    }
  };

  const genDisabled = disabled || openArtBusy;

  return (
    <Collapsible title="Generate" storageKey="particle.generate" defaultOpen>
      <div className="bb-particle-ai">
      <div className="bb-particle-ai__group">
        <label className="bb-field" {...helpProps('particle.fxPromptPreset')}>
          <span>Emitters</span>
          <select
            className="bb-select"
            value={selectedFxChoice?.kind === 'emitter' ? selectedFxChoice.id : ''}
            disabled={disabled || openArtBusy}
            onChange={(e) => onFxPreset('emitter', e.target.value)}
          >
            <option value="">Choose an emitter effect…</option>
            {particleFxPromptPresetChoices('emitter').map((group) => (
              <optgroup key={`emitter-${group.label}`} label={group.label}>
                {group.rows.map((preset) => (
                  <option key={`emitter-${preset.id}`} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="bb-field" {...helpProps('particle.fxFlipbookPreset')}>
          <span>Flipbook</span>
          <select
            className="bb-select"
            value={selectedFxChoice?.kind === 'flipbook' ? selectedFxChoice.id : ''}
            disabled={disabled || openArtBusy}
            onChange={(e) => onFxPreset('flipbook', e.target.value)}
          >
            <option value="">Choose a flipbook effect…</option>
            {particleFxPromptPresetChoices('flipbook').map((group) => (
              <optgroup key={`flipbook-${group.label}`} label={group.label}>
                {group.rows.map((preset) => (
                  <option key={`flipbook-${preset.id}`} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      <div className="bb-particle-ai__group">
        <p className="bb-particle-ai__group-label">Random generate</p>
        <label className="bb-field" {...helpProps('particle.aiPrompt')}>
          <span>Hint</span>
          <textarea
            className="bb-input bb-particle-ai__prompt"
            rows={6}
            value={randomPrompt}
            disabled={disabled}
            placeholder="Optional hint: red smoke, blue rain, yellow stars…"
            onChange={(e) => setRandomPrompt(e.target.value)}
          />
        </label>
        <GenerateTypeRows disabled={disabled} {...typeRowProps} />
        <div className="bb-particle-ai__actions">
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={disabled}
            onClick={() => applyRandom('generate')}
            {...helpProps('particle.aiGenerate')}
          >
            Generate
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || !draft}
            onClick={() => applyRandom('refine')}
            {...helpProps('particle.aiRandomRefine')}
          >
            Refine
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || !draft}
            onClick={() => applyRandom('reroll')}
            {...helpProps('particle.aiRefine')}
          >
            Re-roll
          </button>
        </div>
      </div>
      <div className="bb-particle-ai__group">
        <p className="bb-particle-ai__group-label">OpenArt</p>
        <label className="bb-field" {...helpProps('particle.openArtPrompt')}>
          <span>Prompt</span>
          <textarea
            className="bb-input bb-particle-ai__prompt"
            rows={6}
            value={openArtPrompt}
            disabled={genDisabled}
            placeholder="Describe the particle art: fire ball, red smoke, sparks…"
            onChange={(e) => setOpenArtPrompt(e.target.value)}
          />
        </label>
        {refinePreviewUrl ? (
          <label className="bb-field" {...helpProps('particle.openArtRefinePrompt')}>
            <span>Refine prompt</span>
            <textarea
              className="bb-input bb-particle-ai__prompt"
              rows={4}
              value={openArtRefinePrompt}
              disabled={genDisabled}
              placeholder="Describe what to change on this sheet: more chaos, brighter core, fewer sparks…"
              onChange={(e) => setOpenArtRefinePrompt(e.target.value)}
            />
          </label>
        ) : null}
        <OpenArtDrawControls
          disabled={genDisabled}
          kind={displayedOpenArtKind}
          flipbookLoop={openArtFlipbookLoop}
          hue={openArtIncludeFlipbooks ? flipbookHue : emitterHue}
          color={openArtIncludeFlipbooks ? flipbookColor : emitterColor}
          keepColours={openArtIncludeFlipbooks ? flipbookColorRandom : emitterColorRandom}
          flipbookColumns={flipbookColumns}
          flipbookRows={flipbookRows}
          flipbookFps={flipbookFps}
          onKind={setOpenArtDrawKind}
          onFlipbookLoop={(next) => {
            setOpenArtFlipbookLoop(next);
            refreshFxPreset({ ...currentFxFlags, flipbookLoop: next });
          }}
          onHue={(next) => {
            if (openArtIncludeFlipbooks) {
              setFlipbookHue(next);
              setFlipbookColorRandom(false);
            } else {
              setEmitterHue(next);
              setEmitterColorRandom(false);
            }
          }}
          onKeepColours={(next) => {
            if (openArtIncludeFlipbooks) setFlipbookColorRandom(next);
            else setEmitterColorRandom(next);
          }}
          setFlipbookColumns={setFlipbookColumns}
          setFlipbookRows={setFlipbookRows}
          setFlipbookFps={setFlipbookFps}
        />
        <div className="bb-particle-ai__sliders">
          <GenerationSlider
            label="Chaos"
            value={openArtChaos}
            disabled={genDisabled}
            helpId="particle.openArtChaos"
            max={OPENART_CHAOS_MAX}
            onChange={(next) => {
              setOpenArtChaos(next);
              refreshFxPreset({ ...currentFxFlags, chaos: next });
            }}
          />
          <GenerationSlider
            label="Size"
            value={openArtSize}
            disabled={genDisabled}
            helpId="particle.openArtSize"
            onChange={(next) => {
              setOpenArtSize(next);
              refreshFxPreset({ ...currentFxFlags, size: next });
            }}
          />
        </div>
        <label className="bb-field bb-field--check" {...helpProps('particle.openArtBlackAndWhite')}>
          <input
            type="checkbox"
            checked={openArtBlackAndWhite}
            disabled={genDisabled}
            onChange={(e) => {
              const next = e.target.checked;
              setOpenArtBlackAndWhite(next);
              refreshFxPreset({ ...currentFxFlags, blackAndWhite: next });
            }}
          />
          <span>Greyscale</span>
        </label>
        <label className="bb-field" {...helpProps('particle.openArtStyle')}>
          <span>Style</span>
          <select
            className="bb-select"
            value={openArtStyle}
            disabled={genDisabled}
            onChange={(e) => {
              const next = e.target.value;
              setOpenArtStyle(next);
              refreshFxPreset({ ...currentFxFlags, style: next });
            }}
          >
            {OPENART_PARTICLE_STYLES.map((row) => (
              <option key={row.id} value={row.id}>{row.label}</option>
            ))}
          </select>
        </label>
        <label className="bb-field" {...helpProps('particle.openArtModel')}>
          <span>Model</span>
          <select
            className="bb-select"
            value={openArtModelId}
            disabled={genDisabled || !openArtModels.length}
            onChange={(e) => onOpenArtModel(e.target.value)}
          >
            {!openArtModels.length && (
              <option value={openArtModelId}>{openArtModelId}</option>
            )}
            {openArtModels.map((m) => (
              <option key={m.id} value={m.id}>{m.displayName || m.id}</option>
            ))}
          </select>
        </label>
        <label className="bb-field" {...helpProps('particle.openArtAspect')}>
          <span>Aspect ratio</span>
          <select
            className="bb-select"
            value={openArtAspect}
            disabled={genDisabled}
            onChange={(e) => setOpenArtAspect(e.target.value)}
          >
            {aspectOptions.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        <label className="bb-field" {...helpProps('particle.openArtResolution')}>
          <span>Resolution</span>
          <select
            className="bb-select"
            value={openArtResolution}
            disabled={genDisabled}
            onChange={(e) => setOpenArtResolution(e.target.value)}
          >
            {resolutionOptions.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        <div className="bb-particle-ai__actions">
          <button
            type="button"
            className="bb-btn"
            disabled={genDisabled || !openArtReady}
            onClick={onEstimate}
            {...helpProps('particle.openArtEstimate')}
          >
            Estimate
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={genDisabled || !openArtReady || !openArtEstimate}
            onClick={onOpenArtGenerate}
            {...helpProps('particle.openArtGenerate')}
          >
            OpenArt Generate
          </button>
        </div>
        <ParticleOpenArtProgress
          phase={openArtPhase}
          busyStartedAt={openArtBusyStartedAt}
          now={progressNow}
          label={status}
        />
        <p className="bb-muted bb-particle-ai__openart-note">
          {openArtIncludeFlipbooks
            ? 'Set Flipbook cols / rows / fps before Estimate. Those numbers go into the OpenArt sheet and playback. Keep colours leaves the painted colours.'
            : 'Emitter fills a 4×4 stills sheet of random sprite variations. A larger image adds more stills and keeps the cell size. Keep colours leaves the painted colours.'}
        </p>
        {openArtEstimate ? (
          <p className="bb-muted bb-particle-ai__status">
            {openArtEstimate.totalCredits} credits
            {openArtEstimate.estimates.length > 1 ? ` · ${openArtEstimate.estimates.length} images` : ''}
          </p>
        ) : null}
        {(openArtIncludeFlipbooks || flipbookPreviewUrl) ? (
          <ParticleOpenArtFlipbookTemplate
            kind="flipbook"
            columns={flipbookColumns}
            rows={flipbookRows}
            fps={flipbookFps}
            aspectRatio={openArtAspect}
            resolution={openArtResolution}
            previewUrl={flipbookPreviewUrl}
            previewSheet={flipbookPreviewSheet}
            disabled={genDisabled}
          />
        ) : null}
        {openArtIncludeEmitters && !openArtIncludeFlipbooks && !flipbookPreviewUrl ? (
          <ParticleOpenArtFlipbookTemplate
            kind="emitter"
            columns={OPENART_EMITTER_STILLS.columns}
            rows={OPENART_EMITTER_STILLS.rows}
            fps={OPENART_EMITTER_STILLS.fps}
            aspectRatio={openArtAspect}
            resolution={openArtResolution}
            previewUrl={emitterPreviewUrl}
            previewSheet={emitterPreviewSheet}
            disabled={genDisabled}
          />
        ) : null}
      </div>
      {status ? <p className="bb-muted bb-particle-ai__status">{status}</p> : null}
      </div>
    </Collapsible>
  );
}
