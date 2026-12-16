import { useEffect, useMemo, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getAiAssetsUiState,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import {
  isOpenArtCliSubmittableMode,
  isOpenArtVideoMode,
  listOpenArtCatalogModes,
  modelsSupportingMode,
  openArtModeLabel,
  openArtNeedsReference,
} from '../../providers/openart/openArtModes.js';
import {
  getOpenArtUiState,
  openArtConnect,
  openArtSetFormValue,
  openArtSetMode,
  openArtSetModel,
  subscribeOpenArtUi,
} from './openArtUiStore.js';
import { SchemaField } from './schemaForm.jsx';
import { partitionPrimaryForLayout } from './schemaFormKeys.js';
import { shortModeLabel } from './controls/modeLabels.js';
import { useOpenArtReference } from './controls/useOpenArtReference.js';
import { useOpenArtSpend } from './controls/useOpenArtSpend.js';
import { useOpenArtPromptTemplate } from './controls/useOpenArtPromptTemplate.js';
import { OpenArtStatusRow } from './controls/OpenArtStatusRow.jsx';
import { OpenArtTemplateSection } from './controls/OpenArtTemplateSection.jsx';
import { OpenArtLibraryRefs } from './controls/OpenArtLibraryRefs.jsx';
import { OpenArtPromptSection } from './controls/OpenArtPromptSection.jsx';
import { OpenArtReferenceField } from './controls/OpenArtReferenceField.jsx';
import { OpenArtFooter } from './controls/OpenArtFooter.jsx';

/**
 * Phase 2H.1C — OpenArt generation controls (center column).
 * Scrollable settings + sticky estimate / Generate footer.
 */
export function OpenArtControls() {
  const [ui, setUi] = useState(() => getOpenArtUiState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const { notify, setStatus } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const connectedRef = useRef(false);

  const {
    refInput,
    clearReference,
    onReferencePicked,
    onProjectArtItemsDropped,
    onOpenReferencePreview,
    referencePreviewSrc,
  } = useOpenArtReference({ ui, aiUi, notify, setStatus });
  const { onEstimate, onGenerate } = useOpenArtSpend({ confirm, notify, setStatus });
  const {
    instruction, setInstruction, promptSource, setPromptSource,
    tileHorizontal, tileVertical, characterPose, includeObjects,
    composedPrompt, showFinalPreview, onTileChange, trayRefs,
    templateId, template, constraintSummary, activeRegion,
    regionCropSrc, regionSourceSrc, onComposePrompt, onTemplateChange, onSavePrompt,
  } = useOpenArtPromptTemplate({ ui, aiUi, notify, setStatus, confirm });

  useEffect(() => subscribeOpenArtUi(setUi), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);

  useEffect(() => {
    if (connectedRef.current) return undefined;
    connectedRef.current = true;
    // Skip reconnect when a handoff already staged a reference (Image Editor / Project Art
    // region send). A second connect racing after seed used to leave Mode on text2image with
    // the reference field hidden.
    const seeded = getOpenArtUiState();
    if (seeded.referenceStagingPath && seeded.status?.ok && seeded.models?.length) {
      return undefined;
    }
    openArtConnect().catch(() => {});
    return undefined;
  }, []);

  const modes = useMemo(
    () => listOpenArtCatalogModes(ui.models),
    [ui.models],
  );
  const modelsForMode = useMemo(
    () => modelsSupportingMode(ui.models, ui.mode),
    [ui.models, ui.mode],
  );
  const cliSubmittable = isOpenArtCliSubmittableMode(ui.mode);
  const videoMode = isOpenArtVideoMode(ui.mode);
  const needsReference = openArtNeedsReference(ui.mode);

  const schemaProps = ui.form?.jsonSchema?.properties || {};
  const { count, compact, rest, advanced } = useMemo(
    () => partitionPrimaryForLayout(ui.form?.jsonSchema?.properties || {}),
    [ui.form],
  );

  const canEstimate = Boolean(ui.prompt?.trim())
    && !ui.busy
    && !ui.submitLocked
    && ui.status?.ok
    && (!needsReference || Boolean(ui.referenceStagingPath));
  const canGenerate = canEstimate
    && cliSubmittable
    && !ui.submitLocked
    && (ui.phase === 'estimated' || ui.phase === 'ready' || ui.phase === 'completed' || ui.phase === 'failed');

  // Always show the Meshy-style reference stage (drop / Import / Select Region).
  // Text modes treat it as optional — importing or dropping switches to an image mode.
  const referenceOptional = !needsReference
    && !schemaProps.image
    && !schemaProps.images
    && !schemaProps.referenceImage
    && !schemaProps.startFrame
    && !schemaProps.visualReferences;

  return (
    <div className="bb-openart-controls">
      <div className="bb-openart-controls__scroll">
        <OpenArtStatusRow ui={ui} notify={notify} />

        <OpenArtReferenceField
          ui={ui}
          refInput={refInput}
          referencePreviewSrc={referencePreviewSrc}
          clearReference={clearReference}
          onReferencePicked={onReferencePicked}
          onProjectArtItemsDropped={onProjectArtItemsDropped}
          onOpenReferencePreview={onOpenReferencePreview}
          optional={referenceOptional}
          notify={notify}
        />
        {trayRefs.length > 0 && (
          <OpenArtLibraryRefs trayRefs={trayRefs} setStatus={setStatus} notify={notify} />
        )}

        <label className="bb-field" {...helpProps('openart.mode')}>
          <span className="bb-field-caption">Mode</span>
          <select
            className="bb-select"
            value={ui.mode}
            disabled={ui.busy || !modes.length}
            onChange={(e) => openArtSetMode(e.target.value).catch((err) => notify(err.message))}
          >
            {modes.map((m) => (
              <option key={m.mode} value={m.mode} title={m.description || m.mode}>
                {shortModeLabel(m)}
              </option>
            ))}
          </select>
        </label>
        {!cliSubmittable && (
          <p className="bb-ai-controls__hint" {...helpProps('openart.modeCliLimit')}>
            Estimate works for {openArtModeLabel(ui.mode)}. Generate is blocked until the OpenArt CLI
            can select this mode (0.1.1 only submits text/image ↔ image/video).
          </p>
        )}

        <label className="bb-field" {...helpProps('openart.model')}>
          <span className="bb-field-caption">Model</span>
          <select
            className="bb-select"
            value={ui.modelId}
            disabled={ui.busy || !modelsForMode.length}
            onChange={(e) => openArtSetModel(e.target.value).catch((err) => notify(err.message))}
          >
            {modelsForMode.map((m) => (
              <option key={m.id} value={m.id}>{m.displayName || m.id}</option>
            ))}
          </select>
        </label>

        <OpenArtTemplateSection
          ui={ui}
          aiUi={aiUi}
          templateId={templateId}
          template={template}
          constraintSummary={constraintSummary}
          characterPose={characterPose}
          includeObjects={includeObjects}
          activeRegion={activeRegion}
          regionCropSrc={regionCropSrc}
          regionSourceSrc={regionSourceSrc}
          instruction={instruction}
          setInstruction={setInstruction}
          promptSource={promptSource}
          onTemplateChange={onTemplateChange}
          onComposePrompt={onComposePrompt}
          setStatus={setStatus}
        />

        <OpenArtPromptSection
          ui={ui}
          promptSource={promptSource}
          setPromptSource={setPromptSource}
          onSavePrompt={onSavePrompt}
          videoMode={videoMode}
          tileHorizontal={tileHorizontal}
          tileVertical={tileVertical}
          onTileChange={onTileChange}
          showFinalPreview={showFinalPreview}
          composedPrompt={composedPrompt}
        />

        {count.map((key) => (
          <SchemaField
            key={key}
            name={key}
            schema={schemaProps[key]}
            value={ui.formValues[key]}
            disabled={ui.busy}
            onChange={(v) => openArtSetFormValue(key, v)}
          />
        ))}

        {compact.length > 0 && (
          <div className="bb-openart__compact-row">
            {compact.map((key) => (
              <SchemaField
                key={key}
                name={key}
                schema={schemaProps[key]}
                value={ui.formValues[key]}
                disabled={ui.busy}
                onChange={(v) => openArtSetFormValue(key, v)}
              />
            ))}
          </div>
        )}

        {rest.map((key) => (
          <SchemaField
            key={key}
            name={key}
            schema={schemaProps[key]}
            value={ui.formValues[key]}
            disabled={ui.busy}
            onChange={(v) => openArtSetFormValue(key, v)}
          />
        ))}

        {advanced.map((key) => (
          <SchemaField
            key={key}
            name={key}
            schema={schemaProps[key]}
            value={ui.formValues[key]}
            disabled={ui.busy}
            onChange={(v) => openArtSetFormValue(key, v)}
            onPickFile={() => refInput.current?.click()}
            fileName={ui.referenceFileName}
          />
        ))}
      </div>

      <OpenArtFooter
        ui={ui}
        cliSubmittable={cliSubmittable}
        canEstimate={canEstimate}
        canGenerate={canGenerate}
        onEstimate={onEstimate}
        onGenerate={onGenerate}
      />
    </div>
  );
}
