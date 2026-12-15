import { describe, expect, it, beforeEach } from 'vitest';
import {
  ENVIRONMENT_WIZARD_ID,
  ENVIRONMENT_WIZARD_STEPS,
  composeEnvironmentConceptPrompt,
  isEnvironmentWizardId,
  seedEnvironmentConceptStep,
  seedEnvironmentMeshStep,
} from '../editor/aiAssets/environmentWizard.js';
import {
  PROP_WIZARD_ID,
  CHARACTER_WIZARD_ID,
  composeWizardConceptPrompt,
  isAssetWizardId,
  seedWizardConceptStep,
} from '../editor/aiAssets/assetWizards.js';
import { getAiProvider, AI_PROVIDER_CATEGORIES } from '../editor/aiAssets/providers.js';
import { __testResetAiAssetsUi, getAiAssetsUiState } from '../editor/aiAssets/aiAssetsUiStore.js';
import { __testResetEnvironmentWizard, getEnvironmentWizardState } from '../editor/aiAssets/environmentWizardStore.js';
import { getOpenArtUiState, openArtResetSession } from '../editor/openart/openArtUiStore.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

describe('environment wizard', () => {
  beforeEach(() => {
    __testResetAiAssetsUi();
    __testResetEnvironmentWizard();
    openArtResetSession();
  });

  it('registers Room / Location under Wizards', () => {
    expect(AI_PROVIDER_CATEGORIES[0].id).toBe('wizards');
    expect(getAiProvider(ENVIRONMENT_WIZARD_ID)?.name).toBe('Room / Location');
    expect(isEnvironmentWizardId(ENVIRONMENT_WIZARD_ID)).toBe(true);
    expect(ENVIRONMENT_WIZARD_STEPS.map((s) => s.id)).toEqual([
      'brief', 'concept', 'mesh', 'assemble',
    ]);
  });

  it('composes a full-environment concept prompt from the brief', () => {
    const { promptText, templateId } = composeEnvironmentConceptPrompt({
      title: 'Crypt vestibule',
      settingId: 'interior',
      description: 'Damp stone, torchlight, low vaults.',
    });
    expect(templateId).toBe('environment_concept');
    expect(promptText).toMatch(/Crypt vestibule/);
    expect(promptText).toMatch(/Damp stone/);
    expect(promptText).toMatch(/Full readable environment/i);
  });

  it('uses the outdoor template when setting is outdoor', () => {
    const { templateId, promptText } = composeEnvironmentConceptPrompt({
      title: 'Cliff market',
      settingId: 'outdoor',
      description: 'Windy stalls above the sea.',
    });
    expect(templateId).toBe('environment_concept_outdoor');
    expect(promptText).toMatch(/Cliff market/);
  });

  it('seeds OpenArt without spending and switches provider', async () => {
    const res = await seedEnvironmentConceptStep({
      title: 'Hall',
      settingId: 'interior',
      description: 'Tall columns.',
    });
    expect(res.providerId).toBe('openart');
    expect(getAiAssetsUiState().selectedProviderId).toBe('openart');
    expect(getAiAssetsUiState().selectedPromptTemplateId).toBe('environment_concept');
    expect(getAiAssetsUiState().generationOrigin?.source).toBe('environment-wizard');
    expect(getOpenArtUiState().prompt).toContain('Hall');
  });

  it('seeds Meshy without spending', async () => {
    const res = await seedEnvironmentMeshStep({
      meshProviderId: 'meshy',
      title: 'Hall',
      settingId: 'interior',
      description: 'Tall columns.',
    });
    expect(res.providerId).toBe('meshy');
    expect(getAiAssetsUiState().selectedProviderId).toBe('meshy');
  });

  it('exposes wizard help ids', () => {
    for (const id of [
      'ai.wizard.environment',
      'ai.wizard.prop',
      'ai.wizard.character',
      'ai.wizard.seedConcept',
      'ai.wizard.seedMesh',
      'ai.wizard.openAssemble',
    ]) {
      expect(HELP_CONTENT[id]?.title).toBeTruthy();
      expect(HELP_CONTENT[id]?.body).toMatch(/spend|Estimate|Level|Characters|mesh/i);
    }
  });

  it('keeps wizard session state patchable', () => {
    expect(getEnvironmentWizardState().stepId).toBe('brief');
  });

  it('registers Prop and Character wizards with the same seed-only contract', async () => {
    expect(isAssetWizardId(PROP_WIZARD_ID)).toBe(true);
    expect(isAssetWizardId(CHARACTER_WIZARD_ID)).toBe(true);
    expect(getAiProvider(PROP_WIZARD_ID)?.name).toBe('Prop');
    expect(getAiProvider(CHARACTER_WIZARD_ID)?.name).toBe('Character');

    const prop = composeWizardConceptPrompt(PROP_WIZARD_ID, {
      title: 'Lantern',
      description: 'Iron cage, warm glass.',
    });
    expect(prop.templateId).toBe('prop');
    expect(prop.promptText).toMatch(/Lantern/);

    const character = composeWizardConceptPrompt(CHARACTER_WIZARD_ID, {
      title: 'Scout',
      description: 'Leather armor, short bow.',
    });
    expect(character.templateId).toBe('character');
    expect(character.promptText).toMatch(/Scout/);

    await seedWizardConceptStep(PROP_WIZARD_ID, {
      title: 'Lantern',
      description: 'Iron cage.',
    });
    expect(getAiAssetsUiState().selectedProviderId).toBe('openart');
    expect(getAiAssetsUiState().generationOrigin?.source).toBe('prop-wizard');
    expect(getOpenArtUiState().prompt).toContain('Lantern');
  });
});
