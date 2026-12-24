import { useMemo, useRef } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { SettingSliderNumber } from './worldSettingSlider.jsx';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { canAddSkyboxActor } from '../../rules/skyboxActorRule.js';
import { getStructuralComponent, listSurfaceIdsForComponent } from '../../geometry/surfaces.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import {
  ENVIRONMENT_TYPES,
  ENV_RT_RESOLUTIONS,
  DEFAULT_REFLECTION_PROBE_UPDATE_MODE,
  environmentAuthorableSnapshot,
} from '../../components/EnvironmentComponent.js';
import { recaptureReflectionProbes } from '../../runtime/createThreeEnvironment.js';

export function EnvSliderNumber({
  environment,
  field,
  map,
  label = 'Edit environment',
  fieldKey,
  value,
  disabled,
  step,
  min,
  max,
  numberMax,
}) {
  const { updateSelectedEnvironment, commitEnvironmentGesture } = useEditor();
  const beforeRef = useRef(null);
  const write = (next, options) => {
    const partial = typeof map === 'function' ? map(next) : { [field]: next };
    updateSelectedEnvironment(partial, options);
  };
  return (
    <SettingSliderNumber
      fieldKey={fieldKey || `env.${field || label}`}
      label={label}
      value={Number.isFinite(value) ? value : 0}
      disabled={disabled}
      step={step}
      min={min}
      max={max}
      numberMin={min}
      numberMax={numberMax}
      onBegin={() => {
        if (!environment || beforeRef.current) return;
        beforeRef.current = environmentAuthorableSnapshot(environment);
      }}
      onLive={(next) => write(next, { undoable: false })}
      onCommit={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before) commitEnvironmentGesture?.(before, label);
      }}
      onCancel={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (!before) return;
        updateSelectedEnvironment(before, { undoable: false });
      }}
      onUndo={(previous) => write(previous, { label: `Undo ${label}` })}
    />
  );
}

export function EnvScrubNumber({
  environment,
  field,
  map,
  label = 'Edit environment',
  value,
  disabled,
  step,
  min,
  max,
}) {
  const { updateSelectedEnvironment, commitEnvironmentGesture } = useEditor();
  const beforeRef = useRef(null);
  return (
    <ScrubNumberInput
      className="bb-input"
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      value={Number.isFinite(value) ? value : 0}
      onGestureStart={() => {
        if (!environment || beforeRef.current) return;
        beforeRef.current = environmentAuthorableSnapshot(environment);
      }}
      onChange={(v) => {
        const partial = typeof map === 'function' ? map(v) : { [field]: v };
        updateSelectedEnvironment(partial, { undoable: false });
      }}
      onCommit={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (before) commitEnvironmentGesture?.(before, label);
      }}
      onCancel={() => {
        const before = beforeRef.current;
        beforeRef.current = null;
        if (!before) return;
        updateSelectedEnvironment(before, { undoable: false });
      }}
    />
  );
}

export function EnvironmentDetailsSection({
  environment,
  actorId,
  disabled,
  world,
  updateSelectedEnvironment,
}) {
  const { registry } = useAssetBrowser();
  const { allowSkyboxActor, runtimeRef } = useEditor();
  const textures = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture),
    [registry],
  );
  const skyboxAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.skybox),
    [registry],
  );
  const actors = world?.actors || [];
  const type = environment.envType || 'water2';
  const isWater = type === 'water' || type === 'water2';
  const isMirror = type === 'reflector' || type === 'refractor';
  const isDecal = type === 'decal';
  const isSprite = type === 'sprite';
  const isSky = type === 'sky';
  const isSkybox = type === 'skybox';
  const isReflectionProbe = type === 'reflectionProbe';
  const isPlanarReflector = type === 'planarReflector';
  const planarTarget = isPlanarReflector
    ? actors.find((a) => a.id === environment.targetActorId) || null
    : null;
  const planarSurfaceIds = planarTarget
    ? listSurfaceIdsForComponent(getStructuralComponent(planarTarget))
    : [];
  // Only one Skybox actor per level; another actor cannot become one while it exists.
  // A sky scene editor never allows a Skybox actor (allowSkyboxActor is false there).
  const skyboxTaken = !isSkybox && (!allowSkyboxActor || !canAddSkyboxActor(world));

  return (
    <Collapsible title="Environment" storageKey="details.environment" defaultOpen>
      <div {...tutorialProps('details.environment')}>
        <label className="bb-field">
          <span className="bb-field__label">Type</span>
          <select
            className="bb-select"
            disabled={disabled}
            value={type}
            onChange={(e) => updateSelectedEnvironment({ envType: e.target.value })}
          >
            {ENVIRONMENT_TYPES.map((t) => (
              <option key={t} value={t} disabled={t === 'skybox' && skyboxTaken}>{t}</option>
            ))}
          </select>
        </label>
        {!isReflectionProbe && !isPlanarReflector && (
          <label className="bb-field">
            <span className="bb-field__label">Color / tint</span>
            <input
              className="bb-input"
              type="color"
              disabled={disabled}
              value={environment.color || '#ffffff'}
              onChange={(e) => updateSelectedEnvironment({ color: e.target.value })}
            />
          </label>
        )}
        {!isSky && !isSkybox && !isReflectionProbe && !isPlanarReflector && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Width</span>
              <EnvScrubNumber environment={environment} field="width" label="Edit env width" min={1} step={10} disabled={disabled} value={environment.width} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Height</span>
              <EnvScrubNumber environment={environment} field="height" label="Edit env height" min={1} step={10} disabled={disabled} value={environment.height} />
            </label>
          </>
        )}
        {isPlanarReflector && (
          <>
            <p className="bb-muted">
              Blends a live reflection over the bound surface. No material flag is involved: the
              surface keeps its material and this actor adds the reflection.
              {environment.migrated ? ' Converted from a legacy Reflective material.' : ''}
            </p>
            <label className="bb-field bb-field--check" {...helpProps('details.environment.planarReflector')}>
              <input
                type="checkbox"
                disabled={disabled}
                checked={environment.planarEnabled !== false}
                onChange={(e) => updateSelectedEnvironment({ planarEnabled: e.target.checked })}
              />
              <span>Enabled</span>
            </label>
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Target actor</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.targetActorId || ''}
                onChange={(e) => updateSelectedEnvironment({
                  targetActorId: e.target.value || null,
                  surfaceId: null,
                })}
              >
                <option value="">—</option>
                {actors.filter((a) => a.id && getStructuralComponent(a)).map((a) => (
                  <option key={a.id} value={a.id}>{a.name || a.id}</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Surface</span>
              <select
                className="bb-select"
                disabled={disabled || !planarTarget}
                value={environment.surfaceId || ''}
                onChange={(e) => updateSelectedEnvironment({ surfaceId: e.target.value || null })}
              >
                <option value="">Largest upward face</option>
                {environment.surfaceId && !planarSurfaceIds.includes(environment.surfaceId) ? (
                  <option value={environment.surfaceId}>{environment.surfaceId}</option>
                ) : null}
                {planarSurfaceIds.map((id) => (
                  <option key={id} value={id}>{id}</option>
                ))}
              </select>
            </label>
            <div className="bb-field bb-field--slider" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Mix</span>
              <EnvSliderNumber
                environment={environment}
                field="planarMix"
                label="Edit planar reflector mix"
                fieldKey="env.planarMix"
                min={0}
                max={1}
                step={0.01}
                disabled={disabled}
                value={environment.planarMix}
              />
            </div>
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Resolution</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={String(environment.planarResolutionScale)}
                onChange={(e) => updateSelectedEnvironment({ planarResolutionScale: Number(e.target.value) })}
              >
                {[1, 0.75, 0.5, 0.25].map((s) => (
                  <option key={s} value={String(s)}>{Math.round(s * 100)}%</option>
                ))}
              </select>
            </label>
            <div className="bb-field bb-field--slider" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Update every N frames</span>
              <EnvSliderNumber
                environment={environment}
                field="planarUpdateInterval"
                label="Edit planar update interval"
                fieldKey="env.planarUpdateInterval"
                min={1}
                max={16}
                step={1}
                disabled={disabled}
                value={environment.planarUpdateInterval}
              />
            </div>
            <div className="bb-field bb-field--slider" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Cull distance (0 = off)</span>
              <EnvSliderNumber
                environment={environment}
                field="planarCullDistance"
                label="Edit planar cull distance"
                fieldKey="env.planarCullDistance"
                min={0}
                max={Math.max(4000, Number(environment.planarCullDistance) || 0)}
                numberMax={null}
                step={50}
                disabled={disabled}
                value={environment.planarCullDistance}
              />
            </div>
          </>
        )}
        {isReflectionProbe && (
          <>
            <p className="bb-muted">
              Chrome sphere that captures a local cube map. Materials inside the
              influence radius use this capture for IBL. It captures once; press Recapture after
              changing the room. Moving characters on floors need World
              Settings → Post Processing → SSR (glossy surfaces), not this probe.
            </p>
            <div className="bb-field bb-field--slider" {...helpProps('details.environment.reflectionProbe')}>
              <span className="bb-field__label">Influence radius</span>
              <EnvSliderNumber
                environment={environment}
                field="influenceRadius"
                label="Edit probe influence radius"
                fieldKey="env.influenceRadius"
                min={1}
                max={Math.max(2000, Number(environment.influenceRadius) || 1)}
                numberMax={null}
                step={10}
                disabled={disabled}
                value={environment.influenceRadius}
              />
            </div>
            <label className="bb-field" {...helpProps('details.environment.reflectionProbe')}>
              <span className="bb-field__label">Resolution</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.textureResolution}
                onChange={(e) => updateSelectedEnvironment({ textureResolution: Number(e.target.value) })}
              >
                {ENV_RT_RESOLUTIONS.filter((n) => n <= 512).map((n) => (
                  <option key={n} value={n}>{n}px</option>
                ))}
              </select>
            </label>
            <label className="bb-field" {...helpProps('details.environment.reflectionProbe')}>
              <span className="bb-field__label">Update mode</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.updateMode || DEFAULT_REFLECTION_PROBE_UPDATE_MODE}
                onChange={(e) => updateSelectedEnvironment({ updateMode: e.target.value })}
              >
                <option value="once">Once (capture, then Recapture)</option>
                <option value="realtime">Realtime (costly)</option>
              </select>
            </label>
            {(environment.updateMode || DEFAULT_REFLECTION_PROBE_UPDATE_MODE) === 'once' && (
              <button
                type="button"
                className="bb-btn"
                disabled={!actorId}
                {...helpProps('details.environment.reflectionProbe')}
                onClick={() => {
                  const scene = runtimeRef?.current?.sceneView?.scene;
                  recaptureReflectionProbes(scene, actorId);
                }}
              >
                Recapture
              </button>
            )}
          </>
        )}
        {(isWater || isMirror) && (
          <label className="bb-field">
            <span className="bb-field__label">RT resolution</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={environment.textureResolution}
              onChange={(e) => updateSelectedEnvironment({ textureResolution: Number(e.target.value) })}
            >
              {ENV_RT_RESOLUTIONS.map((n) => (
                <option key={n} value={n}>{n}px</option>
              ))}
            </select>
          </label>
        )}
        {(isWater || isMirror) && (
          <label className="bb-field">
            <span className="bb-field__label">Quality</span>
            <select
              className="bb-select"
              disabled={disabled}
              value={environment.quality || 'medium'}
              onChange={(e) => updateSelectedEnvironment({ quality: e.target.value })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
        )}
        {isWater && (
          <>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Flow speed</span>
              <EnvSliderNumber environment={environment} field="flowSpeed" label="Edit flow speed" fieldKey="env.flowSpeed" min={0} max={Math.max(0.5, Number(environment.flowSpeed) || 0)} numberMax={null} step={0.005} disabled={disabled} value={environment.flowSpeed} />
            </div>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Reflectivity</span>
              <EnvSliderNumber environment={environment} field="reflectivity" label="Edit reflectivity" fieldKey="env.reflectivity" min={0} max={1} step={0.01} disabled={disabled} value={environment.reflectivity} />
            </div>
            {type === 'water' && (
              <div className="bb-field bb-field--slider">
                <span className="bb-field__label">Distortion</span>
                <EnvSliderNumber environment={environment} field="distortionScale" label="Edit distortion" fieldKey="env.distortionScale" min={0} max={Math.max(8, Number(environment.distortionScale) || 0)} numberMax={null} step={0.1} disabled={disabled} value={environment.distortionScale} />
              </div>
            )}
            <label className="bb-field">
              <span className="bb-field__label">Normal map A</span>
              <AssetSelect
                disabled={disabled}
                value={environment.normalMap0Id || ''}
                assets={textures}
                leading={[{ value: '', label: '—' }]}
                onChange={(id) => updateSelectedEnvironment({ normalMap0Id: id || null })}
              />
            </label>
          </>
        )}
        {isDecal && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Target actor</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.targetActorId || ''}
                onChange={(e) => updateSelectedEnvironment({ targetActorId: e.target.value || null })}
              >
                <option value="">—</option>
                {actors.filter((a) => a.id).map((a) => (
                  <option key={a.id} value={a.id}>{a.name || a.id}</option>
                ))}
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Map</span>
              <AssetSelect
                disabled={disabled}
                value={environment.mapId || ''}
                assets={textures}
                leading={[{ value: '', label: '—' }]}
                onChange={(id) => updateSelectedEnvironment({ mapId: id || null })}
              />
            </label>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Opacity</span>
              <EnvSliderNumber environment={environment} field="opacity" label="Edit decal opacity" fieldKey="env.decalOpacity" min={0} max={1} step={0.05} disabled={disabled} value={environment.opacity} />
            </div>
          </>
        )}
        {isSprite && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Texture</span>
              <AssetSelect
                disabled={disabled}
                value={environment.mapId || ''}
                assets={textures}
                leading={[{ value: '', label: '—' }]}
                onChange={(id) => updateSelectedEnvironment({ mapId: id || null })}
              />
            </label>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Opacity</span>
              <EnvSliderNumber environment={environment} field="opacity" label="Edit sprite opacity" fieldKey="env.spriteOpacity" min={0} max={1} step={0.05} disabled={disabled} value={environment.opacity} />
            </div>
            <label className="bb-field bb-field--check">
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(environment.sizeAttenuation)}
                onChange={(e) => updateSelectedEnvironment({ sizeAttenuation: e.target.checked })}
              />
              <span>Size attenuation</span>
            </label>
            <label className="bb-field bb-field--check">
              <input
                type="checkbox"
                disabled={disabled}
                checked={Boolean(environment.fog)}
                onChange={(e) => updateSelectedEnvironment({ fog: e.target.checked })}
              />
              <span>Fog</span>
            </label>
          </>
        )}
        {isSkybox && (
          <>
            <p className="bb-muted">
              Sets this level&apos;s sky. Overrides the World Settings skybox while present.
            </p>
            <label className="bb-field">
              <span className="bb-field__label">Skybox asset</span>
              <AssetSelect
                disabled={disabled}
                value={environment.skyboxAssetId || ''}
                assets={skyboxAssets}
                leading={[
                  { value: '', label: 'None' },
                  ...(environment.skyboxAssetId && !skyboxAssets.some((a) => a.id === environment.skyboxAssetId)
                    ? [{ value: environment.skyboxAssetId, label: `${environment.skyboxAssetId} (missing)` }]
                    : []),
                ]}
                onChange={(id) => updateSelectedEnvironment({ skyboxAssetId: id || null })}
              />
            </label>
          </>
        )}
        {isSky && (
          <>
            <p className="bb-muted" {...helpProps('details.environment.sky')}>
              Placeable Sky overrides World Settings procedural sky while present. Authored world.scene.sky is preserved.
            </p>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Turbidity</span>
              <EnvSliderNumber environment={environment} field="turbidity" label="Edit sky turbidity" fieldKey="env.turbidity" min={0} max={20} step={0.1} disabled={disabled} value={environment.turbidity} />
            </div>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Rayleigh</span>
              <EnvSliderNumber environment={environment} field="rayleigh" label="Edit sky rayleigh" fieldKey="env.rayleigh" min={0} max={4} step={0.1} disabled={disabled} value={environment.rayleigh} />
            </div>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Elevation</span>
              <EnvSliderNumber environment={environment} field="elevation" label="Edit sky elevation" fieldKey="env.elevation" min={-90} max={90} step={0.5} disabled={disabled} value={environment.elevation} />
            </div>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Azimuth</span>
              <EnvSliderNumber environment={environment} field="azimuth" label="Edit sky azimuth" fieldKey="env.azimuth" min={-360} max={360} step={1} disabled={disabled} value={environment.azimuth} />
            </div>
            <label className="bb-field">
              <span className="bb-field__label">Scale</span>
              <EnvScrubNumber environment={environment} field="skyScale" label="Edit sky scale" min={10} max={10000000} step={1000} disabled={disabled} value={environment.skyScale} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Horizon color</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={environment.horizonColor || '#ffffff'}
                onChange={(e) => updateSelectedEnvironment({ horizonColor: e.target.value })}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Zenith color</span>
              <input
                className="bb-input"
                type="color"
                disabled={disabled}
                value={environment.zenithColor || '#ffffff'}
                onChange={(e) => updateSelectedEnvironment({ zenithColor: e.target.value })}
              />
            </label>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Tint strength</span>
              <EnvSliderNumber environment={environment} field="tintStrength" label="Edit sky tint strength" fieldKey="env.tintStrength" min={0} max={1} step={0.05} disabled={disabled} value={environment.tintStrength} />
            </div>
            <div className="bb-field bb-field--slider">
              <span className="bb-field__label">Sun size</span>
              <EnvSliderNumber environment={environment} field="sunSize" label="Edit sky sun size" fieldKey="env.sunSize" min={0.1} max={10} step={0.1} disabled={disabled} value={environment.sunSize} />
            </div>
          </>
        )}
      </div>
    </Collapsible>
  );
}
