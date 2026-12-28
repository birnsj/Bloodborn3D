import { useCallback, useEffect, useState } from 'react';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { useLayout } from '../layout/LayoutContext.jsx';
import {
  ASSET_WIZARD_MESH_PROVIDERS,
  ASSET_WIZARD_STEPS,
  composeWizardConceptPrompt,
  getAssetWizardKind,
  seedWizardConceptStep,
  seedWizardMeshStep,
} from './assetWizards.js';
import {
  getAssetWizardState,
  patchAssetWizard,
  setActiveAssetWizard,
  subscribeAssetWizard,
} from './assetWizardStore.js';

/**
 * Guided asset wizard (Room / Location, Prop, or Character).
 * Seeds providers only; Estimate / Generate stay on each provider UI.
 */
export function EnvironmentWizardPanel({ wizardId }) {
  const { setWorkspace } = useLayout();
  const [wiz, setWiz] = useState(() => getAssetWizardState());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setActiveAssetWizard(wizardId);
    return subscribeAssetWizard(setWiz);
  }, [wizardId]);

  const kind = getAssetWizardKind(wizardId);

  const onSeedConcept = useCallback(async () => {
    setBusy(true);
    patchAssetWizard({ message: null }, wizardId);
    try {
      const res = await seedWizardConceptStep(wizardId, wiz);
      patchAssetWizard({
        lastConceptPrompt: res.prompt,
        stepId: 'concept',
        message: 'OpenArt seeded — Estimate / Generate there (no spend from this wizard).',
      }, wizardId);
    } catch (err) {
      patchAssetWizard({ message: err?.message || 'Could not seed OpenArt.' }, wizardId);
    } finally {
      setBusy(false);
    }
  }, [wizardId, wiz]);

  const onSeedMesh = useCallback(async () => {
    setBusy(true);
    patchAssetWizard({ message: null }, wizardId);
    try {
      const res = await seedWizardMeshStep(wizardId, {
        meshProviderId: wiz.meshProviderId,
        title: wiz.title,
        description: wiz.description,
        settingId: wiz.settingId,
      });
      patchAssetWizard({
        lastMeshPrompt: res.prompt,
        stepId: 'mesh',
        message: `${res.providerId} opened — attach the concept image if needed, then Estimate / Generate (no spend from this wizard).`,
      }, wizardId);
    } catch (err) {
      patchAssetWizard({ message: err?.message || 'Could not seed mesh provider.' }, wizardId);
    } finally {
      setBusy(false);
    }
  }, [wizardId, wiz]);

  if (!kind) {
    return <p className="bb-muted">Unknown wizard.</p>;
  }

  const stepIndex = Math.max(
    0,
    ASSET_WIZARD_STEPS.findIndex((s) => s.id === wiz.stepId),
  );
  const step = ASSET_WIZARD_STEPS[stepIndex] || ASSET_WIZARD_STEPS[0];
  const stepBlurb = ({
    brief: kind.briefBlurb,
    concept: kind.conceptBlurb,
    mesh: kind.meshBlurb,
    assemble: kind.assembleBlurb,
  })[step.id] || step.blurb;

  const previewPrompt = composeWizardConceptPrompt(wizardId, wiz).promptText;
  const goStep = (id) => patchAssetWizard({ stepId: id, message: null }, wizardId);

  const assembleWorkspace = wizardId === 'wizard-character' ? 'characters' : 'level';
  const assembleLabel = wizardId === 'wizard-character'
    ? 'Open Characters workspace'
    : 'Open Level workspace';
  const rootHelpId = wizardRootHelpId(wizardId);

  return (
    <div className="bb-env-wizard" {...tutorialProps(rootHelpId)}>
      <header className="bb-env-wizard__head">
        <h3 className="bb-env-wizard__title">{kind.title}</h3>
        <p className="bb-muted bb-env-wizard__lead">
          Concept → 3D → assemble. Each paid step uses that provider’s Estimate / Generate —
          this wizard never spends.
        </p>
      </header>

      <ol className="bb-env-wizard__steps" aria-label="Wizard steps">
        {ASSET_WIZARD_STEPS.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              className={`bb-env-wizard__step${s.id === step.id ? ' is-active' : ''}${i < stepIndex ? ' is-done' : ''}`}
              onClick={() => goStep(s.id)}
            >
              <span className="bb-env-wizard__step-n">{i + 1}</span>
              <span className="bb-env-wizard__step-label">{s.label}</span>
            </button>
          </li>
        ))}
      </ol>

      <p className="bb-muted bb-env-wizard__blurb">{stepBlurb}</p>

      {step.id === 'brief' && (
        <div className="bb-env-wizard__form">
          <label className="bb-env-wizard__field">
            <span>Name</span>
            <input
              className="bb-input"
              value={wiz.title}
              placeholder={kind.namePlaceholder}
              onChange={(e) => patchAssetWizard({ title: e.target.value }, wizardId)}
            />
          </label>
          {kind.settingOptions?.length ? (
            <label className="bb-env-wizard__field">
              <span>Setting</span>
              <select
                className="bb-select"
                value={wiz.settingId}
                onChange={(e) => patchAssetWizard({ settingId: e.target.value }, wizardId)}
              >
                {kind.settingOptions.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="bb-env-wizard__field">
            <span>Description</span>
            <textarea
              className="bb-input bb-ai-prompt bb-env-wizard__textarea"
              rows={5}
              value={wiz.description}
              placeholder={kind.descriptionPlaceholder}
              onChange={(e) => patchAssetWizard({ description: e.target.value }, wizardId)}
            />
          </label>
          <button
            type="button"
            className="bb-btn bb-btn--primary"
            disabled={busy}
            onClick={() => goStep('concept')}
          >
            Next: Concept
          </button>
        </div>
      )}

      {step.id === 'concept' && (
        <div className="bb-env-wizard__form">
          <p className="bb-muted">
            Pre-prompt uses the {kind.conceptTemplateId(wiz)} template.
          </p>
          <pre className="bb-env-wizard__prompt">{previewPrompt}</pre>
          <div className="bb-env-wizard__actions">
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              disabled={busy}
              onClick={() => { void onSeedConcept(); }}
              {...helpProps('ai.wizard.seedConcept')}
            >
              {busy ? 'Seeding…' : 'Seed OpenArt (no spend)'}
            </button>
            <button type="button" className="bb-btn" disabled={busy} onClick={() => goStep('mesh')}>
              Next: 3D mesh
            </button>
          </div>
        </div>
      )}

      {step.id === 'mesh' && (
        <div className="bb-env-wizard__form">
          <label className="bb-env-wizard__field">
            <span>Mesh provider</span>
            <select
              className="bb-select"
              value={wiz.meshProviderId}
              onChange={(e) => patchAssetWizard({ meshProviderId: e.target.value }, wizardId)}
            >
              {ASSET_WIZARD_MESH_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>
          <p className="bb-muted">
            After the concept exists, attach that image as the Image-to-3D reference when the
            provider needs one, then Estimate / Generate.
          </p>
          <div className="bb-env-wizard__actions">
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              disabled={busy}
              onClick={() => { void onSeedMesh(); }}
              {...helpProps('ai.wizard.seedMesh')}
            >
              {busy ? 'Seeding…' : 'Seed mesh provider (no spend)'}
            </button>
            <button type="button" className="bb-btn" disabled={busy} onClick={() => goStep('assemble')}>
              Next: Assemble
            </button>
          </div>
        </div>
      )}

      {step.id === 'assemble' && (
        <div className="bb-env-wizard__form">
          <ul className="bb-env-wizard__checklist">
            {kind.assembleChecklist.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="bb-env-wizard__actions">
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              onClick={() => { void setWorkspace(assembleWorkspace); }}
              {...helpProps('ai.wizard.openAssemble')}
            >
              {assembleLabel}
            </button>
            <button type="button" className="bb-btn" onClick={() => goStep('brief')}>
              Back to Brief
            </button>
          </div>
        </div>
      )}

      {wiz.message ? (
        <p className="bb-env-wizard__message" role="status">{wiz.message}</p>
      ) : null}
    </div>
  );
}

function wizardRootHelpId(wizardId) {
  if (wizardId === 'wizard-prop') return 'ai.wizard.prop';
  if (wizardId === 'wizard-character') return 'ai.wizard.character';
  return 'ai.wizard.environment';
}

export function EnvironmentWizardResults({ wizardId }) {
  const [wiz, setWiz] = useState(() => getAssetWizardState());
  useEffect(() => {
    setActiveAssetWizard(wizardId);
    return subscribeAssetWizard(setWiz);
  }, [wizardId]);

  const kind = getAssetWizardKind(wizardId);
  if (!kind) return null;
  const composed = composeWizardConceptPrompt(wizardId, wiz);

  return (
    <div className="bb-env-wizard-results">
      <h3>{kind.title} pipeline</h3>
      <ol>
        {ASSET_WIZARD_STEPS.map((s) => (
          <li key={s.id} className={s.id === wiz.stepId ? 'is-active' : undefined}>
            <strong>{s.label}</strong>
            <span className="bb-muted"> — {(
              { brief: kind.briefBlurb, concept: kind.conceptBlurb, mesh: kind.meshBlurb, assemble: kind.assembleBlurb }
            )[s.id] || s.blurb}</span>
          </li>
        ))}
      </ol>
      <h4>Current brief</h4>
      <p>
        <strong>{wiz.title || '(unnamed)'}</strong>
        {kind.settingOptions?.length ? (
          <>
            {' · '}
            {wiz.settingId === 'outdoor' ? 'Outdoor' : 'Interior'}
          </>
        ) : null}
      </p>
      {wiz.description ? <p className="bb-muted">{wiz.description}</p> : null}
      <h4>Concept prompt preview</h4>
      <pre className="bb-env-wizard__prompt">{composed.promptText}</pre>
      <p className="bb-muted">
        Providers: OpenArt (concept) · Meshy / Tripo / Tripo Studio (mesh). Spend is per step only.
      </p>
    </div>
  );
}
