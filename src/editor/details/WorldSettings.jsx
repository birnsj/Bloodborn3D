import { useMemo } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { listByKind, ASSET_KINDS, isEnvironmentMapAsset } from '../../assets/AssetRegistry.js';
import { isLdrSkyImagePath } from '../../skybox/skyImage.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import {
  DEFAULT_WORLD_AMBIENT,
  DEFAULT_WORLD_SCENE,
  DEFAULT_WORLD_RENDERER,
  DEFAULT_WORLD_PLAY,
  WORLD_FOG_TYPES,
  WORLD_FOG_VOLUMETRIC_STEPS,
  WORLD_BACKGROUND_TYPES,
  WORLD_TONE_MAPPINGS,
  WORLD_SHADOW_MAP_TYPES,
  WORLD_OUTPUT_COLOR_SPACES,
} from '../../core/World.js';
import { SKY_OFFSET_EFFECTIVE_LIMIT_EU, SKYBOX_OFFSET_SAVE_LIMIT_EU } from '../../core/skyOffset.js';
import { SKY_FADE_MAX } from '../../core/skyZenithFade.js';
import { PostProcessingSettings } from '../postprocessing/PostProcessingSettings.jsx';
import { PlayCameraFields } from '../play/PlayCameraFields.jsx';
import { WorldSongFields } from './WorldSongFields.jsx';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { normalizeHex } from './detailsUtils.js';
import { WorldScrubNumber, WorldSliderNumber } from './scrubFields.jsx';
import { WorldFogNoiseFields } from './WorldFogNoiseFields.jsx';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import {
  buildWorldAiContext,
  buildWorldAiMessages,
  parseAndValidateWorldAi,
} from '../aiAuthoring/worldAiPrompt.js';
import { applyWorldAiPatch } from '../aiAuthoring/applyWorldAiPatch.js';

/** Practical slider span for fog near/far. The number box can still type a larger distance. */
const FOG_DISTANCE_SLIDER_MAX = 20000;

function WorldSliderField({
  label,
  helpId,
  ...slider
}) {
  return (
    <div className="bb-field bb-field--slider" {...(helpId ? helpProps(helpId) : {})}>
      <span className="bb-field__label">{label}</span>
      <WorldSliderNumber label={label} {...slider} />
    </div>
  );
}

export function WorldSettings() {
  const {
    world,
    gridSize,
    levelName,
    mode,
    revision,
    updateWorldAmbient,
    updateWorldScene,
    updateWorldRenderer,
    updateWorldPlay,
    commitWorldPlayGesture,
    executeCommand,
    runtimeRef,
  } = useEditor();
  const { registry, importTexture, updateTextureMeta, notify } = useAssetBrowser();
  const disabled = mode === 'play' || !world;
  // Touch revision so ambient field values refresh after scrub/type updates.
  void revision;
  const ambient = world?.ambient || DEFAULT_WORLD_AMBIENT;
  const scene = world?.scene || DEFAULT_WORLD_SCENE;
  const fog = scene.fog || DEFAULT_WORLD_SCENE.fog;
  const sky = scene.sky || DEFAULT_WORLD_SCENE.sky;
  const grounded = scene.groundedSkybox || DEFAULT_WORLD_SCENE.groundedSkybox;
  const renderer = world?.renderer || DEFAULT_WORLD_RENDERER;
  const play = world?.play || DEFAULT_WORLD_PLAY;
  const mapModeLabel = world?.mapMode === 'subtractive' ? 'Subtractive' : 'Additive';
  const envAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture).filter(isEnvironmentMapAsset),
    [registry],
  );
  const skyboxAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.skybox),
    [registry],
  );
  const songAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.audio)
      .map((entry) => toCatalogAsset(entry))
      .filter(Boolean)
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const mapModeHelp = world?.mapMode === 'subtractive'
    ? ' — World Solid is invisible substrate; subtract boxes carve rooms'
    : ' — place additive brushes to build';
  const worldSummary = buildWorldAiContext({ world, registry });

  return (
    <div>
      <CollapsibleGroup storagePrefixes={['world.']}>
      <AiAuthoringPanel
        domainId="world"
        storageKey="world.aiAuthoring"
        disabled={disabled}
        contextSnapshot={worldSummary}
        buildMessages={({ prompt, refine }) => buildWorldAiMessages({
          prompt,
          refine,
          worldSummary: buildWorldAiContext({ world, registry, prompt }),
        })}
        parseAndValidate={(raw, ctx) => parseAndValidateWorldAi(raw, {
          ...ctx,
          world,
          registry,
        })}
        onApply={(patch) => applyWorldAiPatch({
          world,
          patch,
          executeCommand,
          sceneView: runtimeRef?.current?.sceneView,
        })}
      />
      <Collapsible title="Play / Camera" storageKey="world.play" defaultOpen>
        <div {...tutorialProps('world.play')}>
          <p className="bb-muted">
            Level defaults. A Player Spawn with a Character uses that character&apos;s Play / Camera
            and pawn hierarchy instead.
          </p>
          <PlayCameraFields
            play={play}
            disabled={disabled}
            gridSize={gridSize}
            sliders
            onChange={(partial) => updateWorldPlay?.(partial)}
            onPreview={(partial, options) => updateWorldPlay?.(partial, { undoable: false, ...options })}
            onCommitGesture={(before, label) => commitWorldPlayGesture?.(before, label)}
          />
        </div>
      </Collapsible>
      <Collapsible title="Song" storageKey="world.song">
        <WorldSongFields
          play={play}
          songs={songAssets}
          disabled={disabled}
          onChange={(partial) => updateWorldPlay?.(partial, { label: 'Edit song' })}
        />
      </Collapsible>
      <Collapsible title="Level" storageKey="world.level">
        <p className="bb-muted">Name: {world?.name || '—'}</p>
        <p className="bb-muted">File: {levelName}</p>
        <p className="bb-muted" {...helpProps('file.newLevel')}>
          Map mode: {mapModeLabel}
          {mapModeHelp}
        </p>
        <p className="bb-muted">Actors: {world?.actors?.length ?? 0}</p>
        <p className="bb-muted">Schema: {world?.schemaVersion ?? '—'}</p>
      </Collapsible>
      <Collapsible title="Ambient Light" storageKey="world.ambient" defaultOpen>
        <p className="bb-muted" {...helpProps('world.ambient')}>
          Scene fill (AmbientLight + editor fills). With RoomEnvironment fallback, also scales IBL.
          Authored HDRI uses Environment intensity instead. Each intensity is a slider with the
          number, Undo, Copy, and Lock. Dragging previews live and records one Undo entry.
        </p>
        <label className="bb-field">
          <span className="bb-field__label">Color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(ambient.color)}
            onChange={(e) => updateWorldAmbient?.({ color: e.target.value }, { label: 'Edit ambient color' })}
          />
        </label>
        <WorldSliderField
          label="Edit intensity"
          kind="ambient"
          patch="intensity"
          fieldKey="ambient.intensity"
          step={0.05}
          min={0}
          max={4}
          disabled={disabled}
          value={ambient.intensity}
        />
        <WorldSliderField
          label="Play intensity"
          kind="ambient"
          patch="playIntensity"
          fieldKey="ambient.playIntensity"
          step={0.05}
          min={0}
          max={4}
          disabled={disabled}
          value={ambient.playIntensity}
        />
      </Collapsible>
      <Collapsible title="Scene Lighting" storageKey="world.scene" defaultOpen>
        <p className="bb-muted" {...helpProps('world.scene')}>
          Background, environment lighting, and sky (saved with the map).
        </p>
        <label className="bb-field" {...helpProps('world.scene.skybox')}>
          <span className="bb-field__label">Skybox</span>
          <AssetSelect
            disabled={disabled}
            value={scene.skyboxAssetId || ''}
            assets={skyboxAssets}
            leading={[
              { value: '', label: 'None (use the settings below)' },
              ...(scene.skyboxAssetId && !skyboxAssets.some((a) => a.id === scene.skyboxAssetId)
                ? [{ value: scene.skyboxAssetId, label: `${scene.skyboxAssetId} (missing)` }]
                : []),
            ]}
            onChange={(id) => updateWorldScene?.({ skyboxAssetId: id || null })}
          />
        </label>
        {scene.skyboxAssetId ? (
          <p className="bb-muted">
            The Skybox sets the background, environment map and exposure. Rotation yaws this
            level&apos;s sky. Objects offset raises or lowers sky-scene objects and clouds.
            Sky offset raises or lowers the image sky. The settings
            below are kept but not used while a Skybox is chosen.
          </p>
        ) : null}
        <WorldSliderField
          label="Rotation (°)"
          helpId="world.scene.skyboxRotation"
          patch="skyboxRotation"
          fieldKey="scene.skyboxRotation"
          step={1}
          min={-360}
          max={360}
          disabled={disabled}
          value={scene.skyboxRotation ?? 0}
        />
        <WorldSliderField
          label="Objects offset (eu)"
          helpId="world.scene.skyboxOffset"
          patch="skyboxOffset"
          fieldKey="scene.skyboxOffset"
          step={10}
          min={-2000}
          max={2000}
          numberMin={-SKYBOX_OFFSET_SAVE_LIMIT_EU}
          numberMax={SKYBOX_OFFSET_SAVE_LIMIT_EU}
          disabled={disabled}
          value={scene.skyboxOffset ?? 0}
        />
        <WorldSliderField
          label="Sky offset (eu)"
          helpId="world.scene.skyboxSkyOffset"
          patch="skyboxSkyOffset"
          fieldKey="scene.skyboxSkyOffset"
          step={10}
          min={-SKY_OFFSET_EFFECTIVE_LIMIT_EU}
          max={SKY_OFFSET_EFFECTIVE_LIMIT_EU}
          disabled={disabled}
          value={scene.skyboxSkyOffset ?? 0}
        />
        <WorldSliderField
          label="Top fade"
          helpId="world.scene.skyboxTopFade"
          patch="skyboxTopFade"
          fieldKey="scene.skyboxTopFade"
          step={0.01}
          min={0}
          max={SKY_FADE_MAX}
          disabled={disabled}
          value={scene.skyboxTopFade ?? DEFAULT_WORLD_SCENE.skyboxTopFade}
        />
        <WorldSliderField
          label="Bottom fade"
          helpId="world.scene.skyboxBottomFade"
          patch="skyboxBottomFade"
          fieldKey="scene.skyboxBottomFade"
          step={0.01}
          min={0}
          max={SKY_FADE_MAX}
          disabled={disabled}
          value={scene.skyboxBottomFade ?? DEFAULT_WORLD_SCENE.skyboxBottomFade}
        />
        <label className="bb-field" {...helpProps('world.scene.backgroundType')}>
          <span className="bb-field__label">Background mode</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={scene.backgroundType || 'color'}
            onChange={(e) => updateWorldScene?.({ backgroundType: e.target.value })}
          >
            {WORLD_BACKGROUND_TYPES.map((type) => (
              <option key={type} value={type}>
                {type === 'environment' ? 'Environment' : type === 'sky' ? 'Procedural sky' : 'Solid color'}
              </option>
            ))}
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Background color</span>
          <input
            className="bb-input"
            type="color"
            disabled={disabled}
            value={normalizeHex(scene.background)}
            onChange={(e) => updateWorldScene?.({ background: e.target.value })}
          />
        </label>
        <WorldSliderField
          label="Background intensity"
          patch="backgroundIntensity"
          fieldKey="scene.backgroundIntensity"
          step={0.05}
          min={0}
          max={4}
          disabled={disabled}
          value={scene.backgroundIntensity}
        />
        <WorldSliderField
          label="Background blurriness"
          patch="backgroundBlurriness"
          fieldKey="scene.backgroundBlurriness"
          step={0.05}
          min={0}
          max={1}
          disabled={disabled || scene.backgroundType === 'color' || scene.backgroundType === 'sky'}
          value={scene.backgroundBlurriness}
        />
        <p className="bb-muted">Blurriness applies when background is the environment map.</p>
        <p className="bb-muted" {...helpProps('world.scene.backgroundRotation')}>Background rotation (°)</p>
        {['x', 'y', 'z'].map((axis) => (
          <WorldSliderField
            key={axis}
            label={`Background ${axis.toUpperCase()}`}
            patch={(v) => ({ backgroundRotation: { [axis]: v } })}
            fieldKey={`scene.backgroundRotation.${axis}`}
            step={1}
            min={-360}
            max={360}
            sliderMax={360}
            numberMax={null}
            disabled={disabled || scene.backgroundType === 'color' || scene.backgroundType === 'sky'}
            value={scene.backgroundRotation?.[axis] ?? 0}
          />
        ))}

        <p className="bb-muted" {...helpProps('world.scene.environment')}>
          Environment lighting (HDRI/EXR → PMREM). Empty uses RoomEnvironment studio fallback.
        </p>
        <label className="bb-field" {...helpProps('world.scene.environment')}>
          <span className="bb-field__label">Environment map</span>
          <AssetSelect
            disabled={disabled}
            value={scene.environmentAssetId || ''}
            assets={envAssets}
            leading={[{ value: '', label: 'RoomEnvironment (default)' }]}
            labelFor={(asset) => `${asset.name} (${asset.meta?.format || 'hdr'})`}
            onChange={(id) => updateWorldScene?.({
              environmentAssetId: id || null,
            })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Import HDR / EXR / PNG / JPG</span>
          <input
            className="bb-input"
            type="file"
            accept=".hdr,.exr,.png,.jpg,.jpeg,image/vnd.radiance,image/x-exr,image/png,image/jpeg"
            disabled={disabled}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                // importTexture resolves to the asset itself (not { asset }).
                const asset = await importTexture?.(file);
                const id = asset?.id;
                // PNG/JPG are 8-bit, so they are not HDR/EXR and are not listed as environment maps
                // until flagged. Flag them here so the picker lists them.
                if (id && isLdrSkyImagePath(file.name)) {
                  await updateTextureMeta?.(id, { environmentMap: true });
                }
                if (id) updateWorldScene?.({ environmentAssetId: id });
              } catch (err) {
                notify?.(err.message || 'Environment map import failed');
              }
            }}
          />
        </label>
        <WorldSliderField
          label="Environment intensity"
          helpId="world.scene.environmentIntensity"
          patch="environmentIntensity"
          fieldKey="scene.environmentIntensity"
          step={0.05}
          min={0}
          max={8}
          disabled={disabled || !scene.environmentAssetId}
          value={scene.environmentIntensity}
        />
        <p className="bb-muted" {...helpProps('world.scene.environmentRotation')}>Environment rotation (°)</p>
        {['x', 'y', 'z'].map((axis) => (
          <WorldSliderField
            key={axis}
            label={`Environment ${axis.toUpperCase()}`}
            patch={(v) => ({ environmentRotation: { [axis]: v } })}
            fieldKey={`scene.environmentRotation.${axis}`}
            step={1}
            min={-360}
            max={360}
            sliderMax={360}
            numberMax={null}
            disabled={disabled || !scene.environmentAssetId}
            value={scene.environmentRotation?.[axis] ?? 0}
          />
        ))}
        <label className="bb-field" {...helpProps('world.scene.lightProbe')}>
          <span className="bb-field__label">Light probe</span>
          <input
            type="checkbox"
            disabled={disabled || !scene.environmentAssetId}
            checked={Boolean(scene.lightProbeEnabled)}
            onChange={(e) => updateWorldScene?.({ lightProbeEnabled: e.target.checked })}
          />
        </label>
        {scene.lightProbeEnabled && (
          <WorldSliderField
            label="Probe intensity"
            patch="lightProbeIntensity"
            fieldKey="scene.lightProbeIntensity"
            step={0.05}
            min={0}
            max={8}
            disabled={disabled}
            value={scene.lightProbeIntensity}
          />
        )}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={disabled}
          onClick={() => updateWorldScene?.({
            skyboxAssetId: null,
            skyboxRotation: DEFAULT_WORLD_SCENE.skyboxRotation,
            skyboxOffset: DEFAULT_WORLD_SCENE.skyboxOffset,
            skyboxSkyOffset: DEFAULT_WORLD_SCENE.skyboxSkyOffset,
            skyboxTopFade: DEFAULT_WORLD_SCENE.skyboxTopFade,
            skyboxBottomFade: DEFAULT_WORLD_SCENE.skyboxBottomFade,
            environmentAssetId: null,
            environmentIntensity: DEFAULT_WORLD_SCENE.environmentIntensity,
            environmentRotation: { ...DEFAULT_WORLD_SCENE.environmentRotation },
            lightProbeEnabled: false,
            lightProbeIntensity: DEFAULT_WORLD_SCENE.lightProbeIntensity,
            backgroundType: 'color',
            backgroundRotation: { ...DEFAULT_WORLD_SCENE.backgroundRotation },
            groundedSkybox: { ...DEFAULT_WORLD_SCENE.groundedSkybox },
            sky: { ...DEFAULT_WORLD_SCENE.sky },
          }, { label: 'Reset environment' })}
          {...helpProps('world.scene.clearEnvironment')}
        >
          Reset environment
        </button>

        <p className="bb-muted" {...helpProps('world.scene.sky')}>
          Procedural sky (Preetham). Set Background mode to Procedural sky to use it as the backdrop.
        </p>
        {scene.backgroundType === 'sky' && (
          <>
            <WorldSliderField
              label="Turbidity"
              patch={(v) => ({ sky: { turbidity: v } })}
              fieldKey="scene.sky.turbidity"
              step={0.1}
              min={0}
              max={20}
              disabled={disabled}
              value={sky.turbidity}
            />
            <WorldSliderField
              label="Rayleigh"
              patch={(v) => ({ sky: { rayleigh: v } })}
              fieldKey="scene.sky.rayleigh"
              step={0.05}
              min={0}
              max={4}
              disabled={disabled}
              value={sky.rayleigh}
            />
            <WorldSliderField
              label="Mie coefficient"
              patch={(v) => ({ sky: { mieCoefficient: v } })}
              fieldKey="scene.sky.mieCoefficient"
              step={0.001}
              min={0}
              max={0.1}
              disabled={disabled}
              value={sky.mieCoefficient}
            />
            <WorldSliderField
              label="Mie directional G"
              patch={(v) => ({ sky: { mieDirectionalG: v } })}
              fieldKey="scene.sky.mieDirectionalG"
              step={0.01}
              min={0}
              max={1}
              disabled={disabled}
              value={sky.mieDirectionalG}
            />
            <WorldSliderField
              label="Sun elevation (°)"
              patch={(v) => ({ sky: { elevation: v } })}
              fieldKey="scene.sky.elevation"
              step={0.5}
              min={-90}
              max={90}
              disabled={disabled}
              value={sky.elevation}
            />
            <WorldSliderField
              label="Sun azimuth (°)"
              patch={(v) => ({ sky: { azimuth: v } })}
              fieldKey="scene.sky.azimuth"
              step={1}
              min={-360}
              max={360}
              disabled={disabled}
              value={sky.azimuth}
            />
            <label className="bb-field">
              <span className="bb-field__label">Scale</span>
              <WorldScrubNumber
                patch={(v) => ({ sky: { scale: v } })}
                label="Edit sky scale"
                step={1000}
                min={10}
                max={10000000}
                disabled={disabled}
                value={sky.scale}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Horizon color</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={normalizeHex(sky.horizonColor)}
                onChange={(e) => updateWorldScene?.({ sky: { horizonColor: e.target.value } }, { label: 'Edit sky horizon color' })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Zenith color</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={normalizeHex(sky.zenithColor)}
                onChange={(e) => updateWorldScene?.({ sky: { zenithColor: e.target.value } }, { label: 'Edit sky zenith color' })}
              />
            </label>
            <WorldSliderField
              label="Tint strength"
              patch={(v) => ({ sky: { tintStrength: v } })}
              fieldKey="scene.sky.tintStrength"
              step={0.05}
              min={0}
              max={1}
              disabled={disabled}
              value={sky.tintStrength}
            />
            <WorldSliderField
              label="Sun size"
              patch={(v) => ({ sky: { sunSize: v } })}
              fieldKey="scene.sky.sunSize"
              step={0.1}
              min={0.1}
              max={10}
              disabled={disabled}
              value={sky.sunSize}
            />
          </>
        )}

        <label className="bb-field" {...helpProps('world.scene.groundedSkybox')}>
          <span className="bb-field__label">Grounded skybox</span>
          <input
            type="checkbox"
            disabled={disabled || !scene.environmentAssetId}
            checked={Boolean(grounded.enabled)}
            onChange={(e) => updateWorldScene?.({
              groundedSkybox: { enabled: e.target.checked },
            })}
          />
        </label>
        {grounded.enabled && (
          <>
            <WorldSliderField
              label="Height (m)"
              patch={(v) => ({ groundedSkybox: { height: v } })}
              fieldKey="scene.grounded.height"
              step={0.5}
              min={0.1}
              max={500}
              disabled={disabled}
              value={grounded.height}
            />
            <WorldSliderField
              label="Radius (m)"
              patch={(v) => ({ groundedSkybox: { radius: v } })}
              fieldKey="scene.grounded.radius"
              step={1}
              min={1}
              max={5000}
              disabled={disabled}
              value={grounded.radius}
            />
          </>
        )}
      </Collapsible>
      <Collapsible title="Fog" storageKey="world.fog" defaultOpen>
        <p className="bb-muted" {...helpProps('world.fog')}>
          Distance fog and moving atmosphere (saved with the map).
        </p>
        <label className="bb-field">
          <span className="bb-field__label">Fog</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={fog.type !== 'none'}
            onChange={(e) => updateWorldScene?.({
              fog: { type: e.target.checked ? (fog.type !== 'none' ? fog.type : 'linear') : 'none' },
            })}
          />
        </label>
        {fog.type !== 'none' && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Fog type</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={fog.type}
                onChange={(e) => updateWorldScene?.({ fog: { type: e.target.value } })}
              >
                {WORLD_FOG_TYPES.filter((type) => type !== 'none').map((type) => (
                  <option key={type} value={type}>
                    {type === 'exp2' ? 'Exp2' : 'Linear'}
                  </option>
                ))}
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Fog color</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={normalizeHex(fog.color)}
                onChange={(e) => updateWorldScene?.({ fog: { color: e.target.value } })}
              />
            </label>
            {fog.type === 'linear' && (
              <>
                <WorldSliderField
                  label="Fog near (eu)"
                  patch={(v) => ({ fog: { near: v } })}
                  fieldKey="scene.fog.near"
                  step={25}
                  min={0}
                  sliderMax={Math.max(FOG_DISTANCE_SLIDER_MAX, fog.near)}
                  numberMax={null}
                  disabled={disabled}
                  value={fog.near}
                />
                <WorldSliderField
                  label="Fog far (eu)"
                  patch={(v) => ({ fog: { far: v } })}
                  fieldKey="scene.fog.far"
                  step={25}
                  min={0}
                  sliderMax={Math.max(FOG_DISTANCE_SLIDER_MAX, fog.far)}
                  numberMax={null}
                  disabled={disabled}
                  value={fog.far}
                />
                <p className="bb-muted">100 editor units = 1 meter. Defaults (~1–15 m) suit interiors.</p>
              </>
            )}
            {fog.type === 'exp2' && (
              <WorldSliderField
                label="Fog density"
                patch={(v) => ({ fog: { density: v } })}
                fieldKey="scene.fog.density"
                step={0.001}
                min={0}
                max={1}
                disabled={disabled}
                value={fog.density}
              />
            )}
            <label className="bb-field">
              <span className="bb-field__label">Drift</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(fog.drift)}
                onChange={(e) => updateWorldScene?.({ fog: { drift: e.target.checked } })}
              />
            </label>
            {fog.drift && (
              <>
                <WorldSliderField
                  label="Drift speed"
                  patch={(v) => ({ fog: { driftSpeed: v } })}
                  fieldKey="scene.fog.driftSpeed"
                  step={0.01}
                  min={0}
                  max={2}
                  disabled={disabled}
                  value={fog.driftSpeed}
                />
                <WorldSliderField
                  label="Drift amount"
                  patch={(v) => ({ fog: { driftAmount: v } })}
                  fieldKey="scene.fog.driftAmount"
                  step={0.01}
                  min={0}
                  max={1}
                  disabled={disabled}
                  value={fog.driftAmount}
                />
                <p className="bb-muted">Slow breathe on fog depth/density.</p>
              </>
            )}
            <p className="bb-muted" {...helpProps('world.scene.atmosphere')}>
              Moving atmosphere (perspective / Play only; hidden in ortho).
            </p>
            <label className="bb-field" {...helpProps('world.scene.mist')}>
              <span className="bb-field__label">Mist</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(fog.mist)}
                onChange={(e) => updateWorldScene?.({ fog: { mist: e.target.checked } })}
              />
            </label>
            {fog.mist && (
              <>
                <WorldSliderField
                  label="Mist count"
                  patch={(v) => ({ fog: { mistCount: v } })}
                  fieldKey="scene.fog.mistCount"
                  step={50}
                  min={0}
                  max={4000}
                  disabled={disabled}
                  value={fog.mistCount}
                />
                <WorldSliderField
                  label="Mist speed"
                  patch={(v) => ({ fog: { mistSpeed: v } })}
                  fieldKey="scene.fog.mistSpeed"
                  step={0.01}
                  min={0}
                  max={2}
                  disabled={disabled}
                  value={fog.mistSpeed}
                />
                <WorldSliderField
                  label="Mist opacity"
                  patch={(v) => ({ fog: { mistOpacity: v } })}
                  fieldKey="scene.fog.mistOpacity"
                  step={0.01}
                  min={0}
                  max={1}
                  disabled={disabled}
                  value={fog.mistOpacity}
                />
                <WorldSliderField
                  label="Mist size (m)"
                  patch={(v) => ({ fog: { mistSize: v } })}
                  fieldKey="scene.fog.mistSize"
                  step={0.05}
                  min={0.05}
                  max={4}
                  disabled={disabled}
                  value={fog.mistSize}
                />
              </>
            )}
            <label className="bb-field" {...helpProps('world.scene.noise')}>
              <span className="bb-field__label">Noise</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(fog.noise)}
                onChange={(e) => updateWorldScene?.({ fog: { noise: e.target.checked } })}
              />
            </label>
            {fog.noise && <WorldFogNoiseFields fog={fog} disabled={disabled} />}
            <label className="bb-field" {...helpProps('world.scene.volumetric')}>
              <span className="bb-field__label">Volumetric</span>
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(fog.volumetric)}
                onChange={(e) => updateWorldScene?.({ fog: { volumetric: e.target.checked } })}
              />
            </label>
            {fog.volumetric && (
              <>
                <WorldSliderField
                  label="Volume density"
                  patch={(v) => ({ fog: { volumetricDensity: v } })}
                  fieldKey="scene.fog.volumetricDensity"
                  step={0.01}
                  min={0}
                  max={2}
                  disabled={disabled}
                  value={fog.volumetricDensity}
                />
                <WorldSliderField
                  label="Volume extent (m)"
                  patch={(v) => ({ fog: { volumetricExtent: v } })}
                  fieldKey="scene.fog.volumetricExtent"
                  step={0.5}
                  min={1}
                  max={80}
                  disabled={disabled}
                  value={fog.volumetricExtent}
                />
                <label className="bb-field">
                  <span className="bb-field__label">Volume steps</span>
                  <select
                    className="bb-select"
                    disabled={disabled}
                    value={fog.volumetricSteps}
                    onChange={(e) => updateWorldScene?.({
                      fog: { volumetricSteps: Number(e.target.value) },
                    })}
                  >
                    {WORLD_FOG_VOLUMETRIC_STEPS.map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <p className="bb-muted">Higher steps look denser but cost more GPU. Light shafts use the same Volume Steps.</p>
                <label className="bb-field" {...helpProps('world.scene.volumetricLight')}>
                  <span className="bb-field__label">Light shafts</span>
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={Boolean(fog.volumetricLight)}
                    onChange={(e) => updateWorldScene?.({ fog: { volumetricLight: e.target.checked } })}
                  />
                </label>
                {fog.volumetricLight && (
                  <WorldSliderField
                    label="Shaft intensity"
                    helpId="world.scene.volumetricLightIntensity"
                    patch={(v) => ({ fog: { volumetricLightIntensity: v } })}
                    fieldKey="scene.fog.volumetricLightIntensity"
                    step={0.01}
                    min={0}
                    max={4}
                    disabled={disabled}
                    value={fog.volumetricLightIntensity}
                  />
                )}
              </>
            )}
          </>
        )}
      </Collapsible>
      <Collapsible title="Renderer" storageKey="world.renderer" defaultOpen>
        <p className="bb-muted" {...helpProps('world.renderer')}>
          Tone mapping, exposure, shadows, and output color space. This is the single owner of tone
          mapping and exposure: post-processing applies the same values when it is composing.
        </p>
        <label className="bb-field">
          <span className="bb-field__label">Tone mapping</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={renderer.toneMapping}
            onChange={(e) => updateWorldRenderer?.({ toneMapping: e.target.value })}
          >
            {WORLD_TONE_MAPPINGS.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <WorldSliderField
          label="Exposure"
          kind="renderer"
          patch="toneMappingExposure"
          fieldKey="renderer.exposure"
          step={0.05}
          min={0}
          max={4}
          disabled={disabled}
          value={renderer.toneMappingExposure}
        />
        <label className="bb-field" {...helpProps('world.renderer.outputColorSpace')}>
          <span className="bb-field__label">Output color space</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={renderer.outputColorSpace || 'srgb'}
            onChange={(e) => updateWorldRenderer?.({ outputColorSpace: e.target.value })}
          >
            {WORLD_OUTPUT_COLOR_SPACES.map((name) => (
              <option key={name} value={name}>
                {name === 'srgb-linear' ? 'Linear sRGB' : 'sRGB'}
              </option>
            ))}
          </select>
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Shadow map</span>
          <input
            type="checkbox"
            disabled={disabled}
            checked={Boolean(renderer.shadowMapEnabled)}
            onChange={(e) => updateWorldRenderer?.({ shadowMapEnabled: e.target.checked })}
          />
        </label>
        <label className="bb-field">
          <span className="bb-field__label">Shadow type</span>
          <select
            className="bb-select"
            disabled={disabled || !renderer.shadowMapEnabled}
            value={renderer.shadowMapType === 'PCFSoft' ? 'PCF' : renderer.shadowMapType}
            onChange={(e) => updateWorldRenderer?.({ shadowMapType: e.target.value })}
          >
            {WORLD_SHADOW_MAP_TYPES.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </label>
        <p className="bb-muted">PCF Soft was removed (Three r187 treats it as PCF).</p>
      </Collapsible>
      <PostProcessingSettings />
      <Collapsible title="Editor" storageKey="world.editor">
        <p className="bb-muted">Mode: {mode}</p>
        <p className="bb-muted">Grid: {gridSize} editor units</p>
        <p className="bb-muted">100 editor units = 1 meter</p>
      </Collapsible>
      </CollapsibleGroup>
    </div>
  );
}
