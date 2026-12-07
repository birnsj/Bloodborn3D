import { helpProps } from '../../../ui/hoverHelp/helpProps.js';
import { openArtModeLabel } from '../../../providers/openart/openArtModes.js';

export function OpenArtFooter({
  ui,
  cliSubmittable,
  canEstimate,
  canGenerate,
  onEstimate,
  onGenerate,
}) {
  return (
    <div className="bb-openart-controls__footer">
      <div className="bb-openart__estimate">
        <div>
          <div className="bb-field-caption">Estimated cost</div>
          <div className="bb-openart__credits">
            {ui.estimate?.totalCredits != null
              ? `${ui.estimate.totalCredits} credits`
              : '—'}
          </div>
          {ui.estimate?.costConfig && (
            <div className="bb-muted bb-openart__config">
              {Object.entries(ui.estimate.costConfig).map(([k, v]) => `${k}=${v}`).join(' · ')}
            </div>
          )}
        </div>
        <div className="bb-openart__actions">
          <button
            type="button"
            className="bb-btn"
            disabled={!canEstimate}
            onClick={onEstimate}
            {...helpProps('openart.estimate', !canEstimate ? 'Connect OpenArt and set a prompt first.' : null)}
          >
            Estimate
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--primary bb-btn--spend"
            disabled={!canGenerate}
            onClick={onGenerate}
            title="Requires explicit spend approval"
            {...helpProps(
              'openart.generate',
              !cliSubmittable
                ? `CLI cannot submit ${openArtModeLabel(ui.mode)} yet.`
                : (!canGenerate ? 'Estimate/connect and set a prompt first. Spend requires confirmation.' : null),
            )}
          >
            {ui.phase === 'submitting' || ui.phase === 'running' ? 'Generating…' : 'Generate…'}
          </button>
        </div>
      </div>
    </div>
  );
}
