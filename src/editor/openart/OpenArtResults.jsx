import { useCallback, useEffect, useRef, useState } from 'react';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import {
  RESULTS_THUMB_SIZE_DEFAULT,
  RESULTS_THUMB_SIZE_MAX,
  RESULTS_THUMB_SIZE_MIN,
  clearGenerationOrigin,
  getAiAssetsUiState,
  setArtSaveTargetFolder,
  setResultsThumbSize,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import { GenerationFramePreview } from '../aiAssets/GenerationFramePreview.jsx';
import { PreviewCanvasViewport } from '../aiAssets/PreviewCanvasViewport.jsx';
import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';
import { attachGeneratedAsset as conceptLibraryAttachGeneratedAsset } from '../../io/conceptLibraryClient.js';
import { attachProjectArtAsset } from '../../io/projectArtClient.js';
import { EDIT_IMAGE_LABEL, editImage, imageSourceFromOpenArt } from '../imageEdit/imageEditLaunch.js';
import {
  SEND_TO_WHITEBOARD_LABEL,
  sendUrlImageToWhiteboard,
} from '../canvas/sendToWhiteboard.js';
import {
  openFolder as openProjectArtFolder,
  projectArtSaveFromStaging,
} from '../projectArt/projectArtStore.js';
import {
  getOpenArtComposedPrompt,
  getOpenArtUiState,
  openArtCreateMaterial,
  openArtDiscardResult,
  openArtImportTexture,
  openArtImportVideo,
  subscribeOpenArtUi,
} from './openArtUiStore.js';
import { openArtGenerationProgress, openArtProgressIsActive } from './openArtProgress.js';
import {
  applyFaceTextureMaterial,
  getFaceTextureIntent,
  subscribeFaceTextureIntent,
} from '../projectArt/faceTextureIntent.js';
import { requestEditorWorkspace } from '../layout/editorWorkspaceBridge.js';
import { isOpenArtVideoMode } from '../../providers/openart/openArtModes.js';
import { OpenArtVideoTools } from './OpenArtVideoTools.jsx';
import { OpenArtImageTools } from './OpenArtImageTools.jsx';
/**
 * Phase 2H.1C/D — OpenArt results / actions (right column).
 * Asset-centric: dominant preview, status, optional thumbs, anchored actions.
 */
export function OpenArtResults() {
  const [ui, setUi] = useState(() => getOpenArtUiState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const [faceIntent, setFaceIntent] = useState(() => getFaceTextureIntent());
  const { registry, refreshRegistry, selectAsset, notify, setStatus } = useAssetBrowser();
  const { patch, setWorkspace } = useLayout();
  const { openFromEvent } = useEditorContextMenu();
  // Video edit tools read the playhead from this element (Set In / Set Out, frame grab).
  const videoRef = useRef(null);
  // Soft elapsed crawl while OpenArt is waiting (CLI has no live percent).
  const [progressNow, setProgressNow] = useState(() => Date.now());

  useEffect(() => subscribeOpenArtUi(setUi), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);
  useEffect(() => subscribeFaceTextureIntent(setFaceIntent), []);
  useEffect(() => {
    if (!openArtProgressIsActive(ui.phase)) return undefined;
    const id = setInterval(() => setProgressNow(Date.now()), 400);
    return () => clearInterval(id);
  }, [ui.phase]);

  const attachOriginIfAny = useCallback(async (result) => {
    const origin = getAiAssetsUiState().generationOrigin;
    if (!origin) return;
    const assets = [];
    if (result?.texture?.id) {
      assets.push({
        id: result.texture.id,
        kind: 'texture',
        name: result.texture.name || result.texture.id,
      });
    }
    if (result?.material?.id) {
      assets.push({
        id: result.material.id,
        kind: 'material',
        name: result.material.name || result.material.id,
      });
    }
    if (!assets.length) return;

    const projectItemIds = Array.isArray(origin.itemIds) ? origin.itemIds.filter(Boolean) : [];
    const isProjectArtOrigin = origin.folderPath != null
      || origin.assetCategory
      || projectItemIds.length > 0;
    if (isProjectArtOrigin) {
      if (!projectItemIds.length && !origin.promptId) return;
      for (const asset of assets) {
        try {
          await attachProjectArtAsset({
            itemIds: projectItemIds,
            promptId: origin.promptId,
            asset,
          });
        } catch (err) {
          notify(err.message || `Could not link ${asset.kind} to Project Art`);
        }
      }
      return;
    }

    if (!origin.conceptId) return;
    for (const asset of assets) {
      try {
        await conceptLibraryAttachGeneratedAsset({
          conceptId: origin.conceptId,
          promptId: origin.promptId,
          areaId: origin.areaId,
          asset,
        });
      } catch (err) {
        notify(err.message || `Could not link ${asset.kind} to concept`);
      }
    }
  }, [notify]);

  const stagedIsVideo = ui.staging?.media === 'video'
    || ui.job?.media === 'video'
    || /\.(mp4|webm|mov)$/i.test(ui.staging?.fileName || '');
  // The view follows the task (Mode), so a video task shows the video preview, actions and
  // edit tools before anything is generated. Only a result of the same kind is shown in it;
  // a leftover image stays staged and returns when the Mode switches back.
  const isVideoResult = ui.mode ? isOpenArtVideoMode(ui.mode) : stagedIsVideo;

  const onImportTexture = useCallback(async () => {
    try {
      const dest = await pickAiAssetDestination({
        title: 'Import texture',
        kindRoot: 'Project Content/Textures',
        packageName: suggestConceptTitle(ui.prompt) || 'OpenArt Texture',
      });
      if (!dest) return;
      const result = await openArtImportTexture({ folder: dest.primaryFolder });
      await attachOriginIfAny(result);
      await refreshRegistry();
      if (result.texture?.id) selectAsset(result.texture.id);
      patch({ contentFolder: 'Project Content/Textures' });
      setStatus(`Imported texture ${result.texture?.id}`);
      const cleanup = result.cleanupError ? `, but its background was not removed: ${result.cleanupError}` : '';
      notify(`Imported texture “${result.texture?.name || result.texture?.id}”${cleanup}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [attachOriginIfAny, notify, patch, refreshRegistry, selectAsset, setStatus, ui.prompt]);

  const onImportVideo = useCallback(async () => {
    try {
      const dest = await pickAiAssetDestination({
        title: 'Import video',
        kindRoot: 'Videos',
        packageName: suggestConceptTitle(ui.prompt) || 'OpenArt Video',
      });
      if (!dest) return;
      const result = await openArtImportVideo({ folder: dest.primaryFolder });
      await refreshRegistry();
      if (result.asset?.id) selectAsset(result.asset.id);
      patch({ contentFolder: 'Videos' });
      setStatus(`Imported video ${result.asset?.id}`);
      notify(`Imported video “${result.asset?.name || result.asset?.id}”`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, patch, refreshRegistry, selectAsset, setStatus, ui.prompt]);

  const onCreateMaterial = useCallback(async () => {
    try {
      const pendingFace = getFaceTextureIntent();
      const dest = await pickAiAssetDestination({
        title: pendingFace ? 'Accept to face' : 'Create material',
        kindRoot: 'Project Content/Textures',
        packageName: suggestConceptTitle(ui.prompt) || 'OpenArt Material',
        hasCompanions: true,
      });
      if (!dest) return;
      const result = await openArtCreateMaterial({
        folder: dest.textureFolder,
        materialFolder: dest.materialFolder,
      });
      await attachOriginIfAny(result);
      await refreshRegistry();
      if (result.material?.id) selectAsset(result.material.id);
      patch({ contentFolder: 'Materials' });

      if (pendingFace && result.material?.id) {
        const applied = applyFaceTextureMaterial(result.material.id);
        if (applied.ok) {
          requestEditorWorkspace('level');
          const faceLabel = applied.intent?.surfaceId || pendingFace.surfaceId;
          setStatus(`Applied material ${result.material.id} to face ${faceLabel}`);
          notify(
            `Accepted to face ${faceLabel}: material “${result.material?.name || result.material?.id}”`,
          );
          return;
        }
        notify(
          `Material created, but could not assign to face (${applied.reason || 'unknown'})`,
        );
      }

      setStatus(`Created material ${result.material?.id}`);
      notify(`Created material “${result.material?.name || result.material?.id}”`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [attachOriginIfAny, notify, patch, refreshRegistry, selectAsset, setStatus, ui.prompt]);

  const hasResult = Boolean(ui.staging?.stagingId || ui.previewUrl)
    && stagedIsVideo === isVideoResult;
  const generationOrigin = aiUi.generationOrigin;
  // Prefer the folder from Send-to-Generation; otherwise save into Project Art root.
  const artSaveFolder = aiUi.artSaveTargetFolder != null
    ? aiUi.artSaveTargetFolder
    : (generationOrigin?.folderPath != null ? generationOrigin.folderPath : '');
  const canSaveProjectArt = Boolean(
    !isVideoResult && hasResult && ui.staging?.stagingId && !ui.busy,
  );
  const tileHorizontal = Boolean(aiUi.promptComposition?.tileHorizontal);
  const tileVertical = Boolean(aiUi.promptComposition?.tileVertical);
  const [previewMode, setPreviewMode] = useState('single'); // single | tile3x1
  const showTilePreview = hasResult && !isVideoResult && tileHorizontal && !tileVertical;

  const onSaveToProjectArt = useCallback(async () => {
    if (!ui.staging?.stagingId) return;
    try {
      const submittedPrompt = getOpenArtComposedPrompt() || ui.prompt;
      const origin = getAiAssetsUiState().generationOrigin;
      const dest = await pickAiAssetDestination({
        title: 'Save to Project Art',
        kindRoot: 'Project Art',
        packageName: suggestConceptTitle(ui.prompt) || 'OpenArt',
        folders: [
          'Project Art',
          'Project Art/AI Assets',
          artSaveFolder ? `Project Art/${artSaveFolder}` : '',
        ].filter(Boolean),
      });
      if (!dest) return;
      const folderPath = String(dest.primaryFolder || '').replace(/^Project Art\/?/, '');
      await projectArtSaveFromStaging({
        folderPath,
        stagingId: ui.staging.stagingId,
        title: suggestConceptTitle(ui.prompt),
        promptId: origin?.promptId || null,
        itemIds: origin?.itemIds || null,
        metadata: {
          generationPrompt: submittedPrompt,
          originalGenerationPrompt: submittedPrompt,
          tags: origin?.tags || [],
        },
        provenance: {
          source: 'openart',
          provider: 'openart',
          modelId: ui.modelId,
          mode: ui.mode,
          stagingId: ui.staging.stagingId,
          jobId: ui.job?.jobId || null,
          generationId: ui.job?.generationId || null,
          formValues: { ...ui.formValues },
          tileHorizontal: Boolean(aiUi.promptComposition?.tileHorizontal),
          tileVertical: Boolean(aiUi.promptComposition?.tileVertical),
          characterPose: aiUi.promptComposition?.characterPose || '',
          includeObjects: aiUi.promptComposition?.includeObjects !== false,
          // Template the user generated from (current selection wins over the handoff origin).
          promptTemplateId: aiUi.selectedPromptTemplateId || origin?.promptTemplateId || null,
          assetCategory: aiUi.selectedPromptTemplateId || origin?.assetCategory
            || origin?.promptTemplateId || null,
          sourceRegion: origin?.sourceRegion || null,
          sourceItemId: origin?.sourceItemId || null,
          croppedReference: origin?.croppedReference || null,
          finalPrompt: submittedPrompt,
          savedAt: new Date().toISOString(),
        },
      });
      setArtSaveTargetFolder(null);
      clearGenerationOrigin();
      await openProjectArtFolder(folderPath).catch(() => {});
      requestEditorWorkspace('projectArt');
      setStatus('Saved to Project Art Library');
      notify(
        folderPath
          ? `Saved to Project Art / ${folderPath}`
          : 'Saved to Project Art Library',
      );
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [aiUi.promptComposition, aiUi.selectedPromptTemplateId, artSaveFolder, notify, setStatus, ui]);

  const phaseLabel = describePhase(ui);
  const generationProgress = openArtGenerationProgress({
    phase: ui.phase,
    busyStartedAt: ui.busyStartedAt,
    now: progressNow,
    isVideo: isVideoResult,
    jobStatus: ui.job?.status || null,
  });
  const thumbSize = Number(aiUi.resultsThumbSize) || RESULTS_THUMB_SIZE_DEFAULT;
  const [chromeH, setChromeH] = useState(110);
  const chromeDrag = useRef(null);

  const onChromeHandleDown = useCallback((e) => {
    e.preventDefault();
    chromeDrag.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startH: chromeH,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
  }, [chromeH]);

  const onChromeHandleMove = useCallback((e) => {
    const drag = chromeDrag.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    // Drag handle down → more chrome; up → more canvas.
    const next = clamp(drag.startH - (e.clientY - drag.startY), 96, 320);
    setChromeH(next);
  }, []);

  const onChromeHandleUp = useCallback((e) => {
    if (!chromeDrag.current) return;
    chromeDrag.current = null;
    e.currentTarget.classList.remove('is-dragging');
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  const onSendToMeshy = useCallback(async () => {
    if (!hasResult || !ui.previewUrl) return;
    try {
      const { sendOpenArtResultToMeshy } = await import('../projectArt/generationHandoff.js');
      const templateId = aiUi.selectedPromptTemplateId
        || aiUi.generationOrigin?.promptTemplateId
        || aiUi.generationOrigin?.assetCategory
        || null;
      const res = await sendOpenArtResultToMeshy({
        previewUrl: ui.previewUrl,
        title: templateId === 'character' ? 'OpenArt character reference' : 'OpenArt 3D reference',
        provenance: {
          openArtJobId: ui.job?.id || ui.job?.jobId || null,
          prompt: getOpenArtComposedPrompt() || ui.prompt,
          generationOrigin: {
            ...(aiUi.generationOrigin || {}),
            promptTemplateId: templateId,
            assetCategory: templateId || aiUi.generationOrigin?.assetCategory || null,
            characterPose: aiUi.promptComposition?.characterPose || '',
            includeObjects: aiUi.promptComposition?.includeObjects !== false,
          },
        },
      });
      if (res?.message) {
        setStatus(res.message);
        notify(res.message);
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    hasResult, ui.previewUrl, ui.job, ui.prompt, aiUi.generationOrigin,
    aiUi.selectedPromptTemplateId, aiUi.promptComposition, setStatus, notify,
  ]);

  const onSendToTripo = useCallback(async () => {
    if (!hasResult || !ui.previewUrl) return;
    try {
      const { sendOpenArtResultToTripo } = await import('../projectArt/generationHandoff.js');
      const res = await sendOpenArtResultToTripo({
        previewUrl: ui.previewUrl,
        title: 'OpenArt Tripo reference',
        provenance: {
          openArtJobId: ui.job?.id || ui.job?.jobId || null,
          prompt: getOpenArtComposedPrompt() || ui.prompt,
          generationOrigin: aiUi.generationOrigin || null,
        },
      });
      if (res?.message) {
        setStatus(res.message);
        notify(res.message, { dialog: false });
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [hasResult, ui.previewUrl, ui.job, ui.prompt, aiUi.generationOrigin, setStatus, notify]);

  const openResultsContextMenu = useCallback((event) => {
    openFromEvent(event, [
      {
        id: 'import-texture',
        label: isVideoResult ? 'Import to Videos' : 'Import Texture',
        disabled: !hasResult || ui.busy,
        onSelect: () => { if (isVideoResult) onImportVideo(); else onImportTexture(); },
      },
      {
        id: 'create-material',
        label: 'Create Material',
        disabled: isVideoResult || !hasResult || ui.busy,
        onSelect: () => { onCreateMaterial(); },
      },
      {
        id: 'save-project-art',
        label: 'Save to Project Art',
        disabled: !canSaveProjectArt,
        onSelect: () => { onSaveToProjectArt(); },
      },
      {
        id: 'edit-image',
        label: EDIT_IMAGE_LABEL,
        disabled: isVideoResult || !hasResult || !ui.previewUrl,
        onSelect: () => {
          editImage(imageSourceFromOpenArt({
            previewUrl: ui.previewUrl,
            fileName: ui.staging?.fileName || undefined,
            stagingId: ui.staging?.stagingId || null,
            generationPrompt: getOpenArtComposedPrompt() || ui.prompt || '',
            originalGenerationPrompt: aiUi.generationOrigin?.finalPrompt
              || getOpenArtComposedPrompt()
              || ui.prompt
              || '',
            provenanceFinalPrompt: aiUi.generationOrigin?.finalPrompt || '',
          }));
        },
      },
      {
        id: 'send-whiteboard',
        label: SEND_TO_WHITEBOARD_LABEL,
        disabled: isVideoResult || !hasResult || !ui.previewUrl || ui.busy,
        onSelect: () => {
          void sendUrlImageToWhiteboard({
            sourceUrl: ui.previewUrl,
            title: suggestConceptTitle(ui.prompt) || 'OpenArt result',
            registry,
            refreshRegistry,
            setWorkspace,
          }).then((res) => {
            if (res?.message) notify(res.message);
          }).catch((err) => notify(err.message || String(err)));
        },
      },
      {
        id: 'send-meshy',
        label: 'Send to Meshy',
        disabled: isVideoResult || !hasResult || ui.busy,
        onSelect: () => { onSendToMeshy(); },
      },
      {
        id: 'send-tripo',
        label: 'Send to Tripo',
        disabled: isVideoResult || !hasResult || ui.busy,
        onSelect: () => { onSendToTripo(); },
      },
      { id: 'sep-discard', separator: true },
      {
        id: 'discard',
        label: 'Discard',
        danger: true,
        disabled: !hasResult && !ui.estimate,
        onSelect: () => {
          openArtDiscardResult();
          setStatus('OpenArt result discarded');
        },
      },
    ]);
  }, [
    openFromEvent, hasResult, isVideoResult, ui.busy, ui.estimate,
    canSaveProjectArt, onImportTexture, onImportVideo, onCreateMaterial,
    onSaveToProjectArt, onSendToMeshy, onSendToTripo, setStatus, ui.previewUrl,
    ui.prompt, ui.staging?.fileName, ui.staging?.stagingId, aiUi.generationOrigin,
    registry, refreshRegistry, setWorkspace, notify,
  ]);

  return (
    <div
      className="bb-openart-results"
      style={{
        '--bb-results-thumb-size': `${thumbSize}px`,
        // The video edit tools need more room than the thumbnail row (6 rows).
        '--bb-results-chrome-h': `${Math.max(
          chromeH,
          isVideoResult ? VIDEO_TOOLS_MIN_CHROME_H : thumbSize + IMAGE_TOOLS_MIN_CHROME_H,
        )}px`,
      }}
    >
      <div className="bb-openart-results__toolbar">
        <span className="bb-field-caption">Status</span>
        <span className={`bb-openart-results__phase${ui.phase === 'failed' ? ' is-bad' : ''}`}>
          {phaseLabel}
        </span>
        {showTilePreview && (
          <div className="bb-openart-results__preview-modes" role="group" aria-label="Result preview mode">
            <button
              type="button"
              className={`bb-btn bb-btn--ghost${previewMode === 'single' ? ' is-active' : ''}`}
              aria-pressed={previewMode === 'single'}
              onClick={() => setPreviewMode('single')}
              title="Show single generated texture"
            >
              Single
            </button>
            <button
              type="button"
              className={`bb-btn bb-btn--ghost${previewMode === 'tile3x1' ? ' is-active' : ''}`}
              aria-pressed={previewMode === 'tile3x1'}
              onClick={() => setPreviewMode('tile3x1')}
              title="Show 3×1 horizontal tiling preview"
            >
              3×1 Tile
            </button>
          </div>
        )}
      </div>
      {generationProgress ? (
        <div
          className="bb-openart-results__progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={generationProgress.percent}
          aria-label={generationProgress.label}
        >
          <div className="bb-openart-results__progress-bar">
            <div
              className="bb-openart-results__progress-fill"
              style={{ width: `${generationProgress.percent}%` }}
            />
          </div>
          <span className="bb-openart-results__progress-label">
            {generationProgress.label}
            {' '}
            ({generationProgress.percent}%)
          </span>
        </div>
      ) : null}

      <div
        className="bb-openart-results__stage"
        onContextMenu={openResultsContextMenu}
      >
        <PreviewCanvasViewport className="bb-openart-results__preview-frame">
          {hasResult && previewMode === 'tile3x1' && showTilePreview ? (
            <div
              className="bb-openart__tile-preview is-3x1"
              aria-label="3 by 1 horizontal tiling preview"
            >
              {[0, 1, 2].map((i) => (
                <img
                  key={i}
                  className="bb-openart__tile-preview-cell"
                  src={ui.previewUrl}
                  alt=""
                  draggable={false}
                  onContextMenu={openResultsContextMenu}
                />
              ))}
            </div>
          ) : hasResult && isVideoResult ? (
            <video
              ref={videoRef}
              className="bb-openart__preview-video"
              src={ui.previewUrl}
              controls
              playsInline
              preload="metadata"
              aria-label="OpenArt video preview"
              onContextMenu={openResultsContextMenu}
            />
          ) : hasResult ? (
            <img
              className="bb-openart__preview-img"
              src={ui.previewUrl}
              alt="OpenArt generation preview"
              draggable={false}
              onContextMenu={openResultsContextMenu}
            />
          ) : (
            <GenerationFramePreview
              className="bb-gen-frame-preview--stage"
              aspectRatio={ui.formValues?.aspectRatio || ui.formValues?.aspect_ratio || '1:1'}
              resolution={ui.formValues?.resolution || (isVideoResult ? '' : '1K')}
              media={isVideoResult ? 'video' : 'image'}
              width={ui.formValues?.width}
              height={ui.formValues?.height}
              tileHorizontal={tileHorizontal}
              tileVertical={tileVertical}
            />
          )}
        </PreviewCanvasViewport>
      </div>

      {/* Actions under the preview so they stay above the app status bar. */}
      <div className="bb-openart-results__bar">
        <div className="bb-openart__result-actions">
          {isVideoResult ? (
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              disabled={!hasResult || ui.busy}
              onClick={onImportVideo}
              {...helpProps(
                'openart.importVideo',
                !hasResult ? 'Generate a video first.' : null,
              )}
            >
              Import to Videos
            </button>
          ) : (
            <>
              <button
                type="button"
                className="bb-btn bb-btn--primary"
                disabled={!hasResult || ui.busy}
                onClick={onImportTexture}
                {...helpProps(
                  'openart.importTexture',
                  !hasResult ? 'Generate a result first.' : null,
                )}
              >
                Import Texture
              </button>
              <button
                type="button"
                className={faceIntent ? 'bb-btn bb-btn--primary' : 'bb-btn'}
                disabled={!hasResult || ui.busy}
                onClick={onCreateMaterial}
                {...helpProps(
                  faceIntent ? 'openart.acceptToFace' : 'openart.createMaterial',
                  !hasResult ? 'Generate a result first.' : null,
                )}
              >
                {faceIntent ? `Accept to Face (${faceIntent.surfaceId})` : 'Create Material'}
              </button>
            </>
          )}
          {!isVideoResult && (
            <button
              type="button"
              className="bb-btn"
              disabled={!canSaveProjectArt}
              title={
                !canSaveProjectArt
                  ? 'Generate an image result first, then save into Project Art'
                  : (artSaveFolder
                    ? `Save into Project Art / ${artSaveFolder}`
                    : 'Save into Project Art Library (root)')
              }
              onClick={onSaveToProjectArt}
              {...helpProps(
                'openart.saveProjectArt',
                !canSaveProjectArt
                  ? 'Generate an image result first.'
                  : null,
              )}
            >
              Save to Project Art
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--ghost bb-btn--icon"
            disabled={!hasResult && !ui.estimate}
            title="Discard result"
            aria-label="Discard result"
            onClick={() => {
              openArtDiscardResult();
              setStatus('OpenArt result discarded');
            }}
            {...helpProps('openart.discard')}
          >
            ×
          </button>
        </div>

        <label
          className="bb-openart-results__size"
          title="Thumbnail size"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="bb-muted">Size</span>
          <input
            type="range"
            className="bb-openart-results__size-slider"
            min={RESULTS_THUMB_SIZE_MIN}
            max={RESULTS_THUMB_SIZE_MAX}
            step={4}
            value={thumbSize}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onWheel={(e) => e.preventDefault()}
            onChange={(e) => setResultsThumbSize(Number(e.target.value))}
            aria-label="Thumbnail size"
          />
          <span className="bb-openart-results__size-value">{thumbSize}</span>
        </label>
      </div>

      <div
        className="bb-resize-h bb-openart-results__chrome-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize results strip"
        title="Drag to resize preview vs results strip"
        onPointerDown={onChromeHandleDown}
        onPointerMove={onChromeHandleMove}
        onPointerUp={onChromeHandleUp}
        onPointerCancel={onChromeHandleUp}
      />

      <div className="bb-openart-results__chrome">
        {isVideoResult ? (
          <OpenArtVideoTools
            key={hasResult ? ui.staging?.stagingId : 'none'}
            videoRef={videoRef}
            staging={hasResult ? ui.staging : null}
            busy={ui.busy}
          />
        ) : (
        <>
        <div className="bb-openart-results__thumbs-wrap bb-openart-results__thumbs-wrap--above-tools">
          <div className="bb-openart-results__thumbs" aria-label="Generation results">
            {hasResult ? (
              <button
                type="button"
                className="bb-openart-results__thumb is-active"
                title="Result 1"
                onContextMenu={openResultsContextMenu}
              >
                <img
                  src={ui.previewUrl}
                  alt=""
                  draggable={false}
                  onContextMenu={(e) => {
                    // Ensure nested img never shows the browser image menu.
                    suppressNativeImageMenu(e);
                    openResultsContextMenu(e);
                  }}
                />
                <span>1</span>
              </button>
            ) : (
              [1, 2, 3, 4].map((n) => (
                <div key={n} className="bb-openart-results__thumb is-placeholder" aria-hidden>
                  <span>{n}</span>
                </div>
              ))
            )}
            <span className="bb-muted bb-openart-results__thumbs-note">Results</span>
          </div>
        </div>
        {/* Edit tools show automatically for an image result, in the same strip as the video tools. */}
        <OpenArtImageTools
          key={hasResult ? `${ui.staging?.stagingId}:${ui.staging?.editVersion || 0}` : 'none'}
          staging={hasResult ? ui.staging : null}
          previewUrl={hasResult ? ui.previewUrl : null}
          busy={ui.busy}
        />
        </>
        )}

        {ui.imported?.texture && (
          <div className="bb-muted bb-openart__imported">
            Imported {ui.imported.texture.id}
            {ui.imported.material ? ` → material ${ui.imported.material.id}` : ''}
          </div>
        )}

        {(ui.job || ui.staging || ui.estimate || generationOrigin) && (
          <details className="bb-openart-results__meta">
            <summary>Generation details</summary>
            <dl className="bb-openart-meta">
              {ui.estimate?.estimateId && (
                <>
                  <dt>Estimate</dt>
                  <dd>{ui.estimate.estimateId}</dd>
                </>
              )}
              {ui.estimate?.totalCredits != null && (
                <>
                  <dt>Cost</dt>
                  <dd>{ui.estimate.totalCredits} credits</dd>
                </>
              )}
              {ui.job?.jobId && (
                <>
                  <dt>Job</dt>
                  <dd>{ui.job.jobId}</dd>
                </>
              )}
              {ui.job?.generationId && (
                <>
                  <dt>Generation</dt>
                  <dd>{ui.job.generationId}</dd>
                </>
              )}
              {ui.staging?.stagingId && (
                <>
                  <dt>Staging</dt>
                  <dd>{ui.staging.stagingId}</dd>
                </>
              )}
              {ui.staging?.fileName && (
                <>
                  <dt>File</dt>
                  <dd>{ui.staging.fileName}</dd>
                </>
              )}
              {ui.modelId && (
                <>
                  <dt>Model</dt>
                  <dd>{ui.modelId}</dd>
                </>
              )}
              {ui.mode && (
                <>
                  <dt>Mode</dt>
                  <dd>{ui.mode}</dd>
                </>
              )}
              {generationOrigin?.conceptId && (
                <>
                  <dt>Origin concept</dt>
                  <dd>{generationOrigin.conceptId}</dd>
                </>
              )}
              {generationOrigin?.promptId && (
                <>
                  <dt>Origin prompt</dt>
                  <dd>{generationOrigin.promptId}</dd>
                </>
              )}
              {generationOrigin?.areaId && (
                <>
                  <dt>Origin area</dt>
                  <dd>{generationOrigin.areaId}</dd>
                </>
              )}
              {Array.isArray(generationOrigin?.itemIds) && generationOrigin.itemIds.length > 0 && (
                <>
                  <dt>Origin items</dt>
                  <dd>{generationOrigin.itemIds.join(', ')}</dd>
                </>
              )}
              {generationOrigin?.folderPath != null && (
                <>
                  <dt>Save folder</dt>
                  <dd>{generationOrigin.folderPath || '(root)'}</dd>
                </>
              )}
              {generationOrigin?.assetCategory && (
                <>
                  <dt>Asset category</dt>
                  <dd>{generationOrigin.assetCategory}</dd>
                </>
              )}
              {generationOrigin?.promptTemplateId && (
                <>
                  <dt>Prompt template</dt>
                  <dd>{generationOrigin.promptTemplateId}</dd>
                </>
              )}
              {generationOrigin?.sourceRegion && (
                <>
                  <dt>Source region</dt>
                  <dd>
                    {generationOrigin.sourceRegion.title || generationOrigin.sourceItemId || 'region'}
                    {` — x ${Math.round((generationOrigin.sourceRegion.x || 0) * 100)}%, y ${Math.round((generationOrigin.sourceRegion.y || 0) * 100)}%, ${Math.round((generationOrigin.sourceRegion.width || 0) * 100)}% × ${Math.round((generationOrigin.sourceRegion.height || 0) * 100)}%`}
                  </dd>
                </>
              )}
              {generationOrigin?.croppedReference?.stagingId && (
                <>
                  <dt>Cropped reference</dt>
                  <dd>{generationOrigin.croppedReference.stagingId}</dd>
                </>
              )}
            </dl>
            {(generationOrigin?.finalPrompt || ui.prompt) && (
              <div className="bb-openart__final-prompt">
                <div className="bb-field-caption">Final submitted prompt</div>
                <pre className="bb-openart__final-prompt-text">
                  {generationOrigin?.finalPrompt || getOpenArtComposedPrompt()}
                </pre>
              </div>
            )}
          </details>
        )}
      </div>
    </div>
  );
}

/** Smallest results-strip height that shows every video edit row without scrolling. */
const VIDEO_TOOLS_MIN_CHROME_H = 210;
/** Room for the image edit rows (5 rows + footer) below the thumbnail row, which adds its own height. */
const IMAGE_TOOLS_MIN_CHROME_H = 222;

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function describePhase(ui) {
  switch (ui.phase) {
    case 'connecting': return 'Connecting to OpenArt CLI…';
    case 'ready': return 'Ready';
    case 'estimating': return 'Estimating cost…';
    case 'estimated': return `Estimate ready (${ui.estimate?.totalCredits ?? '?'} credits)`;
    case 'submitting': return 'Submitting generation…';
    case 'running': return `Running (${ui.job?.status || '…'})`;
    case 'completed': return 'Completed';
    case 'failed': return ui.error || 'Failed';
    default: return ui.phase;
  }
}

function suggestConceptTitle(promptText) {
  const cleaned = String(promptText || '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(' ');
  return cleaned || 'Generated concept';
}
