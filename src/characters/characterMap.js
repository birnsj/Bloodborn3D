/**
 * Editor-only character maps. The path is derived from the character id so the
 * character document does not grow a new field. Play and player.html never load these.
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
