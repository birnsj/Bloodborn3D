// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAnimationUiState,
  resetAnimationUiStoreForTests,
  setAnimationTargetCharacter,
  setAnimationTargetKind,
  setAnimationTargetWeapon,
} from '../editor/animation/animationUiStore.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('animationUiStore target character', () => {
  afterEach(() => {
    resetAnimationUiStoreForTests();
  });

  it('remembers the target character id like Sky Box (localStorage)', () => {
    setAnimationTargetCharacter('char_aaa');
    expect(getAnimationUiState().targetCharacterId).toBe('char_aaa');
    expect(localStorage.getItem('bloodbound.editor.animationTargetCharacter.v1')).toBe('char_aaa');

    setAnimationTargetCharacter('char_bbb');
    expect(getAnimationUiState().targetCharacterId).toBe('char_bbb');
    expect(localStorage.getItem('bloodbound.editor.animationTargetCharacter.v1')).toBe('char_bbb');
  });

  it('clears storage when the target is cleared', () => {
    setAnimationTargetCharacter('char_aaa');
    setAnimationTargetCharacter(null);
    expect(getAnimationUiState().targetCharacterId).toBe(null);
    expect(localStorage.getItem('bloodbound.editor.animationTargetCharacter.v1')).toBe(null);
  });

  it('does not switch Target Character when a library clip is selected', () => {
    const src = fs.readFileSync(
      path.join(SRC, 'editor/animation/AnimationWorkspace.jsx'),
      'utf8',
    );
    const selectFn = src.match(/const onSelectClip = \(id\) => \{[\s\S]*?\n  \};/);
    expect(selectFn?.[0] || '').not.toContain('setAnimationTargetCharacter');
    expect(src).toMatch(/const resetTransport = useCallback\([\s\S]*?setPlaybackPlaying\(true\)/);
    expect(selectFn?.[0] || '').not.toContain('setAnimationTargetCharacter');
  });

  it('remembers Target kind and weapon like Sky Box', () => {
    setAnimationTargetKind('weapon');
    setAnimationTargetWeapon('prefab_weapon_pistol_blockout');
    expect(getAnimationUiState().targetKind).toBe('weapon');
    expect(getAnimationUiState().targetWeaponId).toBe('prefab_weapon_pistol_blockout');
    expect(localStorage.getItem('bloodbound.editor.animationTargetKind.v1')).toBe('weapon');
    expect(localStorage.getItem('bloodbound.editor.animationTargetWeapon.v1'))
      .toBe('prefab_weapon_pistol_blockout');
    setAnimationTargetKind('character');
    expect(getAnimationUiState().targetKind).toBe('character');
  });
});
