import { describe, expect, it } from 'vitest';
import { createMaterialDefinition } from '../materials/MaterialDefinition.js';
import {
  buildMaterialAiMessages,
  parseAndValidateMaterialAi,
} from '../materials/materialAiPrompt.js';

function verifyWall() {
  return createMaterialDefinition({
    id: 'mat_verify_wall',
    name: 'Verify Wall',
    shadingModel: 'standard',
    baseColor: '#ffffff',
    baseColorMapId: 'tex_verify_wall',
    roughness: 0.8,
    metalness: 0,
  });
}

const chromeRewrite = JSON.stringify({
  name: 'ShinyMaterial',
  shadingModel: 'physical',
  baseColor: '#ffffff',
  baseColorMapId: null,
  roughness: 0.9,
  metalness: 1,
});

describe('material AI edit', () => {
  it('sends the open material on Generate, including its texture', () => {
    const current = verifyWall();
    const [, user] = buildMaterialAiMessages({
      prompt: 'make this really shiny',
      currentMaterial: current,
      refine: false,
    });
    expect(user.content).toContain('mat_verify_wall');
    expect(user.content).toContain('tex_verify_wall');
    expect(user.content).toContain('Verify Wall');
    expect(user.content).toContain('make this really shiny');
  });

  it('keeps the wall name, texture, and metalness when the model returns chrome', () => {
    const current = verifyWall();
    const result = parseAndValidateMaterialAi(chromeRewrite, current, {
      prompt: 'make this really shiny',
    });
    expect(result.ok).toBe(true);
    expect(result.value.id).toBe('mat_verify_wall');
    expect(result.value.name).toBe('Verify Wall');
    expect(result.value.shadingModel).toBe('standard');
    expect(result.value.baseColorMapId).toBe('tex_verify_wall');
    expect(result.value.metalness).toBe(0);
    expect(result.value.roughness).toBe(0.06);
  });

  it('lets a metal request change metalness', () => {
    const current = verifyWall();
    const result = parseAndValidateMaterialAi(chromeRewrite, current, {
      prompt: 'make this chrome metal',
    });
    expect(result.ok).toBe(true);
    expect(result.value.metalness).toBe(1);
    expect(result.value.baseColorMapId).toBe('tex_verify_wall');
    expect(result.value.name).toBe('Verify Wall');
  });

  it('still creates a material when no draft is open', () => {
    const result = parseAndValidateMaterialAi(
      '{"name":"Stone","shadingModel":"standard","baseColor":"#888888","roughness":0.8,"metalness":0}',
    );
    expect(result.ok).toBe(true);
    expect(result.value.name).toBe('Stone');
  });
});
