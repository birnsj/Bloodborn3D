import { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT } from '../../assets/projectEngineContent.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

function ScopeField({ label, value, onChange, options, help }) {
  return (
    <label className="bb-field">
      <span className="bb-field__label">Scope</span>
      <select
        className="bb-select"
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
        {...help}
      >
        {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
      </select>
    </label>
  );
}

const aiScopeOptions = (allLabel) => [
  ['selected', 'Selected assets'],
  ['review', 'Needs Review assets'],
  ['all', allLabel],
];

export function LineProducerProposalsSection({
  scope, onScope, replaceManual, onReplaceManual, disabled, onGenerate, onOpenRules,
}) {
  return (
    <Collapsible title="Proposals" storageKey="lineProducer.section.proposals">
      <ScopeField
        label="Proposal scope"
        value={scope}
        onChange={onScope}
        options={[['all', 'All eligible'], ['selected', 'Selected only']]}
      />
      <label className="bb-field bb-field--check">
        <input
          type="checkbox"
          checked={replaceManual}
          onChange={(event) => onReplaceManual(event.target.checked)}
        />
        <span>Replace manual edits</span>
      </label>
      <div className="bb-lineprod__row-actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={disabled}
          onClick={onGenerate}
          {...helpProps('lineProducer.generate')}
        >
          Generate Proposals
        </button>
        <button type="button" className="bb-btn" onClick={onOpenRules} {...helpProps('lineProducer.rules')}>
          Rules
        </button>
      </div>
    </Collapsible>
  );
}

export function LineProducerAiSection({ scope, onScope, submitLabel, busy, disabled, onGenerate }) {
  return (
    <Collapsible title="AI Suggestions" storageKey="lineProducer.section.ai">
      <ScopeField
        label="AI suggestion scope"
        value={scope}
        onChange={onScope}
        options={aiScopeOptions('All eligible assets')}
        help={helpProps('lineProducer.aiScope')}
      />
      <p className="bb-muted">AI: {submitLabel}</p>
      <div className="bb-lineprod__row-actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={disabled}
          onClick={onGenerate}
          {...helpProps('lineProducer.generateAi')}
        >
          {busy ? 'Generating AI Suggestions…' : 'Generate AI Suggestions'}
        </button>
      </div>
    </Collapsible>
  );
}

export function LineProducerVisualSection({
  scope, onScope, submitLabel, modelLabel, costLabel, target, busy, disabled, onIdentify,
}) {
  return (
    <Collapsible title="Visual Identification" storageKey="lineProducer.section.visual">
      <ScopeField
        label="Visual identification scope"
        value={scope}
        onChange={onScope}
        options={aiScopeOptions('All eligible visual assets')}
        help={helpProps('lineProducer.visualScope')}
      />
      <p className="bb-muted">Visual: {submitLabel}</p>
      <p className="bb-muted">{modelLabel}</p>
      {costLabel ? <p className="bb-muted">{costLabel}</p> : null}
      {!target.supportsVision && target.reason ? <p className="bb-muted">{target.reason}</p> : null}
      <div className="bb-lineprod__row-actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={disabled}
          title={target.supportsVision ? undefined : (target.reason || 'The selected model cannot see images.')}
          onClick={onIdentify}
          {...helpProps('lineProducer.identifyVisually')}
        >
          {busy ? 'Identifying…' : 'Identify Visually'}
        </button>
      </div>
    </Collapsible>
  );
}

const ROOT_LOCKS = [
  {
    root: PROJECT_CONTENT_ROOT,
    label: 'Project Content',
    unlockHelp: 'lineProducer.unlockProject',
    lockHelp: 'lineProducer.lockProject',
  },
  {
    root: ENGINE_CONTENT_ROOT,
    label: 'Engine Content',
    unlockHelp: 'lineProducer.unlockEngine',
    lockHelp: 'lineProducer.lockEngine',
  },
];

export function LineProducerLocksSection({ rows, disabled, onSetLock }) {
  return (
    <Collapsible title="Content Locks" storageKey="lineProducer.section.locks">
      {ROOT_LOCKS.map(({ root, label, unlockHelp, lockHelp }) => {
        const off = disabled || !rows.some((row) => row.contentRoot === root);
        return (
          <div key={root} className="bb-field" role="group" aria-label={label}>
            <span className="bb-field__label">{label}</span>
            <span className="bb-seg">
              <button
                type="button"
                className="bb-btn"
                aria-label={`Unlock ${label}`}
                disabled={off}
                onClick={() => onSetLock(root, false)}
                {...helpProps(unlockHelp)}
              >
                Unlock
              </button>
              <button
                type="button"
                className="bb-btn"
                aria-label={`Lock ${label}`}
                disabled={off}
                onClick={() => onSetLock(root, true)}
                {...helpProps(lockHelp)}
              >
                Lock
              </button>
            </span>
          </div>
        );
      })}
    </Collapsible>
  );
}
