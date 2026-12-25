import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  clearSelectedRegion,
  getAiAssetsUiState,
  setSelectedRegion,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  addItemsAsGenerationReferences,
  sendProjectArtToGeneration,
  sendProjectArtToMeshy,
  sendProjectArtToTripo,
  sendRegionToGeneration,
} from './generationHandoff.js';
import { buildImageMenuItems } from './projectArtMenus.js';
import {
  openProjectArtPreviewImageMenu,
  projectArtRegionToolActive,
} from './projectArtPreviewImageMenu.js';
import { DetailMetaRow } from './projectArtPanelChrome.jsx';
import {
  PROJECT_ART_DETAIL_TABS,
  clamp,
  formatArtDate,
  summarizeFormValues,
} from './projectArtPanelHelpers.js';
import {
  describeRegionCoords,
  getPromptTemplate,
} from './promptTemplates.js';
import {
  projectArtCreatePrompt,
  projectArtFullImageUrl,
  projectArtPreviewUrl,
  projectArtUpdateItem,
} from './projectArtStore.js';
import { ProjectArtRegionOverlay } from './ProjectArtRegionOverlay.jsx';
import { regionWithMovedCorner } from './regionCorners.js';

export function ArtPreviewDetail({
  item,
  selectedItems,
  trayRefs,
  selectedTemplateId,
  currentFolder,
  collections = [],
  busy,
  notify,
  setStatus,
  openFromEvent,
  runItemAction,
}) {
  const [draft, setDraft] = useState(null);
  const [activeTab, setActiveTab] = useState('details');
  const [workingPrompt, setWorkingPrompt] = useState('');
  const [savedPromptId, setSavedPromptId] = useState(null);
  const [regionMode, setRegionMode] = useState(false);
  const [editMode, setEditMode] = useState(false);
  // Normalized region (0..1 of natural image size) for the current item.
  const [region, setRegion] = useState(null);
  // Live rectangle while dragging (same normalized units).
  const [dragRegion, setDragRegion] = useState(null);
  const imgRef = useRef(null);
  const dragStartRef = useRef(null);

  useEffect(() => {
    setDraft(item ? {
      ...item,
      tags: [...(item.tags || [])],
    } : null);
    const saved = item?.generationPrompt || item?.originalGenerationPrompt || '';
    setWorkingPrompt(saved);
    setSavedPromptId(item?.associatedPromptIds?.[0] || null);
    setActiveTab('details');
    // Regions belong to one item: restore a stored region for this item (e.g.
    // after switching workspace tabs), otherwise clear.
    setRegionMode(false);
    setEditMode(false);
    setDragRegion(null);
    dragStartRef.current = null;
    const stored = getAiAssetsUiState().selectedRegion;
    if (stored && item?.id && stored.itemId === item.id) {
      setRegion(stored);
    } else {
      setRegion(null);
      clearSelectedRegion();
    }
  }, [item?.id]);

  // Map a pointer event to normalized coords of the image content box
  // (object-fit: contain letterboxes inside the element rect).
  const pointToNormalized = useCallback((event) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    const left = rect.left + (rect.width - w) / 2;
    const top = rect.top + (rect.height - h) / 2;
    return {
      x: clamp((event.clientX - left) / w, 0, 1),
      y: clamp((event.clientY - top) / h, 0, 1),
    };
  }, []);

  const rectFromPoints = (a, b) => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  });

  const onStagePointerDown = useCallback((event) => {
    if (!regionMode || event.button !== 0) return;
    const point = pointToNormalized(event);
    if (!point) return;
    event.preventDefault();
    dragStartRef.current = point;
    setDragRegion({ ...point, width: 0, height: 0 });
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [regionMode, pointToNormalized]);

  const onStagePointerMove = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    const point = pointToNormalized(event);
    if (point) setDragRegion(rectFromPoints(start, point));
  }, [pointToNormalized]);

  const onStagePointerUp = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    dragStartRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      // ignore
    }
    const point = pointToNormalized(event);
    setDragRegion(null);
    if (!point || !item) return;
    const rect = rectFromPoints(start, point);
    // Ignore accidental clicks; keep the previous region.
    if (rect.width < 0.01 || rect.height < 0.01) return;
    const img = imgRef.current;
    const committed = {
      itemId: item.id,
      relativePath: item.relativePath,
      title: item.title,
      ...rect,
      naturalWidth: img?.naturalWidth || 0,
      naturalHeight: img?.naturalHeight || 0,
    };
    setRegion(committed);
    setSelectedRegion(committed);
    setRegionMode(false);
    setEditMode(false);
  }, [pointToNormalized, item]);

  const onCornerMove = useCallback((index, event) => {
    const point = pointToNormalized(event);
    if (!point) return;
    setRegion((prev) => {
      if (!prev) return prev;
      const next = regionWithMovedCorner(prev, index, point);
      if (next !== prev) setSelectedRegion(next);
      return next;
    });
  }, [pointToNormalized]);

  const onClearRegion = useCallback(() => {
    setRegion(null);
    setDragRegion(null);
    setEditMode(false);
    dragStartRef.current = null;
    clearSelectedRegion();
  }, []);

  // Image content-box metrics for region overlays (avoid reading refs during render).
  const [imageLayout, setImageLayout] = useState(null);
  const bumpLayout = useCallback(() => {
    const img = imgRef.current;
    if (!img?.naturalWidth || !img.clientWidth || !img.clientHeight) {
      setImageLayout(null);
      return;
    }
    const scale = Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight);
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    setImageLayout({
      w,
      h,
      offX: img.offsetLeft + (img.clientWidth - w) / 2,
      offY: img.offsetTop + (img.clientHeight - h) / 2,
    });
  }, []);
  const hasDraft = Boolean(draft);
  useEffect(() => {
    const img = imgRef.current;
    if (!hasDraft || !img || typeof ResizeObserver === 'undefined') return undefined;
    bumpLayout();
    const observer = new ResizeObserver(bumpLayout);
    observer.observe(img);
    return () => observer.disconnect();
  }, [item?.id, hasDraft, bumpLayout]);

  const prov = item?.provenance || {};
  const assetCategory = prov.assetCategory || 'environment_concept';
  const tileH = Boolean(prov.tileHorizontal);
  const tileV = Boolean(prov.tileVertical);
  const originalPrompt = item?.originalGenerationPrompt || prov.finalPrompt || '';
  const promptForSend = (workingPrompt || item?.generationPrompt || item?.originalGenerationPrompt || '').trim();
  const filename = item ? (item.relativePath?.split('/').pop() || item.title) : '';
  const folderLocation = item?.relativePath?.includes('/')
    ? item.relativePath.slice(0, item.relativePath.lastIndexOf('/'))
    : '(root)';
  const url = item
    ? (projectArtFullImageUrl(item) || projectArtPreviewUrl(item))
    : null;
  const refTargets = useMemo(
    () => (selectedItems.length ? selectedItems : (item ? [item] : [])),
    [selectedItems, item],
  );

  const onSavePrompt = useCallback(async () => {
    if (!workingPrompt.trim()) {
      notify('Nothing to save — enter a prompt first');
      return;
    }
    try {
      if (item?.id) {
        await projectArtUpdateItem(item.id, { generationPrompt: workingPrompt });
        setDraft((prev) => (prev ? { ...prev, generationPrompt: workingPrompt } : prev));
      }
      const res = await projectArtCreatePrompt({
        name: `${item?.title || filename || 'Asset'} prompt`,
        promptText: workingPrompt,
        assetCategory,
        tileHorizontal: tileH,
        tileVertical: tileV,
        itemIds: item?.id ? [item.id] : [],
        category: 'other',
      });
      setSavedPromptId(res.promptId || null);
      setStatus('Prompt saved with image');
    } catch (err) {
      notify(err.message);
    }
  }, [workingPrompt, assetCategory, tileH, tileV, notify, setStatus, item, filename]);

  const onSendToGeneration = useCallback(async () => {
    try {
      const res = await sendProjectArtToGeneration({
        promptText: promptForSend,
        items: refTargets,
        trayRefs,
        folderPath: currentFolder || '',
        promptId: savedPromptId || item?.associatedPromptIds?.[0] || null,
        assetCategory,
        tileHorizontal: tileH,
        tileVertical: tileV,
      });
      if (res?.message) setStatus(res.message);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    promptForSend, refTargets, trayRefs, currentFolder, savedPromptId, item,
    assetCategory, tileH, tileV, notify, setStatus,
  ]);

  const onSendRegion = useCallback(async () => {
    if (!item || !region) return;
    try {
      // Prefer the Asset Generation template selection — never the source
      // concept's provenance category (that describes the old bedroom scene).
      const templateId = [selectedTemplateId, 'wall_texture']
        .find((id) => id && getPromptTemplate(id));
      const res = await sendRegionToGeneration({
        item,
        region,
        templateId,
        // Tiling comes from template suggestedDefaults / Asset Generation checkboxes.
        folderPath: currentFolder || '',
        promptId: savedPromptId || item.associatedPromptIds?.[0] || null,
      });
      const message = res?.message || 'Region sent to Asset Generation';
      setStatus(message);
      notify(message);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [
    item, region, selectedTemplateId, currentFolder, savedPromptId, notify, setStatus,
  ]);

  const onUseAsReference = useCallback(() => {
    const res = addItemsAsGenerationReferences(refTargets);
    if (res.added) {
      setStatus(res.added === 1 ? 'Added to Generation References' : `Added ${res.added} references`);
    }
  }, [refTargets, setStatus]);

  const onSendToMeshy = useCallback(async () => {
    if (!item) return;
    try {
      const res = await sendProjectArtToMeshy({
        item,
        region: region || null,
        folderPath: currentFolder || '',
      });
      const message = res?.message || 'Sent to Meshy';
      setStatus(message);
      notify(message);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [item, region, currentFolder, notify, setStatus]);

  const onSendToTripo = useCallback(async () => {
    if (!item) return;
    try {
      const res = await sendProjectArtToTripo({
        item,
        region: region || null,
        folderPath: currentFolder || '',
      });
      const message = res?.message || 'Sent to Tripo';
      setStatus(message);
      notify(message, { dialog: false });
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [item, region, currentFolder, notify, setStatus]);

  if (!item || !draft) {
    return <div className="bb-muted">Select an image to preview.</div>;
  }

  return (
    <div className="bb-project-art-detail">
      <div className="bb-project-art-detail__hero">
        {url ? (
          <div
            className={`bb-project-art-detail__hero-stage${
              regionMode ? ' bb-project-art-detail__region-mode' : ''
            }${editMode ? ' is-editing' : ''}`}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onPointerCancel={onStagePointerUp}
            onContextMenu={(event) => {
              // RMB opens the image menu; Select Region / Edit Region stay LMB-only.
              openProjectArtPreviewImageMenu(event, {
                regionToolActive: projectArtRegionToolActive({
                  regionMode,
                  editMode,
                  drawing: Boolean(dragRegion),
                }),
                openFromEvent: (openFromEvent && runItemAction) ? openFromEvent : null,
                items: (openFromEvent && runItemAction)
                  ? buildImageMenuItems({
                    item,
                    multiCount: selectedItems.some((s) => s.id === item.id)
                      ? Math.max(1, selectedItems.length)
                      : 1,
                    collections,
                    run: (action, extra) => runItemAction(action, item, extra),
                  })
                  : null,
              });
            }}
          >
            <img
              ref={imgRef}
              className="bb-project-art-detail__preview"
              src={url}
              alt={item.title}
              draggable={false}
              onLoad={bumpLayout}
            />
            <ProjectArtRegionOverlay
              region={dragRegion || region}
              imageLayout={imageLayout}
              drawing={Boolean(dragRegion)}
              editMode={editMode && !dragRegion}
              onCornerPointerMove={onCornerMove}
            />
          </div>
        ) : (
          <div className="bb-project-art-detail__preview-empty bb-muted">No preview</div>
        )}
        {url && (
          <div className="bb-project-art-detail__hero-tools">
            <button
              type="button"
              className={`bb-btn bb-btn--ghost${regionMode ? ' is-active' : ''}`}
              disabled={busy}
              aria-pressed={regionMode}
              title="Drag on the image to select a region"
              onClick={() => {
                setEditMode(false);
                setRegionMode((on) => !on);
              }}
              {...tutorialProps('projectArt.region.select')}
            >
              {regionMode ? 'Drawing… (drag on image)' : 'Select Region'}
            </button>
            {region && (
              <button
                type="button"
                className={`bb-btn bb-btn--ghost${editMode ? ' is-active' : ''}`}
                aria-pressed={editMode}
                onClick={() => {
                  setRegionMode(false);
                  setEditMode((on) => !on);
                }}
                {...tutorialProps('projectArt.region.edit')}
              >
                {editMode ? 'Editing corners…' : 'Edit Region'}
              </button>
            )}
            {region && (
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                onClick={onClearRegion}
                {...tutorialProps('projectArt.region.clear')}
              >
                Clear Region
              </button>
            )}
          </div>
        )}
      </div>

      <header className="bb-project-art-detail__header">
        <span className="bb-project-art-detail__filename" title={item.relativePath}>
          {filename}
        </span>
        <button
          type="button"
          className={`bb-btn bb-btn--ghost bb-project-art-detail__fav-btn${
            draft.favorite ? ' is-on' : ''
          }`}
          disabled={busy}
          aria-label={draft.favorite ? 'Remove favorite' : 'Add favorite'}
          title={draft.favorite ? 'Remove favorite' : 'Add favorite'}
          onClick={() => {
            const favorite = !draft.favorite;
            setDraft({ ...draft, favorite });
            projectArtUpdateItem(item.id, { favorite }).catch((err) => notify(err.message));
          }}
        >
          {draft.favorite ? '★' : '☆'}
        </button>
      </header>

      <div
        className="bb-project-art-detail__tabs"
        role="tablist"
        aria-label="Preview sections"
        {...tutorialProps('projectArt.detail.tabs')}
      >
        {PROJECT_ART_DETAIL_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={`bb-project-art-detail__tab${activeTab === tab ? ' is-active' : ''}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'details' ? 'Details' : tab === 'prompt' ? 'Prompt' : 'Generation'}
          </button>
        ))}
      </div>

      <div className="bb-project-art-detail__scroll">
        {activeTab === 'details' && (
          <div className="bb-project-art-detail__meta">
            <DetailMetaRow label="Filename" value={filename} />
            <DetailMetaRow label="Location" value={folderLocation} />
            <div className="bb-project-art-detail__rating">
              <span className="bb-field-caption">Rating</span>
              <div className="bb-project-art-detail__stars">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`bb-project-art-detail__star${(draft.rating || 0) >= n ? ' is-on' : ''}`}
                    disabled={busy}
                    onClick={() => {
                      const rating = draft.rating === n ? 0 : n;
                      setDraft({ ...draft, rating });
                      projectArtUpdateItem(item.id, { rating }).catch((err) => notify(err.message));
                    }}
                  >
                    ★
                  </button>
                ))}
              </div>
            </div>
            <label className="bb-field">
              <span className="bb-field-caption">Tags</span>
              <input
                className="bb-input"
                value={(draft.tags || []).join(', ')}
                disabled={busy}
                onChange={(e) => setDraft({
                  ...draft,
                  tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean),
                })}
                onBlur={() => {
                  projectArtUpdateItem(item.id, { tags: draft.tags })
                    .catch((err) => notify(err.message));
                }}
              />
            </label>
            <label className="bb-field">
              <span className="bb-field-caption">Description</span>
              <textarea
                className="bb-input bb-openart__prompt"
                rows={4}
                value={draft.description || ''}
                disabled={busy}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                onBlur={() => {
                  projectArtUpdateItem(item.id, { description: draft.description })
                    .catch((err) => notify(err.message));
                }}
              />
            </label>
            <div className="bb-project-art-detail__meta-grid">
              <DetailMetaRow label="Type" value="Concept" />
              <DetailMetaRow label="Created" value={formatArtDate(item.createdAt || item.updatedAt)} />
              <DetailMetaRow label="Model" value={prov.modelId || prov.model} />
              <DetailMetaRow label="Generation ID" value={prov.generationId} />
              <DetailMetaRow label="Provider" value={prov.provider} />
            </div>
          </div>
        )}

        {activeTab === 'prompt' && (
          <div className="bb-project-art-detail__prompt">
            <p className="bb-muted bb-project-art-detail__hint">
              Optional. Send to OpenArt transfers a saved prompt when present; otherwise compose in Asset Generation.
            </p>
            <label className="bb-field">
              <span className="bb-field-caption">Working generation prompt</span>
              <textarea
                className="bb-input bb-openart__prompt"
                rows={10}
                value={workingPrompt}
                disabled={busy}
                onChange={(e) => setWorkingPrompt(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="bb-btn"
              disabled={busy || !workingPrompt.trim()}
              onClick={onSavePrompt}
            >
              Save Prompt
            </button>
          </div>
        )}

        {activeTab === 'generation' && (
          <div className="bb-project-art-detail__generation">
            <div className="bb-project-art-detail__meta-grid">
              {originalPrompt ? (
                <div className="bb-project-art-detail__meta-row">
                  <span className="bb-field-caption">Original prompt</span>
                  <pre className="bb-project-art-detail__original-text">{originalPrompt}</pre>
                </div>
              ) : null}
              <DetailMetaRow label="Provider" value={prov.provider} />
              <DetailMetaRow label="Model" value={prov.modelId || prov.model} />
              <DetailMetaRow label="Mode" value={prov.mode} />
              <DetailMetaRow label="Generation ID" value={prov.generationId} />
              <DetailMetaRow label="Job ID" value={prov.jobId || prov.openArtJobId} />
              <DetailMetaRow label="Staging ID" value={prov.stagingId || prov.stagingPath} />
              <DetailMetaRow label="Settings" value={summarizeFormValues(prov.formValues)} />
              <DetailMetaRow
                label="Tiling"
                value={
                  prov.tileHorizontal || prov.tileVertical
                    ? [
                      prov.tileHorizontal ? 'Horizontal' : null,
                      prov.tileVertical ? 'Vertical' : null,
                    ].filter(Boolean).join(', ')
                    : null
                }
              />
              <DetailMetaRow label="Asset category" value={prov.assetCategory} />
              <DetailMetaRow label="Prompt template" value={prov.promptTemplateId} />
              <DetailMetaRow
                label="Source region"
                value={prov.sourceRegion
                  ? `${prov.sourceRegion.title || prov.sourceItemId || ''} — ${describeRegionCoords(prov.sourceRegion)}`
                  : null}
              />
              <DetailMetaRow
                label="Cropped reference"
                value={prov.croppedReference?.stagingId
                  || prov.croppedReference?.fileName
                  || prov.croppedReference?.originalName
                  || null}
              />
            </div>
            <span className="bb-field-caption">Source references</span>
            {trayRefs.length ? (
              <div className="bb-project-art__tray-strip">
                {trayRefs.map((ref) => {
                  const rurl = projectArtPreviewUrl(ref.relativePath);
                  return (
                    <div key={ref.id} className="bb-project-art__tray-thumb" title={ref.title}>
                      {rurl ? <img src={rurl} alt="" /> : <span className="bb-muted">?</span>}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="bb-muted">
                Reference images for this item are managed in the Generation References tray below the gallery.
              </p>
            )}
          </div>
        )}
      </div>

      <footer className="bb-project-art-detail__footer">
        <div className="bb-project-art-detail__actions">
          <button
            type="button"
            className="bb-btn"
            disabled={busy || !refTargets.length}
            onClick={onUseAsReference}
            {...tutorialProps('projectArt.action.useAsReference')}
          >
            Use as Reference
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={busy || !refTargets.length}
            onClick={onSendToGeneration}
            {...tutorialProps('projectArt.action.sendToGeneration')}
          >
            Send to OpenArt
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={busy || !region}
            title={region ? 'Crop the selected region and send it as an OpenArt image reference' : 'Select a region on the preview first'}
            onClick={onSendRegion}
            {...tutorialProps('projectArt.action.sendRegion')}
          >
            Send Region to OpenArt
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={busy || !item}
            onClick={onSendToMeshy}
            {...tutorialProps('projectArt.action.sendToMeshy')}
          >
            {region ? 'Send Region to Meshy' : 'Send to Meshy'}
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={busy || !item}
            onClick={onSendToTripo}
          >
            {region ? 'Send Region to Tripo' : 'Send to Tripo'}
          </button>
        </div>
      </footer>
    </div>
  );
}
