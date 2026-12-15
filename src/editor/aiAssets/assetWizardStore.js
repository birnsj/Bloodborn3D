/**
 * Session state for AI Assets wizards (environment / prop / character).
 * One brief per wizard id so switching tabs does not wipe the others.
 */

const LISTENERS = new Set();

function emptyBrief() {
  return {
    stepId: 'brief',
    title: '',
    settingId: 'interior',
    description: '',
    meshProviderId: 'meshy',
    lastConceptPrompt: null,
    lastMeshPrompt: null,
    message: null,
  };
}

let state = {
  /** Active wizard provider id when on a wizard panel. */
  activeWizardId: null,
  byId: {},
};

function emit() {
  for (const fn of LISTENERS) {
    try {
      fn(getAssetWizardState());
    } catch {
      /* ignore */
    }
  }
}

function ensureBrief(wizardId) {
  if (!state.byId[wizardId]) {
    state.byId = { ...state.byId, [wizardId]: emptyBrief() };
  }
  return state.byId[wizardId];
}

/** Flat view used by the panel: active wizard + its brief fields. */
export function getAssetWizardState() {
  const id = state.activeWizardId;
  const brief = id ? ensureBrief(id) : emptyBrief();
  return {
    activeWizardId: id,
    ...brief,
  };
}

export function subscribeAssetWizard(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function setActiveAssetWizard(wizardId) {
  state = { ...state, activeWizardId: wizardId || null };
  if (wizardId) ensureBrief(wizardId);
  emit();
  return getAssetWizardState();
}

export function patchAssetWizard(partial, wizardId = state.activeWizardId) {
  if (!wizardId) return getAssetWizardState();
  const prev = ensureBrief(wizardId);
  state.byId = {
    ...state.byId,
    [wizardId]: { ...prev, ...partial },
  };
  emit();
  return getAssetWizardState();
}

export function resetAssetWizard(wizardId = null) {
  if (wizardId) {
    state.byId = { ...state.byId, [wizardId]: emptyBrief() };
  } else {
    state = { activeWizardId: null, byId: {} };
  }
  emit();
  return getAssetWizardState();
}

/** @deprecated use getAssetWizardState */
export function getEnvironmentWizardState() {
  return getAssetWizardState();
}

/** @deprecated use subscribeAssetWizard */
export function subscribeEnvironmentWizard(listener) {
  return subscribeAssetWizard(listener);
}

/** @deprecated use patchAssetWizard */
export function patchEnvironmentWizard(partial) {
  return patchAssetWizard(partial, ENVIRONMENT_FALLBACK_ID());
}

function ENVIRONMENT_FALLBACK_ID() {
  return state.activeWizardId || 'wizard-environment';
}

export function __testResetEnvironmentWizard() {
  resetAssetWizard();
}

export function __testResetAssetWizard() {
  resetAssetWizard();
}
