import { useMemo, useRef } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { listByKind, ASSET_KINDS } from '../../assets/AssetRegistry.js';
import { canAddSkyboxActor } from '../../rules/skyboxActorRule.js';
import { getStructuralComponent, listSurfaceIdsForComponent } from '../../geometry/surfaces.js';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  ENVIRONMENT_TYPES,
  ENV_RT_RESOLUTIONS,
  DEFAULT_REFLECTION_PROBE_UPDATE_MODE,
  environmentAuthorableSnapshot,
} from '../../components/EnvironmentComponent.js';
import { recaptureReflectionProbes } from '../../runtime/createThreeEnvironment.js';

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
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Mix</span>
              <EnvScrubNumber
                environment={environment}
                field="planarMix"
                label="Edit planar reflector mix"
                min={0}
                max={1}
                step={0.01}
                disabled={disabled}
                value={environment.planarMix}
              />
            </label>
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
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Update every N frames</span>
              <EnvScrubNumber
                environment={environment}
                field="planarUpdateInterval"
                label="Edit planar update interval"
                min={1}
                max={16}
                step={1}
                disabled={disabled}
                value={environment.planarUpdateInterval}
              />
            </label>
            <label className="bb-field" {...helpProps('details.environment.planarReflector')}>
              <span className="bb-field__label">Cull distance (0 = off)</span>
              <EnvScrubNumber
                environment={environment}
                field="planarCullDistance"
                label="Edit planar cull distance"
                min={0}
                step={50}
                disabled={disabled}
                value={environment.planarCullDistance}
              />
            </label>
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
            <label className="bb-field" {...helpProps('details.environment.reflectionProbe')}>
              <span className="bb-field__label">Influence radius</span>
              <EnvScrubNumber
                environment={environment}
                field="influenceRadius"
                label="Edit probe influence radius"
                min={1}
                step={10}
                disabled={disabled}
                value={environment.influenceRadius}
              />
            </label>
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
            <label className="bb-field">
              <span className="bb-field__label">Flow speed</span>
              <EnvScrubNumber environment={environment} field="flowSpeed" label="Edit flow speed" min={0} step={0.005} disabled={disabled} value={environment.flowSpeed} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Reflectivity</span>
              <EnvScrubNumber environment={environment} field="reflectivity" label="Edit reflectivity" min={0} max={1} step={0.01} disabled={disabled} value={environment.reflectivity} />
            </label>
            {type === 'water' && (
              <label className="bb-field">
                <span className="bb-field__label">Distortion</span>
                <EnvScrubNumber environment={environment} field="distortionScale" label="Edit distortion" min={0} step={0.1} disabled={disabled} value={environment.distortionScale} />
              </label>
            )}
            <label className="bb-field">
              <span className="bb-field__label">Normal map A</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.normalMap0Id || ''}
                onChange={(e) => updateSelectedEnvironment({ normalMap0Id: e.target.value || null })}
              >
                <option value="">—</option>
                {textures.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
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
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.mapId || ''}
                onChange={(e) => updateSelectedEnvironment({ mapId: e.target.value || null })}
              >
                <option value="">—</option>
                {textures.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Opacity</span>
              <EnvScrubNumber environment={environment} field="opacity" label="Edit decal opacity" min={0} max={1} step={0.05} disabled={disabled} value={environment.opacity} />
            </label>
          </>
        )}
        {isSprite && (
          <>
            <label className="bb-field">
              <span className="bb-field__label">Texture</span>
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.mapId || ''}
                onChange={(e) => updateSelectedEnvironment({ mapId: e.target.value || null })}
              >
                <option value="">—</option>
                {textures.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Opacity</span>
              <EnvScrubNumber environment={environment} field="opacity" label="Edit sprite opacity" min={0} max={1} step={0.05} disabled={disabled} value={environment.opacity} />
            </label>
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
              <select
                className="bb-select"
                disabled={disabled}
                value={environment.skyboxAssetId || ''}
                onChange={(e) => updateSelectedEnvironment({ skyboxAssetId: e.target.value || null })}
              >
                <option value="">None</option>
                {environment.skyboxAssetId && !skyboxAssets.some((a) => a.id === environment.skyboxAssetId) ? (
                  <option value={environment.skyboxAssetId}>{environment.skyboxAssetId} (missing)</option>
                ) : null}
                {skyboxAssets.map((asset) => (
                  <option key={asset.id} value={asset.id}>{asset.name}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {isSky && (
          <>
            <p className="bb-muted" {...helpProps('details.environment.sky')}>
              Placeable Sky overrides World Settings procedural sky while present. Authored world.scene.sky is preserved.
            </p>
            <label className="bb-field">
              <span className="bb-field__label">Turbidity</span>
              <EnvScrubNumber environment={environment} field="turbidity" label="Edit sky turbidity" min={0} step={0.1} disabled={disabled} value={environment.turbidity} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Rayleigh</span>
              <EnvScrubNumber environment={environment} field="rayleigh" label="Edit sky rayleigh" min={0} step={0.1} disabled={disabled} value={environment.rayleigh} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Elevation</span>
              <EnvScrubNumber environment={environment} field="elevation" label="Edit sky elevation" step={0.5} disabled={disabled} value={environment.elevation} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Azimuth</span>
              <EnvScrubNumber environment={environment} field="azimuth" label="Edit sky azimuth" step={1} disabled={disabled} value={environment.azimuth} />
            </label>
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
            <label className="bb-field">
              <span className="bb-field__label">Tint strength</span>
              <EnvScrubNumber environment={environment} field="tintStrength" label="Edit sky tint strength" min={0} max={1} step={0.05} disabled={disabled} value={environment.tintStrength} />
            </label>
            <label className="bb-field">
              <span className="bb-field__label">Sun size</span>
              <EnvScrubNumber environment={environment} field="sunSize" label="Edit sky sun size" min={0.1} max={10} step={0.1} disabled={disabled} value={environment.sunSize} />
            </label>
          </>
        )}
      </div>
    </Collapsible>
  );
}
