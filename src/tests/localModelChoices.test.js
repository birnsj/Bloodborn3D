import { describe, expect, it } from 'vitest';
import { localModelChoices } from '../editor/aiAuthoring/localModelChoices.js';
import { suggestedModelsFor } from '../providers/llm/recommendedModels.js';

describe('localModelChoices', () => {
  it('lists suggested Ollama tags when nothing is installed', () => {
    const recommended = suggestedModelsFor('ollama');
    const choices = localModelChoices([], recommended, 'qwen2.5:3b');
    expect(choices.map((row) => row.id)).toEqual(expect.arrayContaining([
      'llama3.2:3b',
      'qwen2.5:3b',
      'phi3:mini',
    ]));
    expect(choices.find((row) => row.id === 'qwen2.5:3b')?.label).toContain('qwen2.5:3b');
  });

  it('prefers installed models and keeps a custom local tag', () => {
    const choices = localModelChoices(
      [{ id: 'llama3.2:3b', label: 'llama3.2:3b' }],
      suggestedModelsFor('ollama'),
      'custom-local:latest',
    );
    expect(choices.map((row) => row.id)).toEqual(['custom-local:latest', 'llama3.2:3b']);
  });

  it('does not keep a leftover cloud model id in the local dropdown', () => {
    const choices = localModelChoices(
      [],
      suggestedModelsFor('ollama'),
      'gpt-4o-mini',
    );
    expect(choices.map((row) => row.id)).not.toContain('gpt-4o-mini');
  });
});
