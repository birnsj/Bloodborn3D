/**
 * What Game View (G) hides. Defaults match the original all-helpers hide.
 * Selection gizmo, bounds, and tint stay on and are not listed here.
 */
export const GAME_VIEW_HIDE_ITEMS = [
  { key: 'grid', label: 'Construction grid', hint: 'Hide the construction grid when G is pressed.' },
  { key: 'lights', label: 'Light icons', hint: 'Hide light icons and light gizmos when G is pressed.' },
  { key: 'playerStart', label: 'Player Start', hint: 'Hide the Player Start marker and facing arrow when G is pressed.' },
  { key: 'characters', label: 'Characters', hint: 'Hide NpcCharacter edit previews when G is pressed.' },
  { key: 'particles', label: 'Particles', hint: 'Hide particle handles when G is pressed.' },
  { key: 'environmentHandles', label: 'Environment handles', hint: 'Hide environment handles when G is pressed.' },
  { key: 'folders', label: 'Folders', hint: 'Hide folder handles when G is pressed.' },
  { key: 'subtractFill', label: 'Subtract fill', hint: 'Hide subtract cutter fill when G is pressed.' },
  { key: 'subtractEdges', label: 'Subtract edges', hint: 'Hide subtract cutter edges when G is pressed.' },
  { key: 'collision', label: 'Collision', hint: 'Hide the level collision overlay when G is pressed.' },
  { key: 'measuring', label: 'Measuring', hint: 'Hide the Metrics height ruler when G is pressed.' },
  { key: 'viewHelper', label: 'Axis helper', hint: 'Hide the XYZ axis helper when G is pressed.' },
  { key: 'createPreview', label: 'Create preview', hint: 'Hide the brush / place ghost when G is pressed.' },
  { key: 'surfaceHighlight', label: 'Surface highlight', hint: 'Hide hover and align-reference face highlights when G is pressed. Selected-face tint stays.' },
  { key: 'geometryFaces', label: 'Geometry faces', hint: 'Hide Face / Edge / Vertex overlays when G is pressed.' },
  { key: 'uvWidget', label: 'UV widget', hint: 'Hide the on-face UV widget when G is pressed.' },
  { key: 'editFill', label: 'Editor fill lights', hint: 'Hide the extra edit-mode fill lights when G is pressed, so lighting matches Play more closely.' },
  { key: 'otherHelpers', label: 'Other editor helpers', hint: 'Hide remaining editor-only overlays when G is pressed.' },
];

export const DEFAULT_GAME_VIEW_HIDE = Object.fromEntries(
  GAME_VIEW_HIDE_ITEMS.map((item) => [item.key, true]),
);

export function clampGameViewHide(partial = {}) {
  const src = partial && typeof partial === 'object' ? partial : {};
  const next = { ...DEFAULT_GAME_VIEW_HIDE };
  for (const item of GAME_VIEW_HIDE_ITEMS) {
    if (typeof src[item.key] === 'boolean') next[item.key] = src[item.key];
  }
  return next;
}

/** True when this helper may draw. Play always hides editor helpers. */
export function gameViewAllowsHelper({ editMode, gameView, hide, kind }) {
  if (!editMode) return false;
  if (!gameView) return true;
  const flags = hide && typeof hide === 'object' ? hide : DEFAULT_GAME_VIEW_HIDE;
  return flags[kind] === false;
}
