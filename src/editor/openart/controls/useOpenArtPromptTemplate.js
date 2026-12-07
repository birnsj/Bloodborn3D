import { useCallback, useEffect, useMemo, useState } from 'react';
import { openArtStagingPreviewUrl } from '../../../io/openArtClient.js';
import {
  getAiAssetsUiState,
  setPromptComposition,
  setSelectedPromptTemplateId,
} from '../../aiAssets/aiAssetsUiStore.js';
import { composeGenerationPrompt } from '../../aiAssets/promptComposition.js';
import {
  assembleRegionTemplatePrompt,
  composeTemplateAssetPrompt,
  describeRegionCoords,
  getPromptTemplate,
  summarizeTemplateConstraints,
} from '../../projectArt/promptTemplates.js';
import {
  projectArtCreatePrompt,
  projectArtPreviewUrl,
  projectArtUpdateItem,
} from '../../projectArt/projectArtStore.js';
import {
  openArtClearEstimate,
  openArtSetPrompt,
} from '../openArtUiStore.js';

/** Prompt templates, tiling / character composition, region handoff and Save Prompt. */
export function useOpenArtPromptTemplate({ ui, aiUi, notify, setStatus, confirm }) {
  const [instruction, setInstruction] = useState('');

  const [promptSource, setPromptSource] = useState(null);

  // Region handoff seeds a template-composed prompt — mark it so template
  // changes can confirm before overwriting intentional edits.
  useEffect(() => {
    if (aiUi.generationOrigin?.croppedReference?.stagingId
      && aiUi.generationOrigin?.promptTemplateId) {
      setPromptSource('template');
    }
  }, [
    aiUi.generationOrigin?.croppedReference?.stagingId,
    aiUi.generationOrigin?.promptTemplateId,
  ]);

  const tileHorizontal = Boolean(aiUi.promptComposition?.tileHorizontal);
  const tileVertical = Boolean(aiUi.promptComposition?.tileVertical);
  const characterPose = String(aiUi.promptComposition?.characterPose || '');
  const includeObjects = aiUi.promptComposition?.includeObjects !== false;
  const composedPrompt = useMemo(
    () => composeGenerationPrompt({
      prompt: ui.prompt,
      tileHorizontal,
      tileVertical,
    }),
    [ui.prompt, tileHorizontal, tileVertical],
  );
  const showFinalPreview = Boolean(ui.prompt?.trim())
    || tileHorizontal
    || tileVertical;

  const onTileChange = useCallback((patch) => {
    setPromptComposition(patch);
    openArtClearEstimate();
  }, []);

  // Memoized so the `|| []` fallback is not a new array each render (it is a callback dependency).
  const trayRefs = useMemo(() => aiUi.generationReferences || [], [aiUi.generationReferences]);

  // Template selection is shared via the store so Project Art handoff can preselect it.
  const templateId = [aiUi.selectedPromptTemplateId, aiUi.generationOrigin?.promptTemplateId, 'environment_concept']
    .find((id) => id && getPromptTemplate(id));
  const template = getPromptTemplate(templateId);
  const constraintSummary = summarizeTemplateConstraints(template);
  // Fall back to the origin's region so the summary survives Project Art selection changes.
  const activeRegion = aiUi.selectedRegion || aiUi.generationOrigin?.sourceRegion || null;
  const regionCropSrc = aiUi.generationOrigin?.croppedReference?.stagingId
    ? openArtStagingPreviewUrl(aiUi.generationOrigin.croppedReference.stagingId)
    : null;
  const regionSourceSrc = activeRegion?.relativePath
    ? projectArtPreviewUrl(activeRegion.relativePath)
    : null;

  const buildTemplatePromptText = useCallback((nextTemplateId = templateId) => {
    const referenceTitles = trayRefs.map((r) => r.title).filter(Boolean);
    const hasCroppedRef = Boolean(
      aiUi.generationOrigin?.croppedReference?.absolutePath
      || ui.referenceStagingPath,
    );
    // Tiling is left to the checkboxes: composeGenerationPrompt appends it at submit time.
    const common = {
      instruction,
      tileHorizontal,
      tileVertical,
      referenceTitles,
      includeTiling: false,
      characterPose,
      includeObjects,
    };
    const result = (activeRegion || hasCroppedRef)
      ? assembleRegionTemplatePrompt({
        ...common,
        templateId: nextTemplateId,
        itemTitle: activeRegion?.title || referenceTitles[0] || '',
        regionDescription: activeRegion
          ? [activeRegion.description, describeRegionCoords(activeRegion)]
            .filter(Boolean)
            .join('; ')
          : '',
      })
      : composeTemplateAssetPrompt({ ...common, templateId: nextTemplateId });
    return {
      promptText: String(result.promptText || '').trim(),
      usedRegion: Boolean(activeRegion || hasCroppedRef),
    };
  }, [
    trayRefs, templateId, instruction, tileHorizontal, tileVertical, characterPose,
    includeObjects, activeRegion, aiUi.generationOrigin, ui.referenceStagingPath,
  ]);

  const applyTemplatePrompt = useCallback(async ({
    nextTemplateId = templateId,
    confirmIfEdited = false,
    quiet = false,
  } = {}) => {
    try {
      const { promptText, usedRegion } = buildTemplatePromptText(nextTemplateId);
      if (!promptText) {
        notify('Could not compose a prompt from this template');
        return false;
      }
      const current = String(ui.prompt || '').trim();
      if (
        confirmIfEdited
        && promptSource === 'edited'
        && current
        && current !== promptText
      ) {
        const ok = await confirm(
          'Replace your edited prompt with the template composition?',
          {
            title: 'Replace prompt',
            confirmLabel: 'Replace',
            cancelLabel: 'Keep edits',
            tone: 'warning',
          },
        );
        if (!ok) return false;
      }
      openArtSetPrompt(promptText);
      openArtClearEstimate();
      setPromptSource('template');
      if (!quiet) {
        notify(
          usedRegion
            ? 'Prompt composed — reference image supplies visual detail'
            : 'Prompt composed from template',
        );
      }
      return true;
    } catch (err) {
      notify(err.message || String(err));
      return false;
    }
  }, [
    buildTemplatePromptText, templateId, ui.prompt, promptSource,
    confirm, notify,
  ]);

  const onComposePrompt = useCallback(() => {
    applyTemplatePrompt({ confirmIfEdited: false });
  }, [applyTemplatePrompt]);

  const onTemplateChange = useCallback(async (event) => {
    const id = event.target.value;
    setSelectedPromptTemplateId(id);
    const next = getPromptTemplate(id);
    if (next?.suggestedDefaults
      && (typeof next.suggestedDefaults.tileHorizontal === 'boolean'
        || typeof next.suggestedDefaults.tileVertical === 'boolean')) {
      setPromptComposition({
        ...(typeof next.suggestedDefaults.tileHorizontal === 'boolean'
          ? { tileHorizontal: next.suggestedDefaults.tileHorizontal }
          : {}),
        ...(typeof next.suggestedDefaults.tileVertical === 'boolean'
          ? { tileVertical: next.suggestedDefaults.tileVertical }
          : {}),
      });
      openArtClearEstimate();
    }
    await applyTemplatePrompt({
      nextTemplateId: id,
      confirmIfEdited: true,
      quiet: false,
    });
  }, [applyTemplatePrompt]);

  const onSavePrompt = useCallback(async () => {
    const promptText = String(ui.prompt || '').trim();
    if (!promptText) {
      notify('Nothing to save — enter a prompt first');
      return;
    }
    try {
      const origin = getAiAssetsUiState().generationOrigin;
      const sourceItemId = origin?.sourceItemId || null;
      const itemIds = sourceItemId
        ? [sourceItemId]
        : trayRefs.map((r) => r.id).filter(Boolean);
      const res = await projectArtCreatePrompt({
        name: `${template?.label || 'Asset'} prompt`,
        promptText,
        assetCategory: templateId,
        tileHorizontal,
        tileVertical,
        itemIds,
        category: 'other',
      });
      if (sourceItemId) {
        await projectArtUpdateItem(sourceItemId, { generationPrompt: promptText });
      }
      setStatus(
        res?.promptId ? 'Prompt saved to Project Art' : 'Prompt saved',
      );
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [ui.prompt, template, templateId, tileHorizontal, tileVertical, trayRefs, notify, setStatus]);

  return {
    instruction,
    setInstruction,
    promptSource,
    setPromptSource,
    tileHorizontal,
    tileVertical,
    characterPose,
    includeObjects,
    composedPrompt,
    showFinalPreview,
    onTileChange,
    trayRefs,
    templateId,
    template,
    constraintSummary,
    activeRegion,
    regionCropSrc,
    regionSourceSrc,
    onComposePrompt,
    onTemplateChange,
    onSavePrompt,
  };
}
