/**
 * TEMPORARY stand-in (rebuilt after the working-tree loss).
 * True when a dock drag carries Bloodbound asset data. Those drags must not
 * dock as panels, so LevelDockWorkspace cancels them in onWillShowOverlay/onWillDrop.
 */
const BLOODBOUND_DRAG_PREFIX = 'application/x-bloodbound-';

export function isBloodboundExternalDrag(event) {
  const dataTransfer = event?.nativeEvent?.dataTransfer;
  const types = dataTransfer?.types ? Array.from(dataTransfer.types) : [];
  return types.some((type) => String(type).startsWith(BLOODBOUND_DRAG_PREFIX));
}
