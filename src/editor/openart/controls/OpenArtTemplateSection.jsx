import { useEditorContextMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import {
  helpProps,
  tutorialProps,
} from '../../../ui/hoverHelp/helpProps.js';
import {
  clearSelectedRegion,
  setPromptComposition,
  setSelectedRegion,
} from '../../aiAssets/aiAssetsUiStore.js';
import { useSendToWhiteboard } from '../../canvas/useSendToWhiteboard.js';
import { MESHY_POSE_MODES } from '../../../providers/meshy/meshyModels.js';
import {
  ASSET_CATEGORIES,
  describeRegionCoords,
} from '../../projectArt/promptTemplates.js';
import { openArtClearEstimate } from '../openArtUiStore.js';
import { RegionPreview } from './RegionPreview.jsx';

export function OpenArtTemplateSection({
  ui,
  aiUi,
  templateId,
  template,
  constraintSummary,
  characterPose,
  includeObjects,
  activeRegion,
  regionCropSrc,
  regionSourceSrc,
  instruction,
  setInstruction,
  promptSource,
  onTemplateChange,
  onComposePrompt,
  setStatus,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const { urlMenuItem } = useSendToWhiteboard();

  return (
    <div className="bb-openart__templates" {...tutorialProps('openart.promptTemplate')}>
      <span className="bb-field-caption">Prompt Templates</span>
      <label className="bb-field">
        <span className="bb-field-caption">Template</span>
        <select
          className="bb-select"
          value={templateId}
          disabled={ui.busy}
          onChange={onTemplateChange}
        >
          {ASSET_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </label>
      {template && (
        <p className="bb-muted bb-openart__template-help">
          {template.description}
          {constraintSummary ? ` Constraints: ${constraintSummary}.` : ''}
        </p>
      )}

      {templateId === 'character' && (
        <div className="bb-openart__character-options" {...tutorialProps('openart.characterOptions')}>
          <label className="bb-field">
            <span className="bb-field-caption">Pose</span>
            <select
              className="bb-select"
              value={characterPose}
              disabled={ui.busy}
              onChange={(e) => {
                setPromptComposition({ characterPose: e.target.value });
                openArtClearEstimate();
              }}
            >
              {MESHY_POSE_MODES.map((p) => (
                <option key={p.id || 'default'} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>
          <label className="bb-field bb-field--row">
            <input
              type="checkbox"
              checked={includeObjects}
              disabled={ui.busy}
              onChange={(e) => {
                setPromptComposition({ includeObjects: e.target.checked });
                openArtClearEstimate();
              }}
            />
            <span className="bb-field-caption">Include objects (weapons / held props)</span>
          </label>
          <p className="bb-muted bb-openart__template-help">
            Pose and Include objects are baked into Compose Prompt for Character sketches
            headed to Meshy.
          </p>
        </div>
      )}

      {activeRegion && (
        <div className="bb-openart__template-region">
          <div className="bb-openart__template-region-body">
            <RegionPreview
              cropSrc={regionCropSrc}
              sourceSrc={regionSourceSrc}
              region={activeRegion}
              staged={Boolean(aiUi.generationOrigin?.croppedReference?.stagingId)}
              onContextMenu={(event) => {
                openFromEvent(event, [
                  urlMenuItem(
                    regionCropSrc || regionSourceSrc,
                    activeRegion?.title || 'Selected region',
                  ),
                  {
                    id: 'clear-region',
                    label: 'Clear Region',
                    onSelect: () => {
                      clearSelectedRegion();
                      setStatus('Cleared selected region');
                    },
                  },
                ]);
              }}
            />
            <div className="bb-openart__template-region-meta">
              <div>
                <strong>Selected region:</strong>
                {' '}
                {activeRegion.title}
                {' — '}
                {describeRegionCoords(activeRegion)}
                {aiUi.generationOrigin?.croppedReference?.stagingId
                  ? ' (cropped reference staged for OpenArt)'
                  : ''}
              </div>
              {aiUi.selectedRegion && (
                <input
                  className="bb-input"
                  value={activeRegion.description || ''}
                  disabled={ui.busy}
                  placeholder="Optional note about the region (e.g. carved stone frieze)…"
                  onChange={(e) => setSelectedRegion({
                    ...aiUi.selectedRegion,
                    description: e.target.value,
                  })}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <label className="bb-field">
        <span className="bb-field-caption">Instructions (optional)</span>
        <textarea
          className="bb-input bb-ai-prompt bb-openart__prompt"
          rows={3}
          value={instruction}
          disabled={ui.busy}
          placeholder="Optional extra direction — the reference image carries material detail…"
          onChange={(e) => setInstruction(e.target.value)}
        />
      </label>

      <div className="bb-openart__template-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={ui.busy}
          onClick={onComposePrompt}
          {...helpProps('openart.generatePrompt')}
        >
          Compose Prompt
        </button>
      </div>
      <p className="bb-muted bb-openart__template-help">
        Tiling language is appended from the checkboxes below. Attached reference images are submitted with the prompt — no separate vision pass.
      </p>
      {promptSource === 'template' && (
        <div className="bb-openart__banner">
          Prompt composed from template. The image model interprets any attached reference directly.
        </div>
      )}
    </div>
  );
}
