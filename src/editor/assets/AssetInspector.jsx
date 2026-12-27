import { useCallback, useEffect, useRef, useState } from 'react';
import { AssetThumbnail } from './AssetThumbnail.jsx';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { MeshPreviewCanvas, MaterialPreviewCanvas } from './MeshPreviewCanvas.jsx';
import { MeasuringStageChrome } from '../layout/MeasuringDisplayChip.jsx';
import { MeshAssetTools } from './MeshAssetTools.jsx';
import { assetTileTypeLabel } from './assetTileTypeLabel.js';
import { TextureInspector } from './TextureInspector.jsx';
import { TexturePreviewCanvas } from './TexturePreviewCanvas.jsx';
import { TextureMapInspectDialog } from '../../ui/TextureMapInspectDialog.jsx';
import { isCompressedTextureMeta, isCompressedTexturePath } from '../../assets/textureSampling.js';
import { loadGltfScene } from '../../runtime/meshLoader.js';
import { fetchControllerDefinition, uploadMaterialPreview, uploadMeshPreview } from '../../io/assetFileApi.js';
import { normalizeContentOffset } from '../../core/contentOffset.js';
import {
  DEFAULT_WORLD_PLAY,
  PLAY_CONTROLLER_LABELS,
} from '../../core/World.js';
import {
  controllerIdFromAsset,
  isPlayControllerAsset,
  playControllerAssetId,
} from '../../assets/playControllerAssets.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOpenMaterialEditor } from '../materials/useOpenMaterialEditor.js';
import { SkyBoxControls } from '../materials/SkyBoxControls.jsx';
import { DEFAULT_PREVIEW_SKY } from '../materials/previewDisplayOptions.js';
import { useEditor } from '../EditorContext.jsx';
import { MaterialDefinitionEditor } from '../details/MaterialDefinitionEditor.jsx';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { AudioPlayerBar } from '../../ui/AudioPlayerBar.jsx';
import { AiAuthoringPanel } from '../aiAuthoring/AiAuthoringPanel.jsx';
import {
  buildContentAiMessages,
  parseAndValidateContentAi,
} from '../aiAuthoring/contentAiPrompt.js';

function offsetsEqual(a, b) {
  const aa = normalizeContentOffset(a);
  const bb = normalizeContentOffset(b);
  return aa.x === bb.x && aa.y === bb.y && aa.z === bb.z;
}

/**
 * Unreal-style asset details + type-specific editors.
 * Used inline in Asset Viewer (selection) and in the floating preview dialog.
 */
export function AssetInspector({
  asset,
  mode = 'panel',
  importDerivedMeshGlb,
  updateMeshMeta,
  updateTextureMeta,
  notify,
  onClose = null,
  multiCount = 1,
}) {
  const [meshMeta, setMeshMeta] = useState(null);
  const [pivotDraft, setPivotDraft] = useState(() =>
    normalizeContentOffset(asset?.meta?.defaultContentOffset));
  const [pivotEditMode, setPivotEditMode] = useState(false);
  const [pivotDragActive, setPivotDragActive] = useState(false);
  const [previewRotationY, setPreviewRotationY] = useState(0);
  const [previewScale, setPreviewScale] = useState(1);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [textureDraft, setTextureDraft] = useState(null);
  const [inspectFullMap, setInspectFullMap] = useState(false);
  const previewApiRef = useRef(null);
  const {
    getMaterialDefinition,
    saveMaterialDefinition,
    getPrefabDefinitionSync,
    renameAssetDisplayName,
  } = useAssetBrowser();
  const { updateWorldPlay, world, mode: editorMode } = useEditor();

  const isTexture = asset?.type === 'texture';
  const isMaterial = asset?.type === 'material';
  const isMesh = asset?.type === 'mesh';
  const isPrefab = asset?.type === 'prefab';
  const isController = isPlayControllerAsset(asset);
  const controllerId = controllerIdFromAsset(asset);
  const isCompactPreview = isTexture || isMaterial;
  const activeWorldController = world?.play?.controller || DEFAULT_WORLD_PLAY.controller;
  // A level is bound to one controller asset: the custom one it names, else the built-in for its mode.
  const activeWorldControllerAssetId = world?.play?.controllerAssetId
    || playControllerAssetId(activeWorldController);
  const applyControllerDisabled = editorMode === 'play' || !controllerId;
  const isDialog = mode === 'dialog';
  const onTextureDraftChange = useCallback((draft) => {
    setTextureDraft(draft);
  }, []);

  const savedOffset = normalizeContentOffset(asset?.meta?.defaultContentOffset);
  const pivotDirty = !offsetsEqual(pivotDraft, savedOffset);
  const assetId = asset?.id || null;
  const assetUrl = asset?.url || null;
  const assetType = asset?.type || null;
  const defaultOffset = asset?.meta?.defaultContentOffset;

  useEffect(() => {
    let cancelled = false;
    if (assetType !== 'mesh' || !assetUrl) return undefined;
    loadGltfScene(assetUrl).then((loaded) => {
      if (cancelled || !loaded) return;
      setMeshMeta(loaded.meta);
    });
    return () => { cancelled = true; };
  }, [assetId, assetUrl, assetType]);

  const cancelPivotSession = useCallback(() => {
    previewApiRef.current?.cancelPivotDrag?.();
    setPivotDraft(normalizeContentOffset(defaultOffset));
    setPivotEditMode(false);
    setPreviewRotationY(0);
    setPreviewScale(1);
  }, [defaultOffset]);

  const applyPivot = useCallback(async (offset, label = 'Saved asset default pivot') => {
    if (!assetId || !updateMeshMeta) return;
    const next = normalizeContentOffset(offset ?? pivotDraft);
    await updateMeshMeta(assetId, { defaultContentOffset: next });
    setPivotDraft(next);
    setPivotEditMode(false);
    notify?.(`${label}. Existing placed actors are unchanged.`);
  }, [assetId, updateMeshMeta, pivotDraft, notify]);

  useEffect(() => {
    if (!isDialog) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      if (previewApiRef.current?.isPivotDragging?.()) {
        previewApiRef.current.cancelPivotDrag();
        return;
      }
      if (pivotEditMode || pivotDirty) {
        cancelPivotSession();
        return;
      }
      onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [isDialog, onClose, pivotEditMode, pivotDirty, cancelPivotSession]);

  if (!asset) {
    return (
      <div className="bb-asset-inspector bb-asset-inspector--empty" data-asset-inspector-empty>
        <p className="bb-muted">Select an asset to view details and edit its properties.</p>
      </div>
    );
  }

  const meshAsset = isMesh
    ? {
        id: asset.id,
        kind: 'mesh',
        name: asset.name,
        path: asset.path,
        folder: asset.folder,
        meta: {
          ...(asset.meta || {}),
          ...(meshMeta || {}),
          defaultContentOffset: asset.meta?.defaultContentOffset,
        },
      }
    : null;

  const texW = Number(textureDraft?.width) || Number(asset?.meta?.width) || 0;
  const texH = Number(textureDraft?.height) || Number(asset?.meta?.height) || 0;
  const texAspect = texW > 0 && texH > 0 ? texW / texH : 1;
  const materialBits = isMaterial ? materialSummaryBits(asset) : [];
  const prefabDef = isPrefab ? getPrefabDefinitionSync?.(asset.id) : null;

  const previewStage = (
    <div
      className={`bb-asset-preview__stage${isTexture ? ' bb-asset-preview__stage--texture' : ''}${isMaterial ? ' bb-asset-preview__stage--material' : ''}${!isDialog ? ' bb-asset-preview__stage--panel' : ''}`}
      style={isTexture ? { '--tex-aspect': String(texAspect) } : undefined}
      {...helpProps('assetViewer.preview')}
    >
      <PreviewSurface
        asset={asset}
        pivotDraft={pivotDraft}
        pivotEditMode={pivotEditMode}
        onPivotDraftChange={setPivotDraft}
        onPivotDragActiveChange={setPivotDragActive}
        previewRotationY={previewRotationY}
        previewScale={previewScale}
        snapEnabled={snapEnabled}
        previewApiRef={previewApiRef}
        textureDraft={textureDraft}
      />
    </div>
  );

  const identityFields = (
    <dl className="bb-asset-preview__fields" data-asset-inspector-fields>
      <div><dt>ID</dt><dd>{asset.id}</dd></div>
      {asset.path && <div><dt>Path</dt><dd>{asset.path}</dd></div>}
      <div><dt>Type</dt><dd>{assetTileTypeLabel(asset)}</dd></div>
      <div><dt>Folder</dt><dd>{asset.folder}</dd></div>
      {(asset.tags || []).length > 0 && (
        <div><dt>Tags</dt><dd>{asset.tags.join(', ')}</dd></div>
      )}
      {asset.originalName && (
        <div><dt>Original</dt><dd>{asset.originalName}</dd></div>
      )}
      {meshMeta?.boundingBoxMeters && (
        <>
          <div>
            <dt>Size (m)</dt>
            <dd>
              {fmt(meshMeta.boundingBoxMeters.x)} × {fmt(meshMeta.boundingBoxMeters.y)} × {fmt(meshMeta.boundingBoxMeters.z)}
            </dd>
          </div>
          <div>
            <dt>Size (eu)</dt>
            <dd>
              {fmt(meshMeta.boundingBoxEditor.x, 0)} × {fmt(meshMeta.boundingBoxEditor.y, 0)} × {fmt(meshMeta.boundingBoxEditor.z, 0)}
            </dd>
          </div>
          <div><dt>Triangles</dt><dd>{meshMeta.triangles}</dd></div>
        </>
      )}
      {isPrefab && (
        <>
          <div>
            <dt>Actors</dt>
            <dd>{prefabDef?.actors?.length ?? asset.meta?.actorCount ?? '—'}</dd>
          </div>
          {prefabDef?.rootActorId && (
            <div><dt>Root</dt><dd>{prefabDef.rootActorId}</dd></div>
          )}
        </>
      )}
      {Object.entries(asset.meta || {}).map(([key, value]) => {
        if (typeof value === 'object') return null;
        if (key === 'actorCount' && isPrefab) return null;
        return (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{String(value)}</dd>
          </div>
        );
      })}
    </dl>
  );

  const identityHeader = (
    <div className="bb-asset-preview__title-row">
      <AssetThumbnail asset={asset} size={28} />
      <div>
        <div className="bb-asset-preview__name">{asset.name}</div>
        <div className="bb-muted">
          {assetTileTypeLabel(asset)} · {asset.folder}
          {multiCount > 1 ? ` · ${multiCount} selected` : ''}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className={`bb-asset-inspector bb-asset-inspector--${mode} bb-asset-inspector--categories`}
      data-asset-inspector={asset.id}
      data-asset-type={asset.type}
    >
      <AiAuthoringPanel
        domainId="content"
        storageKey="details.asset.aiAuthoring"
        disabled={!asset || !renameAssetDisplayName}
        contextSnapshot={asset}
        buildMessages={({ prompt, refine, contextSnapshot }) => buildContentAiMessages({
          prompt,
          refine,
          asset: contextSnapshot,
        })}
        parseAndValidate={parseAndValidateContentAi}
        onApply={(suggestion) => {
          if (!asset?.id || !suggestion?.displayName) return;
          void renameAssetDisplayName?.(asset.id, suggestion.displayName);
        }}
      />
      <Collapsible title="Identity" storageKey="details.asset.identity" defaultOpen>
        {identityHeader}
        {isDialog && isCompactPreview ? (
          <>
            <p className="bb-asset-preview__identity">
              <code>{asset.id}</code>
              {asset.path ? <span className="bb-muted">{asset.path}</span> : null}
              {(asset.tags || []).length > 0 ? (
                <span className="bb-muted">{asset.tags.join(', ')}</span>
              ) : null}
            </p>
            {isMaterial && materialBits.length > 0 && (
              <p className="bb-asset-preview__summary">
                {materialBits.map((bit) => (
                  <span key={bit.key} title={bit.title}>{bit.label}</span>
                ))}
              </p>
            )}
          </>
        ) : (
          identityFields
        )}
        <p className="bb-muted bb-asset-preview__hint">{previewHint(asset)}</p>
      </Collapsible>

      <Collapsible title="Preview" storageKey="details.asset.preview" defaultOpen>
        {previewStage}
        {isTexture && asset?.url ? (
          <div className="bb-asset-preview__inspect-row">
            <button
              type="button"
              className="bb-btn"
              onClick={() => setInspectFullMap(true)}
              {...helpProps('meshy.pbrMaps')}
            >
              Inspect full map
            </button>
            <span className="bb-muted">Pan/zoom UV atlases in a larger viewer</span>
          </div>
        ) : null}
        {pivotDragActive && (
          <p className="bb-muted">Dragging pivot — release to commit draft, Escape to cancel drag.</p>
        )}
      </Collapsible>

      {isTexture && (
        <Collapsible title="Texture" storageKey="details.asset.texture" defaultOpen>
          <TextureInspector
            asset={asset}
            updateTextureMeta={updateTextureMeta}
            notify={notify}
            showPreview={false}
            onDraftChange={onTextureDraftChange}
            categorized
          />
        </Collapsible>
      )}

      {meshAsset && (
        <MeshAssetTools
          asset={meshAsset}
          importDerivedMeshGlb={importDerivedMeshGlb}
          updateMeshMeta={updateMeshMeta}
          notify={notify}
          pivotDraft={pivotDraft}
          onPivotDraftChange={setPivotDraft}
          pivotEditMode={pivotEditMode}
          onPivotEditModeChange={setPivotEditMode}
          previewRotationY={previewRotationY}
          onPreviewRotationYChange={setPreviewRotationY}
          previewScale={previewScale}
          onPreviewScaleChange={setPreviewScale}
          snapEnabled={snapEnabled}
          onSnapEnabledChange={setSnapEnabled}
          onApplyPivot={applyPivot}
          onCancelPivot={cancelPivotSession}
          pivotDirty={pivotDirty}
          categorized
        />
      )}

      {isMaterial && (
        <Collapsible title="Material" storageKey="details.asset.material" defaultOpen>
          <MaterialDefinitionEditor
            materialId={asset.id}
            disabled={false}
            getMaterialDefinition={getMaterialDefinition}
            saveMaterialDefinition={saveMaterialDefinition}
          />
        </Collapsible>
      )}

      {isPrefab && (
        <Collapsible title="Prefab" storageKey="details.asset.prefab" defaultOpen>
          <p className="bb-muted">{previewHint(asset)}</p>
          <dl className="bb-asset-preview__fields">
            <div>
              <dt>Actors</dt>
              <dd>{prefabDef?.actors?.length ?? asset.meta?.actorCount ?? '—'}</dd>
            </div>
            {prefabDef?.rootActorId && (
              <div><dt>Root</dt><dd>{prefabDef.rootActorId}</dd></div>
            )}
          </dl>
        </Collapsible>
      )}

      {isController && (
        <Collapsible title="Play Controller" storageKey="details.asset.controller" defaultOpen>
          <p className="bb-muted">
            {asset.meta?.description
              || PLAY_CONTROLLER_LABELS[controllerId]
              || 'Play controller'}
          </p>
          <dl className="bb-asset-preview__fields">
            <div>
              <dt>Controller</dt>
              <dd>{PLAY_CONTROLLER_LABELS[controllerId] || controllerId}</dd>
            </div>
            <div>
              <dt>Level active</dt>
              <dd>{PLAY_CONTROLLER_LABELS[activeWorldController] || activeWorldController}</dd>
            </div>
          </dl>
          <div className="bb-asset-preview__inspect-row">
            <button
              type="button"
              className="bb-btn"
              disabled={applyControllerDisabled || activeWorldControllerAssetId === asset?.id}
              onClick={async () => {
                // Copy the controller's camera/movement settings and bind its pawn, so what
                // you press Play with is what the asset describes.
                let play = {};
                try {
                  play = (await fetchControllerDefinition(asset.id))?.play || {};
                } catch {
                  notify?.('Could not read the controller file; applying its mode only.');
                }
                updateWorldPlay?.({ ...play, controller: controllerId, controllerAssetId: asset.id });
                notify?.(
                  `World Play controller set to ${asset.name || PLAY_CONTROLLER_LABELS[controllerId] || controllerId}`,
                );
              }}
              {...helpProps('world.play.controller')}
            >
              Apply to World Play
            </button>
          </div>
        </Collapsible>
      )}

      {isTexture ? (
        <TextureMapInspectDialog
          key={inspectFullMap ? asset?.url || 'open' : 'closed'}
          open={inspectFullMap}
          url={asset?.url || null}
          title={asset?.name || 'Texture'}
          subtitle={asset?.folder || null}
          onClose={() => setInspectFullMap(false)}
        />
      ) : null}
    </div>
  );
}

function PreviewSurface({
  asset,
  pivotDraft,
  pivotEditMode,
  onPivotDraftChange,
  onPivotDragActiveChange,
  previewRotationY,
  previewScale,
  snapEnabled,
  previewApiRef,
  textureDraft = null,
}) {
  if (asset.type === 'mesh' && asset.url) {
    return (
      <MeshPreviewWithIcon
        asset={asset}
        pivotDraft={pivotDraft}
        pivotEditMode={pivotEditMode}
        onPivotDraftChange={onPivotDraftChange}
        onPivotDragActiveChange={onPivotDragActiveChange}
        previewRotationY={previewRotationY}
        previewScale={previewScale}
        snapEnabled={snapEnabled}
        previewApiRef={previewApiRef}
      />
    );
  }

  if (asset.type === 'texture' && (asset.url || asset.path)) {
    return (
      <div className="bb-asset-preview__surface bb-asset-preview__surface--image">
        <TexturePreviewCanvas
          url={asset.url}
          path={asset.path}
          sampler={textureDraft?.sampler ?? asset.meta?.sampler}
          transform={textureDraft?.transform ?? asset.meta?.transform}
          channelView={textureDraft?.channelView || 'rgba'}
          compressed={isCompressedTexturePath(asset.path || asset.url) || isCompressedTextureMeta(asset.meta)}
        />
      </div>
    );
  }

  if (asset.type === 'material') {
    return <MaterialPreviewWithIcon asset={asset} />;
  }

  if (asset.type === 'audio' && (asset.url || asset.path)) {
    return (
      <div className="bb-asset-preview__surface bb-asset-preview__surface--audio">
        <AssetThumbnail asset={asset} size={72} />
        <AudioPlayerBar
          key={asset.url || asset.path}
          src={asset.url || null}
          label={`Preview ${asset.name || 'audio'}`}
        />
        <p className="bb-muted">{asset.preview?.note || 'Audio'}</p>
      </div>
    );
  }

  if (asset.type === 'video' && (asset.url || asset.path)) {
    return (
      <div className="bb-asset-preview__surface bb-asset-preview__surface--audio">
        <AssetThumbnail asset={asset} size={72} />
        <video
          key={asset.url || asset.path}
          className="bb-asset-preview__video"
          src={asset.url || null}
          controls
          playsInline
          preload="metadata"
          aria-label={`Preview ${asset.name || 'video'}`}
        />
        <p className="bb-muted">{asset.preview?.note || 'Video'}</p>
      </div>
    );
  }

  return (
    <div className="bb-asset-preview__surface bb-asset-preview__surface--badge">
      <AssetThumbnail asset={asset} size={72} />
      <p className="bb-muted">{asset.preview?.note || `${asset.type} preview`}</p>
    </div>
  );
}

function MeshPreviewWithIcon({
  asset,
  pivotDraft,
  pivotEditMode,
  onPivotDraftChange,
  onPivotDragActiveChange,
  previewRotationY,
  previewScale,
  snapEnabled,
  previewApiRef,
}) {
  const previewRef = useRef(null);
  const { notify, refreshRegistry } = useAssetBrowser();
  const [busy, setBusy] = useState(false);
  const [sky, setSky] = useState(DEFAULT_PREVIEW_SKY);
  const [skyRotation, setSkyRotation] = useState(0);

  useEffect(() => {
    if (!previewApiRef) return undefined;
    previewApiRef.current = {
      cancelPivotDrag: () => previewRef.current?.cancelPivotDrag?.(),
      isPivotDragging: () => Boolean(previewRef.current?.isPivotDragging?.()),
    };
    return () => {
      previewApiRef.current = null;
    };
  }, [previewApiRef]);

  const meshId = asset.id;
  const onGenerateIcon = useCallback(async () => {
    if (!meshId || busy) return;
    setBusy(true);
    try {
      const blob = await previewRef.current?.captureIconPngBlob?.();
      if (!blob) throw new Error('Could not capture mesh icon');
      await uploadMeshPreview(meshId, blob);
      await refreshRegistry?.();
      notify('Mesh icon saved');
    } catch (err) {
      notify(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [meshId, busy, notify, refreshRegistry]);

  return (
    <div className="bb-asset-preview__surface bb-asset-preview__surface--live">
      <div className="bb-asset-preview__mesh-toolbar">
        {pivotEditMode && (
          <span className="bb-asset-preview__pivot-badge" {...helpProps('assetViewer.pivotEdit')}>
            Pivot Edit · RGB = imported origin · gold = proposed pivot
          </span>
        )}
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy}
          onClick={() => { void onGenerateIcon(); }}
          {...helpProps('assetViewer.generateMeshIcon')}
        >
          {busy ? 'Saving…' : 'Generate Icon'}
        </button>
        <SkyBoxControls
          sky={sky}
          onSkyChange={setSky}
          skyRotation={skyRotation}
          onSkyRotationChange={setSkyRotation}
        />
      </div>
      <MeasuringStageChrome />
      <MeshPreviewCanvas
        ref={previewRef}
        sky={sky}
        skyRotation={skyRotation}
        url={asset.url}
        contentOffset={pivotDraft}
        pivotEditMode={Boolean(pivotEditMode)}
        onContentOffsetChange={onPivotDraftChange}
        onPivotDragActiveChange={onPivotDragActiveChange}
        snapEnabled={snapEnabled}
        snapSize={25}
        previewRotationY={previewRotationY}
        previewScale={previewScale}
      />
    </div>
  );
}

function MaterialPreviewWithIcon({ asset }) {
  const previewRef = useRef(null);
  const { assetResolver, notify, refreshRegistry, selectAsset } = useAssetBrowser();
  const openMaterialEditor = useOpenMaterialEditor();
  const [busy, setBusy] = useState(false);
  const [sky, setSky] = useState(DEFAULT_PREVIEW_SKY);
  const [skyRotation, setSkyRotation] = useState(0);
  const getTextureUrl = assetResolver?.getTextureUrl;
  const color = asset.definition?.baseColor || asset.meta?.baseColor || asset.preview?.color || '#8a9099';
  const mapUrl = asset.definition?.baseColorMapId && getTextureUrl
    ? getTextureUrl(asset.definition.baseColorMapId)
    : null;

  const materialId = asset.id;
  const onGenerateIcon = useCallback(async () => {
    if (!materialId || busy) return;
    setBusy(true);
    try {
      const blob = await previewRef.current?.captureIconPngBlob?.();
      if (!blob) throw new Error('Could not capture material icon');
      await uploadMaterialPreview(materialId, blob);
      await refreshRegistry?.();
      notify('Material icon saved');
    } catch (err) {
      notify(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }, [materialId, busy, notify, refreshRegistry]);

  const onEditInMaterials = useCallback(() => {
    if (!materialId) return;
    selectAsset(materialId);
    openMaterialEditor(materialId);
  }, [materialId, selectAsset, openMaterialEditor]);

  return (
    <div className="bb-asset-preview__surface bb-asset-preview__surface--live">
      <div className="bb-asset-preview__mesh-toolbar">
        <button
          type="button"
          className="bb-btn"
          disabled={!asset?.id || busy}
          onClick={onEditInMaterials}
          title="Open this material in the Material Editor"
          {...helpProps('assetViewer.editInMaterials')}
        >
          Edit in Materials…
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy}
          onClick={() => { void onGenerateIcon(); }}
          {...helpProps('assetViewer.generateMaterialIcon')}
        >
          {busy ? 'Saving…' : 'Generate Icon'}
        </button>
        <SkyBoxControls
          sky={sky}
          onSkyChange={setSky}
          skyRotation={skyRotation}
          onSkyRotationChange={setSkyRotation}
        />
      </div>
      <MeasuringStageChrome />
      <MaterialPreviewCanvas
        ref={previewRef}
        sky={sky}
        skyRotation={skyRotation}
        definition={asset.definition}
        color={color}
        mapUrl={mapUrl || null}
        getTextureUrl={getTextureUrl || null}
      />
    </div>
  );
}

function previewHint(asset) {
  switch (asset.type) {
    case 'mesh':
      return 'Orbit to frame the model, then Generate Icon to save that view as the Asset Viewer thumbnail. Models load in meters (100 editor units = 1 m).';
    case 'material':
      return 'Edit material properties below, or open Materials… for the full workspace. Generate Icon captures the live preview.';
    case 'texture':
      return 'Edit sampler and transform below. Use New Material to build a reusable material from this texture.';
    case 'prefab':
      return 'Prefab asset summary. Drag into the viewport to place an instance.';
    case 'controller':
      return 'Play controller asset (built-in or custom). Author pawn/collision in Characters → Controllers. Apply to World Play sets the level mode.';
    default:
      return 'Project asset details and configuration.';
  }
}

function materialSummaryBits(asset) {
  const def = asset?.definition || {};
  const meta = asset?.meta || {};
  const bits = [];
  const color = def.baseColor || meta.baseColor;
  if (color) {
    bits.push({ key: 'color', label: String(color), title: 'Base color' });
  }
  const roughness = def.roughness ?? meta.roughness;
  if (roughness != null && roughness !== '') {
    bits.push({ key: 'rough', label: `R ${roughness}`, title: 'Roughness' });
  }
  const metalness = def.metalness ?? meta.metalness;
  if (metalness != null && metalness !== '') {
    bits.push({ key: 'metal', label: `M ${metalness}`, title: 'Metalness' });
  }
  const shading = def.shadingModel || meta.shadingModel;
  if (shading) {
    bits.push({ key: 'shade', label: String(shading), title: 'Shading model' });
  }
  const maps = [];
  if (def.baseColorMapId || meta.hasBaseMap) maps.push('albedo');
  if (def.normalMapId || meta.hasNormalMap) maps.push('normal');
  if (def.roughnessMapId || meta.hasRoughness || meta.hasRoughnessMap) maps.push('roughness');
  if (def.metalnessMapId || meta.hasMetalnessMap) maps.push('metalness');
  if (def.aoMapId || meta.hasAoMap) maps.push('ao');
  if (def.emissiveMapId || meta.hasEmissiveMap) maps.push('emissive');
  if (maps.length) {
    bits.push({ key: 'maps', label: maps.join('+'), title: 'Maps' });
  }
  return bits;
}

function fmt(n, digits = 2) {
  const v = Number(n);
  if (!Number.isFinite(v)) return '—';
  return digits === 0 ? String(Math.round(v)) : v.toFixed(digits);
}
