import { useCallback, useEffect, useMemo, useState } from 'react';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { AI_PROVIDERS, getAiProvider } from '../aiAssets/providers.js';
import {
  addGenerationReferences,
  selectAiProvider,
  setSelectedPromptTemplateId,
} from '../aiAssets/aiAssetsUiStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  getOpenArtUiState,
  openArtApplySeed,
  openArtConnect,
} from '../openart/openArtUiStore.js';
import {
  openArtSupportsReferenceImages,
  preferReferenceMode,
} from '../projectArt/generation.js';
import { getProjectArtState } from '../projectArt/projectArtStore.js';
import { meshyApplySeed } from '../meshy/meshyUiStore.js';
import {
  tripoSetFormValue,
  tripoSetMode,
  tripoSetPrompt,
  tripoSetReference,
} from '../tripo/tripoUiStore.js';
import { beginLinkFromAiNode, updateItemFields } from './canvasActions.js';
import { linkedImageItemsFor, stageLinkedCanvasImages } from './canvasPromptRefs.js';
import { setCanvasMessage, useCanvasEditor } from './canvasStore.js';
import {
  composeCanvasPrompt,
  getCanvasPromptPurpose,
  isCanvasTextPurpose,
  modesForProvider,
  parseObjectListItems,
  purposesForProvider,
  resolveCanvasModeId,
} from './canvasPromptCompose.js';
import {
  effectiveSelectedObjectList,
  runOpenArtObjectListSheetFromCanvas,
  toggleObjectListSelection,
} from './canvasPromptSheet.js';
import { generateCanvasTextPrompt } from './canvasPromptText.js';
import {
  openCanvasAiWizard,
  wizardTargetForCanvasPurpose,
} from './canvasPromptWizard.js';

/** Providers that can take a prompt from a whiteboard AI node (no spend here). */
const CANVAS_GENERATE_PROVIDERS = AI_PROVIDERS.filter((p) => (
  p.id === 'openart'
  || p.id === 'comfyui'
  || p.id === 'tripo'
  || p.id === 'meshy'
));

/**
 * AI card: For / API / Mode / prompt / linked images / Generate — all on the node.
 * For options stay the full list when linking or switching API.
 */
export function CanvasPromptNode({
  item,
  onDragBarPointerDown,
  onResizePointerDown,
  onDelete,
}) {
  const { canvas } = useCanvasEditor();
  const { registry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const providerId = item.providerId || 'openart';
  const purposeOptions = useMemo(() => purposesForProvider(providerId), [providerId]);
  const modeOptions = useMemo(() => modesForProvider(providerId), [providerId]);
  const purpose = useMemo(
    () => getCanvasPromptPurpose(item.purposeId, providerId),
    [item.purposeId, providerId],
  );
  const linkedImages = useMemo(
    () => linkedImageItemsFor(canvas, item.id),
    [canvas, item.id],
  );
  const modeId = useMemo(
    () => resolveCanvasModeId(providerId, linkedImages.length, item.modeId),
    [providerId, linkedImages.length, item.modeId],
  );
  const [busy, setBusy] = useState(false);
  const [sheetProgress, setSheetProgress] = useState(null);
  const [draftText, setDraftText] = useState(null);
  const textValue = draftText !== null ? draftText : (item.text || '');
  const wizardTarget = useMemo(
    () => wizardTargetForCanvasPurpose(purpose.id),
    [purpose.id],
  );
  const textPurpose = isCanvasTextPurpose(purpose.id);
  const listItems = useMemo(
    () => (textPurpose ? parseObjectListItems(textValue) : []),
    [textPurpose, textValue],
  );
  const selectedItems = useMemo(
    () => effectiveSelectedObjectList(textValue, item.selectedListItems),
    [textValue, item.selectedListItems],
  );
  const selectedSet = useMemo(() => new Set(selectedItems), [selectedItems]);

  // Keep purpose valid (full list — rarely needed) and sync preferred mode when links change.
  useEffect(() => {
    if (!purposeOptions.some((p) => p.id === item.purposeId)) {
      updateItemFields(item.id, { purposeId: purpose.id });
    }
  }, [item.id, item.purposeId, purpose.id, purposeOptions]);

  useEffect(() => {
    if (item.modeId === modeId) return;
    updateItemFields(item.id, { modeId });
  }, [item.id, item.modeId, modeId]);

  const patch = useCallback((fields) => {
    updateItemFields(item.id, fields);
  }, [item.id]);

  const onProviderChange = (nextProvider) => {
    const nextMode = resolveCanvasModeId(nextProvider, linkedImages.length, '');
    patch({ providerId: nextProvider, modeId: nextMode });
  };

  const onGenerate = useCallback(async () => {
    const text = String(textValue || '').trim();
    if (!text && !linkedImages.length) {
      setCanvasMessage('Enter a prompt or link an image first.');
      return;
    }
    setBusy(true);
    setCanvasMessage(null);
    try {
      if (draftText !== null) {
        patch({ text: draftText });
        setDraftText(null);
      }

      // Object List (and other text purposes): LLM expand → write list onto the card.
      if (isCanvasTextPurpose(purpose.id)) {
        const result = await generateCanvasTextPrompt({
          purposeId: purpose.id,
          text,
          linkedImages,
          registry,
        });
        patch({
          text: result.reply,
          selectedListItems: null,
        });
        setDraftText(null);
        const via = result.provider === 'openai' ? 'OpenAI' : result.provider;
        setCanvasMessage(`Object list filled via ${via} (${result.model}). Check items → Sheet.`);
        return;
      }

      const provider = getAiProvider(providerId);
      if (!provider || provider.status === 'coming_soon') {
        setCanvasMessage(`${provider?.name || 'That provider'} is not available yet.`);
        return;
      }
      const composed = composeCanvasPrompt({
        purposeId: purpose.id,
        instruction: text || 'Use the linked reference image(s).',
        providerId,
      });
      selectAiProvider(providerId);
      setSelectedPromptTemplateId(composed.templateId);

      const staged = await stageLinkedCanvasImages(linkedImages, registry);
      if (staged.artItemIds.length) {
        const artState = getProjectArtState();
        const refs = staged.artItemIds.map((id) => (
          artState.library?.items?.find((x) => x.id === id)
          || artState.externalItemsById?.[id]
        )).filter(Boolean);
        if (refs.length) addGenerationReferences(refs);
      }

      const activeMode = resolveCanvasModeId(providerId, linkedImages.length, modeId);

      if (providerId === 'openart') {
        await openArtConnect().catch(() => {});
        let mode = activeMode === 'image2image' ? 'image2image' : 'text2image';
        if (staged.referenceStagingPath && mode === 'text2image') {
          const oa = getOpenArtUiState();
          const model = oa.imageModels.find((m) => m.id === oa.modelId);
          const availableModes = model?.modes?.image || [{ mode: 'text2image' }];
          const schemaProperties = oa.form?.jsonSchema?.properties || {};
          const supportsRefs = openArtSupportsReferenceImages({
            mode: oa.mode,
            schemaProperties,
            availableModes,
          });
          if (supportsRefs) {
            mode = preferReferenceMode({
              availableModes,
              currentMode: oa.mode,
              hasReference: true,
            }) || 'image2image';
          }
        }
        await openArtApplySeed({
          prompt: composed.promptText,
          mode,
          referenceFileName: staged.referenceFileName,
          referenceStagingPath: staged.referenceStagingPath,
          referenceStagingId: staged.referenceStagingId,
        });
      } else if (providerId === 'tripo') {
        tripoSetMode(activeMode);
        tripoSetPrompt(composed.promptText);
        if (purpose.id === 'character') {
          tripoSetFormValue('asset_category', 'character');
        } else if (purpose.id === 'prop' || purpose.id === 'model_3d_reference') {
          tripoSetFormValue('asset_category', 'prop');
        }
        if (staged.referenceStagingPath) {
          tripoSetReference({
            stagingPath: staged.referenceStagingPath,
            absolutePath: staged.referenceStagingPath,
            previewUrl: null,
            title: staged.referenceFileName || 'Board reference',
            source: 'canvas',
          });
        }
      } else if (providerId === 'meshy') {
        if (!staged.referenceStagingPath) {
          setCanvasMessage('Meshy needs a linked image — Link image first.');
          return;
        }
        meshyApplySeed({
          reference: {
            absolutePath: staged.referenceStagingPath,
            previewUrl: null,
            title: staged.referenceFileName || 'Board reference',
            source: 'canvas',
          },
          settings: {
            prompt: composed.promptText,
          },
        });
      }

      const linkNote = staged.count
        ? ` · ${staged.count} image${staged.count === 1 ? '' : 's'} linked`
        : '';
      setCanvasMessage(`${provider.name} seeded from AI node${linkNote} (Estimate in AI Assets).`);
    } catch (err) {
      setCanvasMessage(err?.message || 'Could not seed AI node.');
    } finally {
      setBusy(false);
    }
  }, [
    textValue, linkedImages, providerId, purpose.id, modeId, draftText, patch, registry,
  ]);

  const onToggleListItem = useCallback((label) => {
    const next = toggleObjectListSelection(textValue, item.selectedListItems, label);
    patch({ selectedListItems: next });
  }, [textValue, item.selectedListItems, patch]);

  const onSelectAllList = useCallback(() => {
    patch({ selectedListItems: null });
  }, [patch]);

  const onSelectNoneList = useCallback(() => {
    patch({ selectedListItems: [] });
  }, [patch]);

  const onSendSheet = useCallback(async () => {
    if (draftText !== null) {
      patch({ text: draftText });
      setDraftText(null);
    }
    const picked = effectiveSelectedObjectList(
      draftText !== null ? draftText : textValue,
      item.selectedListItems,
    );
    if (!picked.length) {
      setCanvasMessage('Check at least one object, then Sheet.');
      return;
    }
    setBusy(true);
    setCanvasMessage(null);
    setSheetProgress({ phase: 'seed', percent: 5, label: 'Starting…' });
    try {
      const res = await runOpenArtObjectListSheetFromCanvas({
        items: picked,
        linkedImages,
        registry,
        aiItem: item,
        confirm,
        onProgress: setSheetProgress,
      });
      if (res?.cancelled) {
        setCanvasMessage('Sheet cancelled.');
        return;
      }
      setCanvasMessage(
        `Object sheet on board (${res.count} props${res.credits != null ? ` · ${res.credits} credits` : ''}).`,
      );
    } catch (err) {
      setCanvasMessage(err?.message || 'Could not generate OpenArt sheet.');
    } finally {
      setBusy(false);
      setSheetProgress(null);
    }
  }, [draftText, textValue, item, linkedImages, registry, patch, confirm]);

  const onOpenWizard = useCallback(async () => {
    const text = String(textValue || '').trim();
    if (!text && !linkedImages.length) {
      setCanvasMessage('Enter a prompt or link an image first.');
      return;
    }
    if (!wizardTarget) {
      setCanvasMessage('Wizard needs For: Environment, Prop, Object List, 3D Model Reference, or Character.');
      return;
    }
    setBusy(true);
    setCanvasMessage(null);
    try {
      if (draftText !== null) {
        patch({ text: draftText });
        setDraftText(null);
      }
      const res = await openCanvasAiWizard({
        purposeId: purpose.id,
        text: text || 'Use the linked reference image(s).',
        providerId,
        linkedImages,
        registry,
      });
      setCanvasMessage(`Opened ${res.wizardTitle} wizard from AI node.`);
    } catch (err) {
      setCanvasMessage(err?.message || 'Could not open wizard.');
    } finally {
      setBusy(false);
    }
  }, [
    textValue, linkedImages, wizardTarget, purpose.id, providerId, draftText, patch, registry,
  ]);

  return (
    <div className="bb-canvas-prompt-node">
      <div
        className="bb-canvas-prompt-node__bar"
        onPointerDown={onDragBarPointerDown}
      >
        <span className="bb-canvas-prompt-node__title">AI</span>
        <button
          type="button"
          className="bb-canvas-prompt-node__delete"
          title="Delete"
          onClick={(e) => {
            e.stopPropagation();
            onDelete?.();
          }}
        >
          ×
        </button>
      </div>
      <div className="bb-canvas-prompt-node__row">
        <label className="bb-canvas-prompt-node__field">
          <span>For</span>
          <select
            className="bb-canvas-select"
            aria-label="Prompt purpose"
            value={purpose.id}
            disabled={busy}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => patch({ purposeId: e.target.value })}
          >
            {purposeOptions.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </label>
        {textPurpose ? (
          <label className="bb-canvas-prompt-node__field">
            <span>API</span>
            <select
              className="bb-canvas-select"
              aria-label="Text generation provider"
              value="openai"
              disabled
              onPointerDown={(e) => e.stopPropagation()}
            >
              <option value="openai">OpenAI (Settings)</option>
            </select>
          </label>
        ) : (
          <label className="bb-canvas-prompt-node__field">
            <span>API</span>
            <select
              className="bb-canvas-select"
              aria-label="Generation provider"
              value={providerId}
              disabled={busy}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onProviderChange(e.target.value)}
            >
              {CANVAS_GENERATE_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id} disabled={p.status === 'coming_soon'}>
                  {p.name}{p.status === 'coming_soon' ? ' (soon)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {!textPurpose ? (
        <div className="bb-canvas-prompt-node__row">
          <label className="bb-canvas-prompt-node__field bb-canvas-prompt-node__field--wide">
            <span>Mode</span>
            <select
              className="bb-canvas-select"
              aria-label="Generation mode"
              value={modeId}
              disabled={busy}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => patch({ modeId: e.target.value })}
            >
              {modeOptions.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </label>
        </div>
      ) : null}
      <textarea
        className={`bb-canvas-prompt-node__text${listItems.length ? ' is-compact' : ''}`}
        value={textValue}
        placeholder={purpose.placeholder}
        aria-label="Generation prompt"
        disabled={busy}
        onPointerDown={(e) => e.stopPropagation()}
        onFocus={() => setDraftText(item.text || '')}
        onChange={(e) => setDraftText(e.target.value)}
        onBlur={() => {
          if (draftText !== null && draftText !== (item.text || '')) {
            patch({ text: draftText, selectedListItems: null });
          }
          setDraftText(null);
        }}
      />
      {textPurpose && listItems.length > 0 ? (
        <div className="bb-canvas-prompt-node__checklist">
          <div className="bb-canvas-prompt-node__checklist-bar">
            <span>
              {selectedItems.length}/{listItems.length} selected
            </span>
            <span className="bb-canvas-prompt-node__checklist-actions">
              <button
                type="button"
                className="bb-canvas-btn bb-canvas-btn--quiet"
                disabled={busy}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onSelectAllList}
              >
                All
              </button>
              <button
                type="button"
                className="bb-canvas-btn bb-canvas-btn--quiet"
                disabled={busy}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onSelectNoneList}
              >
                None
              </button>
            </span>
          </div>
          <ul className="bb-canvas-prompt-node__checklist-list" role="list">
            {listItems.map((label, index) => {
              const id = `bb-canvas-list-${item.id}-${index}`;
              return (
                <li key={`${label}-${index}`}>
                  <label htmlFor={id} className="bb-canvas-prompt-node__check">
                    <input
                      id={id}
                      type="checkbox"
                      checked={selectedSet.has(label)}
                      disabled={busy}
                      onPointerDown={(e) => e.stopPropagation()}
                      onChange={() => onToggleListItem(label)}
                    />
                    <span>{label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <div className="bb-canvas-prompt-node__links">
        <span className="bb-canvas-prompt-node__link-count">
          {linkedImages.length
            ? `${linkedImages.length} image${linkedImages.length === 1 ? '' : 's'} linked`
            : 'No images linked'}
        </span>
        <button
          type="button"
          className="bb-canvas-btn"
          disabled={busy}
          title="Connect tool — click an image card next"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => beginLinkFromAiNode(item.id)}
        >
          Link image
        </button>
      </div>
      {sheetProgress ? (
        <div
          className="bb-canvas-prompt-node__progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(sheetProgress.percent)}
          aria-label={sheetProgress.label}
        >
          <div className="bb-canvas-prompt-node__progress-bar">
            <div
              className="bb-canvas-prompt-node__progress-fill"
              style={{ width: `${Math.max(0, Math.min(100, sheetProgress.percent))}%` }}
            />
          </div>
          <span className="bb-canvas-prompt-node__progress-label">
            {sheetProgress.label}
            {' '}
            ({Math.round(sheetProgress.percent)}%)
          </span>
        </div>
      ) : null}
      <div className="bb-canvas-prompt-node__footer">
        <button
          type="button"
          className="bb-canvas-btn"
          disabled={busy || !wizardTarget}
          title={wizardTarget
            ? 'Open AI Assets wizard with this brief and linked images (no spend)'
            : 'Pick For: Environment, Prop, Object List, 3D Model Reference, or Character'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => void onOpenWizard()}
        >
          Wizard
        </button>
        {textPurpose ? (
          <button
            type="button"
            className="bb-canvas-btn"
            disabled={busy || selectedItems.length === 0}
            title="Generate OpenArt object sheet on this board (approve credits; stays on Whiteboard)"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => void onSendSheet()}
          >
            Sheet
          </button>
        ) : null}
        <button
          type="button"
          className="bb-canvas-btn bb-canvas-prompt-node__go"
          disabled={busy}
          title={textPurpose
            ? 'Expand Object List via OpenAI / Local AI (Generate is the spend confirm)'
            : 'Seed AI Assets with this card (estimate before spending)'}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => void onGenerate()}
        >
          {busy ? '…' : 'Generate'}
        </button>
      </div>
      <button
        type="button"
        className="bb-canvas-prompt-node__resize"
        aria-label="Resize AI card"
        onPointerDown={onResizePointerDown}
      />
    </div>
  );
}
