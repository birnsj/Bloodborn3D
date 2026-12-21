/**
 * Leftover editor-only character maps from before Character Prefabs.
 * First load migrates these into the Character Prefab. Play and player.html
 * never load leftover map files.
 */
export function characterMapRelPath(characterId) {
  const id = String(characterId || '').trim();
  if (!id) return null;
  return `characters/maps/${id}.json`;
}

export function isCharacterMapPath(relPath) {
  const rel = String(relPath || '').replace(/\\/g, '/');
  return /^characters\/maps\/[A-Za-z0-9_.-]+\.json$/.test(rel);
}
