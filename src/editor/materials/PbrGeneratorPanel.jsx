import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { MaterialPreviewCanvas } from '../assets/MeshPreviewCanvas.jsx';
import { ViewportShowMenu } from '../viewport/ViewportShowMenu.jsx';
import { MaterialPreviewShapeBar } from './MaterialPreviewShapeBar.jsx';
import { PreviewSkyOverlay } from './PreviewSkyOverlay.jsx';
import {
  getMaterialPreviewPrefs,
  subscribePreviewStagePrefs,
} from './previewStagePrefs.js';
import { DEFAULT_PREVIEW_SKY } from './previewDisplayOptions.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  generatePbrMapsFromImageData,
  loadImageDataFromUrl,
  tileImageDataPreview,
} from './pbrGeneration.js';
import {
  createDefaultPbrSession,
  normalizeAoParams,
  normalizeNormalParams,
  normalizeRoughnessParams,
} from './pbrGeneratorState.js';
import { applyGeneratedPbrMaps } from './applyPbrMaps.js';
import { trackProjectWork } from '../persistence/projectWork.js';
import {
  loadCurrentPbrMaps,
  materialHasCurrentPbrMaps,
} from './pbrSavedMaps.js';
import { editImage } from '../imageEdit/imageEditLaunch.js';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import { PbrGeneratorControls } from './PbrGeneratorControls.jsx';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';

const PREVIEW_MODES = [
  { id: 'lit', label: 'Lit' },
  { id: 'base', label: 'Base' },
  { id: 'normal', label: 'Normal' },
  { id: 'roughness', label: 'Roughness' },
];

const GENERATED_MAP_SLOTS = [
  { id: 'normal', label: 'Normal', inspectMode: 'normal' },
  { id: 'roughness', label: 'Roughness', inspectMode: 'roughness' },
  { id: 'height', label: 'Height', inspectMode: null },
  { id: 'ao', label: 'AO', inspectMode: null },
];

/**
 * Local PBR map generator — drafts maps until Apply.
 * Cancel discards session state and leaves the saved material untouched.
 */
export function PbrGeneratorPanel({
  material,
  onClose,
  onApplied,
}) {
  const {
    assetResolver,
    registry,
    importTexture,
    replaceTexture,
    saveMaterialDefinition,
    notify,
    setStatus,
  } = useAssetBrowser();
  const { openFromEvent } = useEditorContextMenu();
  const { urlMenuItem } = useSendToWhiteboard();

  const getTextureUrl = assetResolver?.getTextureUrl;
  const sourceId = material?.baseColorMapId || null;

  const [session, setSession] = useState(() => createDefaultPbrSession({
    sourceTextureId: sourceId,
    tileHorizontal: material?.pbrGenerator?.tileHorizontal ?? true,
    tileVertical: material?.pbrGenerator?.tileVertical ?? false,
    previous: material?.pbrGenerator,
  }));
  const [sourceImage, setSourceImage] = useState(null);
  const [maps, setMaps] = useState(null);
  const [genMs, setGenMs] = useState(null);
  const [busy, setBusy] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(null);
  const [previewMode, setPreviewMode] = useState('lit');
  const [previewShape, setPreviewShape] = useState('sphere');
  const materialPreview = useSyncExternalStore(
    subscribePreviewStagePrefs,
    getMaterialPreviewPrefs,
    getMaterialPreviewPrefs,
  );
  const [showAfter, setShowAfter] = useState(true);
  const [tilePreview, setTilePreview] = useState(true);
  const [previewSky, setPreviewSky] = useState(DEFAULT_PREVIEW_SKY);
  const [previewSkyRotation, setPreviewSkyRotation] = useState(0);
  const [previewUrls, setPreviewUrls] = useState({
    normal: null,
    roughness: null,
    height: null,
    ao: null,
  });
  const [draftFromSaved, setDraftFromSaved] = useState(false);
  const [mapsReadyToBuild, setMapsReadyToBuild] = useState(false);
  const genTokenRef = useRef(0);
  const savedNormalMapId = material?.normalMapId || null;
  const savedRoughnessMapId = material?.roughnessMapId || null;
  const savedBumpMapId = material?.bumpMapId || material?.displacementMapId || null;
  const savedAoMapId = material?.aoMapId || null;

  // Load base-color pixels, and any PBR maps already on the material.
  useEffect(() => {
    let cancelled = false;
    setSourceImage(null);
    setMaps(null);
    setDraftFromSaved(false);
    setMapsReadyToBuild(false);
    setGenMs(null);
    setError(null);
    if (!sourceId || !getTextureUrl) {
      setError('Select a material with a base-color texture.');
      return undefined;
    }
    const url = getTextureUrl(sourceId);
    setBusy(true);
    (async () => {
      try {
        const img = await loadImageDataFromUrl(url);
        if (cancelled) return;
        setSourceImage(img);
        const currentMaps = {
          normalMapId: savedNormalMapId,
          roughnessMapId: savedRoughnessMapId,
          bumpMapId: savedBumpMapId,
          aoMapId: savedAoMapId,
        };
        if (materialHasCurrentPbrMaps(currentMaps)) {
          try {
            const saved = await loadCurrentPbrMaps(currentMaps, getTextureUrl);
            if (cancelled) return;
            if (saved?.normal && saved?.roughness) {
              setMaps(saved);
              setDraftFromSaved(true);
              setBusy(false);
              return;
            }
          } catch {
            // Saved maps failed to load; rebuild from the base color.
          }
        }
        if (cancelled) return;
        setDraftFromSaved(false);
        setMapsReadyToBuild(true);
        setBusy(false);
      } catch (err) {
        if (cancelled) return;
        setBusy(false);
        setError(err.message || 'Failed to load base-color texture');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    sourceId,
    getTextureUrl,
    savedNormalMapId,
    savedRoughnessMapId,
    savedBumpMapId,
    savedAoMapId,
  ]);

  const regenerate = useCallback(() => {
    if (!sourceImage) return;
    const token = ++genTokenRef.current;
    setBusy(true);
    setError(null);
    // Yield so scrub inputs stay responsive on large textures.
    requestAnimationFrame(() => {
      try {
        const result = generatePbrMapsFromImageData(sourceImage, {
          normal: session.normal,
          roughness: session.roughness,
          tiling: session.tiling,
          ao: session.ao,
        });
        if (token !== genTokenRef.current) return;
        setMaps(result);
        setGenMs(result.ms);
        setBusy(false);
      } catch (err) {
        if (token !== genTokenRef.current) return;
        setBusy(false);
        setError(err.message || 'Generation failed');
      }
    });
  }, [
    sourceImage,
    session.normal,
    session.roughness,
    session.tiling,
    // The whole AO params object: its identity only changes when an AO value does (patchAo),
    // so this also covers `enabled`, which the generator receives but was not tracked.
    session.ao,
  ]);

  useEffect(() => {
    if (!sourceImage || !mapsReadyToBuild || draftFromSaved) return undefined;
    const handle = setTimeout(() => regenerate(), 80);
    return () => clearTimeout(handle);
  }, [sourceImage, mapsReadyToBuild, draftFromSaved, regenerate]);

  const beginRebuild = () => {
    setDraftFromSaved(false);
    setMapsReadyToBuild(true);
  };
  const patchNormal = (partial) => {
    beginRebuild();
    setSession((prev) => ({
      ...prev,
      normal: normalizeNormalParams({ ...prev.normal, ...partial }),
    }));
  };
  const patchRoughness = (partial) => {
    beginRebuild();
    setSession((prev) => ({
      ...prev,
      roughness: normalizeRoughnessParams({ ...prev.roughness, ...partial }),
    }));
  };
  const patchAo = (partial) => {
    beginRebuild();
    setSession((prev) => ({
      ...prev,
      ao: normalizeAoParams({ ...prev.ao, ...partial }),
    }));
  };
  const patchTiling = (partial) => {
    beginRebuild();
    setSession((prev) => ({
      ...prev,
      tiling: { ...prev.tiling, ...partial },
    }));
  };

  const previewDefinition = useMemo(() => {
    if (!material) return null;
    if (!showAfter || !maps) {
      return {
        ...material,
        // Before: base color only (strip maps for comparison).
        normalMapId: null,
        roughnessMapId: null,
      };
    }
    // Saved maps keep the material’s current look until a control rebuilds them.
    if (draftFromSaved) return material;
    // Live preview uses blob URLs via synthetic ids — MaterialPreviewCanvas
    // needs getTextureUrl. We pass map blobs through a local resolver wrapper.
    return {
      ...material,
      normalMapId: '__pbr_preview_normal__',
      roughnessMapId: '__pbr_preview_roughness__',
      roughness: 1,
      metalness: 0,
    };
  }, [material, maps, showAfter, draftFromSaved]);

  const previewGetTextureUrl = useCallback((id) => {
    if (id === '__pbr_preview_normal__' && previewUrls.normal) return previewUrls.normal;
    if (id === '__pbr_preview_roughness__' && previewUrls.roughness) {
      return previewUrls.roughness;
    }
    return getTextureUrl?.(id) || null;
  }, [getTextureUrl, previewUrls]);

  // Data-URL previews for Three.js + Image Editor (draft maps until Apply).
  useEffect(() => {
    if (!maps?.normal || !maps?.roughness) {
      setPreviewUrls({ normal: null, roughness: null, height: null, ao: null });
      return undefined;
    }
    const canvas = document.createElement('canvas');
    const toUrl = (imageData) => {
      if (!imageData) return null;
      canvas.width = imageData.width;
      canvas.height = imageData.height;
      const ctx = canvas.getContext('2d');
      const id = imageData instanceof ImageData
        ? imageData
        : new ImageData(imageData.data, imageData.width, imageData.height);
      ctx.putImageData(id, 0, 0);
      return canvas.toDataURL('image/png');
    };
    setPreviewUrls({
      normal: toUrl(maps.normal),
      roughness: toUrl(maps.roughness),
      height: toUrl(maps.heightMap),
      ao: session.ao.enabled ? toUrl(maps.ao) : null,
    });
    return undefined;
  }, [maps?.normal, maps?.roughness, maps?.heightMap, maps?.ao, session.ao.enabled]);

  const openGeneratedMapInImageEditor = useCallback((slotId) => {
    const url = previewUrls[slotId];
    if (!url) {
      notify('Generate maps first (wait for Last generate).');
      return;
    }
    const matName = material?.name || material?.id || 'material';
    const label = GENERATED_MAP_SLOTS.find((s) => s.id === slotId)?.label || slotId;
    const fileName = `${String(matName).replace(/[^\w.-]+/g, '_').toLowerCase()}_${slotId}.png`;
    editImage({
      url,
      name: `${matName} ${label}`,
      fileName,
      mime: 'image/png',
      origin: 'texture',
      assetId: null,
      folder: null,
    });
  }, [previewUrls, material, notify]);

  const onApply = useCallback(async () => {
    if (!material || !maps?.normal || !maps?.roughness) return;
    if (draftFromSaved) {
      onApplied?.(material);
      return;
    }
    setApplying(true);
    setError(null);
    try {
      setStatus('Applying PBR maps…');
      const result = await trackProjectWork('Applying PBR maps', () => applyGeneratedPbrMaps({
        baseline: material,
        normalImage: maps.normal,
        roughnessImage: maps.roughness,
        heightImage: maps.heightMap,
        aoImage: session.ao.enabled ? maps.ao : null,
        session,
        importTexture,
        replaceTexture,
        saveMaterialDefinition,
        registry,
      }));
      notify(`Applied PBR maps to ${result.definition.name}`);
      setStatus(`Applied PBR maps (${Math.round(genMs || 0)} ms generate).`);
      onApplied?.(result.definition);
    } catch (err) {
      setError(err.message || 'Apply failed');
      notify(err.message || 'Apply failed');
    } finally {
      setApplying(false);
    }
  }, [
    material,
    maps,
    session,
    draftFromSaved,
    registry,
    importTexture,
    replaceTexture,
    saveMaterialDefinition,
    notify,
    setStatus,
    onApplied,
    genMs,
  ]);

  const inspectImage = useMemo(() => {
    if (!maps) return null;
    if (previewMode === 'normal') return maps.normal;
    if (previewMode === 'roughness') return maps.roughness;
    if (previewMode === 'base') return sourceImage;
    return null;
  }, [maps, previewMode, sourceImage]);

  const tiledInspect = useMemo(() => {
    if (!inspectImage || !tilePreview) return inspectImage;
    const cols = session.tiling.tileHorizontal ? 3 : 1;
    const rows = session.tiling.tileVertical ? 2 : 1;
    if (cols === 1 && rows === 1) return inspectImage;
    return tileImageDataPreview(inspectImage, cols, rows);
  }, [inspectImage, tilePreview, session.tiling]);

  if (!material) return null;

  return (
    <div className="bb-pbr-generator bb-material-editor" {...tutorialProps('materials.pbrGenerator')}>
      <div className="bb-material-editor__viewport">
        <div className="bb-material-preview-stage">
          <div
            className="bb-material-preview-stage__canvas"
            {...helpProps('materials.pbrPreview')}
            onContextMenu={(event) => {
              openFromEvent(event, PREVIEW_MODES.map((m) => ({
                id: `mode-${m.id}`,
                label: `View ${m.label}`,
                disabled: previewMode === m.id,
                onSelect: () => setPreviewMode(m.id),
              })));
            }}
          >
            {previewMode === 'lit' && (
              <PreviewSkyOverlay
                sky={previewSky}
                onSkyChange={setPreviewSky}
                skyRotation={previewSkyRotation}
                onSkyRotationChange={setPreviewSkyRotation}
              />
            )}
            <div className="bb-measuring-stage-chrome">
              <div className="bb-measuring-stage-chrome__chips">
                <div className="bb-seg" role="group" aria-label="Preview mode" {...helpProps('materials.pbrPreview')}>
                  {PREVIEW_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`bb-btn${previewMode === m.id ? ' bb-btn--active' : ''}`}
                      onClick={() => setPreviewMode(m.id)}
                      title={m.label}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {previewMode === 'lit' && (
                  <>
                    <MaterialPreviewShapeBar
                      shape={previewShape}
                      onShapeChange={setPreviewShape}
                    />
                    <ViewportShowMenu showSet="materials" />
                  </>
                )}
              </div>
            </div>
            {previewMode === 'lit' ? (
              <MaterialPreviewCanvas
                definition={previewDefinition}
                color={material.baseColor}
                getTextureUrl={previewGetTextureUrl}
                shape={previewShape}
                sky={previewSky}
                skyRotation={previewSkyRotation}
                showFloor={materialPreview.showFloor}
                measuring={false}
              />
            ) : (
              <MapInspectCanvas image={tiledInspect} busy={busy} />
            )}
          </div>
        </div>
      </div>

      <div className="bb-material-editor__sidebar">
        <EditorIdentityBar editorId="materialEditor" />
        <PbrGeneratorControls
          materialName={material.name}
          session={session}
          error={error}
          genMs={genMs}
          sourceSize={sourceImage ? `${sourceImage.width}×${sourceImage.height}` : null}
          busy={busy}
          applying={applying}
          mapsReady={Boolean(maps)}
          showAfter={showAfter}
          tilePreview={tilePreview}
          onShowAfter={setShowAfter}
          onTilePreview={setTilePreview}
          onPatchTiling={patchTiling}
          onPatchNormal={patchNormal}
          onPatchRoughness={patchRoughness}
          onPatchAo={patchAo}
          onClose={onClose}
          onApply={onApply}
        >
          <Collapsible title="Generated maps" storageKey="materials.pbr.maps" helpId="materials.pbrMaps">
          <div className="bb-pbr-generator__maps">
            <div className="bb-pbr-generator__map-row" role="list">
              {GENERATED_MAP_SLOTS.map((slot) => {
                const url = previewUrls[slot.id];
                const ready = Boolean(url);
                return (
                  <div key={slot.id} className="bb-pbr-generator__map-card" role="listitem">
                    <button
                      type="button"
                      className="bb-pbr-generator__map-thumb"
                      disabled={!ready}
                      title={ready
                        ? `${slot.label} — click to inspect, double-click to Edit Image`
                        : `${slot.label} not ready`}
                      onClick={() => {
                        if (!ready) return;
                        if (slot.inspectMode) setPreviewMode(slot.inspectMode);
                        else openGeneratedMapInImageEditor(slot.id);
                      }}
                      onDoubleClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!ready) return;
                        openGeneratedMapInImageEditor(slot.id);
                      }}
                      onContextMenu={(event) => {
                        if (!ready) return;
                        suppressNativeImageMenu(event);
                        openFromEvent(event, [
                          {
                            id: 'edit-image',
                            label: 'Edit Image',
                            onSelect: () => openGeneratedMapInImageEditor(slot.id),
                          },
                          urlMenuItem(url, `${material?.name || 'Material'} ${slot.label}`),
                          slot.inspectMode ? {
                            id: 'inspect',
                            label: `Inspect ${slot.label}`,
                            onSelect: () => setPreviewMode(slot.inspectMode),
                          } : null,
                        ].filter(Boolean));
                      }}
                    >
                      {ready ? (
                        <img src={url} alt="" draggable={false} />
                      ) : (
                        <span className="bb-muted">{busy ? '…' : '—'}</span>
                      )}
                    </button>
                    <span className="bb-pbr-generator__map-label">{slot.label}</span>
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={!ready}
                      onClick={() => openGeneratedMapInImageEditor(slot.id)}
                    >
                      Edit Image
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="bb-muted">
              {draftFromSaved
                ? 'Using the material’s current PBR maps. Change a control to rebuild them from the base color.'
                : (
                  <>
                    UV scale
                    {' '}
                    {material.uvScale?.x?.toFixed?.(4) ?? 1}
                    ×
                    {material.uvScale?.y?.toFixed?.(4) ?? 1}
                    {' '}
                    is preserved on Apply. Material roughness scalar becomes 1 when a
                    roughness map is assigned (map holds absolute values).
                  </>
                )}
            </p>
          </div>
          </Collapsible>
        </PbrGeneratorControls>
      </div>
    </div>
  );
}

function MapInspectCanvas({ image, busy }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const w = image.width;
    const h = image.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const id = image instanceof ImageData
      ? image
      : new ImageData(image.data, w, h);
    ctx.putImageData(id, 0, 0);
  }, [image]);

  return (
    <div className="bb-pbr-generator__inspect">
      {busy && <span className="bb-muted">Updating…</span>}
      <canvas
        ref={canvasRef}
        className="bb-pbr-generator__inspect-canvas"
        onContextMenu={suppressNativeImageMenu}
      />
    </div>
  );
}
