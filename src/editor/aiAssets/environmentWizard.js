/**
 * Back-compat re-exports — Room / Location wizard lives in assetWizards.js.
 */
export {
  ENVIRONMENT_WIZARD_ID,
  ENVIRONMENT_WIZARD_STEPS,
  ENVIRONMENT_SETTING_OPTIONS,
  ENVIRONMENT_MESH_PROVIDERS,
  isEnvironmentWizardId,
  getEnvironmentSetting,
  composeEnvironmentConceptPrompt,
  seedEnvironmentConceptStep,
  seedEnvironmentMeshStep,
} from './assetWizards.js';
