import { helpProps } from '../../../ui/hoverHelp/helpProps.js';
import { openArtSetPrompt } from '../openArtUiStore.js';

export function OpenArtPromptSection({
  ui,
  promptSource,
  setPromptSource,
  onSavePrompt,
  videoMode,
  tileHorizontal,
  tileVertical,
  onTileChange,
  showFinalPreview,
  composedPrompt,
}) {
  return (
    <>
      <label className="bb-field bb-openart__prompt-field" {...helpProps('openart.prompt')}>
        <span className="bb-field-caption">Prompt</span>
        <textarea
          className="bb-input bb-ai-prompt bb-openart__prompt"
          rows={6}
          value={ui.prompt}
          disabled={ui.busy}
          placeholder="Describe the asset to generate…"
          onChange={(e) => {
            openArtSetPrompt(e.target.value);
            if (promptSource) setPromptSource('edited');
          }}
        />
      </label>
      <div className="bb-openart__template-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={ui.busy || !ui.prompt?.trim()}
          onClick={onSavePrompt}
          {...helpProps(
            'openart.savePrompt',
            !ui.prompt?.trim() ? 'Enter a prompt first.' : null,
          )}
        >
          Save Prompt
        </button>
      </div>

      {!videoMode && (
      <div
        className="bb-openart__tiling"
        role="group"
        aria-label="Tiling options"
        {...helpProps('openart.tiling')}
      >
        <label className="bb-field bb-field--row bb-openart__tiling-option">
          <input
            type="checkbox"
            checked={tileHorizontal}
            disabled={ui.busy}
            onChange={(e) => onTileChange({ tileHorizontal: e.target.checked })}
          />
          <span className="bb-field-caption">Tile Horizontal</span>
        </label>
        <label className="bb-field bb-field--row bb-openart__tiling-option">
          <input
            type="checkbox"
            checked={tileVertical}
            disabled={ui.busy}
            onChange={(e) => onTileChange({ tileVertical: e.target.checked })}
          />
          <span className="bb-field-caption">Tile Vertical</span>
        </label>
      </div>
      )}

      {showFinalPreview && (
        <div className="bb-openart__final-prompt">
          <div className="bb-field-caption">Final submitted prompt</div>
          <pre className="bb-openart__final-prompt-text">
            {composedPrompt || '(empty prompt)'}
          </pre>
        </div>
      )}
    </>
  );
}
