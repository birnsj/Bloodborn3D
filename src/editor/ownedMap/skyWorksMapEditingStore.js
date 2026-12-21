/** True while Sky Works is editing a sky map. Play reads this without swapping the Level world. */
let editing = false;
const listeners = new Set();

export function setSkyWorksMapEditing(next) {
  const value = Boolean(next);
  if (editing === value) return;
  editing = value;
  for (const fn of listeners) fn();
}

export function isSkyWorksMapEditing() {
  return editing;
}

export function subscribeSkyWorksMapEditing(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
