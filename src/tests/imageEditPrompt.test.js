import { describe, expect, it } from 'vitest';
import {
  promptFieldsForSave,
  promptForGenerationHandoff,
  resolveOriginalPrompt,
  resolveReversePromptProvider,
  reversePromptProviders,
} from '../editor/imageEdit/imageEditPrompt.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';
import {
  imageSourceFromAsset,
  imageSourceFromProjectArt,
} from '../editor/imageEdit/imageEditLaunch.js';

describe('imageEditPrompt', () => {
  it('reads stamped original prompt fields from the edit source', () => {
    expect(resolveOriginalPrompt({
      originalGenerationPrompt: '  a red door  ',
      generationPrompt: 'edited copy',
    })).toBe('a red door');
    expect(resolveOriginalPrompt({
      generationPrompt: 'working only',
    })).toBe('working only');
    expect(resolveOriginalPrompt({
      provenanceFinalPrompt: 'from provenance',
    })).toBe('from provenance');
    expect(resolveOriginalPrompt({})).toBe('');
  });

  it('stamps Project Art prompt fields onto the image source', () => {
    const source = imageSourceFromProjectArt({
      id: 'art_1',
      title: 'Door',
      relativePath: 'Concepts/door.png',
      generationPrompt: 'working',
      originalGenerationPrompt: 'original mansion door',
      provenance: { finalPrompt: 'submitted mansion door' },
    }, '/api/project-art?path=Concepts/door.png');
    expect(source).toMatchObject({
      origin: 'projectArt',
      itemId: 'art_1',
      generationPrompt: 'working',
      originalGenerationPrompt: 'original mansion door',
      provenanceFinalPrompt: 'submitted mansion door',
    });
    expect(resolveOriginalPrompt(source)).toBe('original mansion door');
  });

  it('stamps texture meta prompts onto the image source', () => {
    const source = imageSourceFromAsset({
      id: 'tex_1',
      kind: 'texture',
      name: 'Wall',
      path: 'Project Content/Textures/tex_1.png',
      folder: 'Project Content/Textures',
      meta: {
        originalGenerationPrompt: 'stone ashlar wall',
        generationPrompt: 'stone ashlar wall',
      },
    });
    expect(source).toMatchObject({
      origin: 'texture',
      assetId: 'tex_1',
      originalGenerationPrompt: 'stone ashlar wall',
      generationPrompt: 'stone ashlar wall',
    });
    expect(resolveOriginalPrompt(source)).toBe('stone ashlar wall');
    expect(promptFieldsForSave(source)).toEqual({
      generationPrompt: 'stone ashlar wall',
      originalGenerationPrompt: 'stone ashlar wall',
    });
  });

  it('promptFieldsForSave keeps original when the working copy differs', () => {
    expect(promptFieldsForSave({
      originalGenerationPrompt: 'original door',
      generationPrompt: 'tweaked door',
    })).toEqual({
      generationPrompt: 'tweaked door',
      originalGenerationPrompt: 'original door',
    });
  });

  it('hands the reverse prompt to generation tools before the original', () => {
    expect(promptForGenerationHandoff({
      originalGenerationPrompt: 'original door',
    }, '  mossy door  ')).toBe('mossy door');
    expect(promptForGenerationHandoff({
      originalGenerationPrompt: 'original door',
    }, '')).toBe('original door');
  });

  it('lists OpenAI and Ollama as reverse-prompt vision providers', () => {
    expect(reversePromptProviders().map((row) => row.id)).toEqual(['openai', 'ollama']);
    expect(resolveReversePromptProvider('ollama')).toBe('ollama');
    expect(resolveReversePromptProvider('openai')).toBe('openai');
    expect(HELP_CONTENT['imageEdit.reversePrompt']).toBeTruthy();
    expect(HELP_CONTENT['imageEdit.reverseProvider']).toBeTruthy();
  });
});
