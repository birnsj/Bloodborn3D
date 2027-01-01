/**
 * Commit a vertex snap (and optional duplicate-then-snap) through existing commands.
 */

import {
  AddActorsCommand,
  CompositeCommand,
  SetTransformsCommand,
  takeInstanceSockets,
} from '../history/commands.js';
import { planVertexSnap } from './vertexSnap.js';

export function commitVertexSnap({
  world,
  selectedIds,
  source,
  target,
  twoD,
  lockedAxis,
  isLocked,
  commitTransforms,
  setStatus,
}) {
  const plan = planVertexSnap({
    world,
    selectedIds,
    source,
    target,
    twoD,
    lockedAxis,
    isLocked,
  });
  if (!plan.ok) {
    setStatus?.(plan.message);
    return plan;
  }
  commitTransforms?.(plan.changes, 'Snap');
  setStatus?.('Snapped vertices');
  return plan;
}

/**
 * Duplicate the selection in place, then snap the copies. One undo group.
 */
export function commitDuplicateAndSnap({
  world,
  selectedIds,
  source,
  target,
  twoD,
  lockedAxis,
  isLocked,
  duplicateSelected,
  executeCommand,
  setStatus,
}) {
  const copyIds = duplicateSelected?.({
    offset: { x: 0, y: 0, z: 0 },
    label: 'Duplicate and snap',
    recordHistory: false,
  }) || [];
  if (!copyIds.length) {
    setStatus?.('Duplicate and snap: nothing to copy');
    return { ok: false, code: 'NO_COPIES' };
  }

  const copySource = source?.actorId && selectedIds.includes(source.actorId)
    ? { ...source, actorId: copyIds[selectedIds.indexOf(source.actorId)] || copyIds[0] }
    : source;

  const plan = planVertexSnap({
    world,
    selectedIds: copyIds,
    source: copySource,
    target,
    twoD,
    lockedAxis,
    isLocked,
  });
  if (!plan.ok) {
    takeInstanceSockets(world, copyIds);
    for (const id of copyIds) world.removeActor(id);
    setStatus?.(plan.message);
    return plan;
  }

  for (const change of plan.changes) {
    const actor = world.getActor(change.actorId);
    if (actor) actor.transform.copyFrom(change.after);
  }

  const actorsJson = copyIds
    .map((id) => world.getActor(id)?.toJSON())
    .filter(Boolean);
  // History owns the add: remove live copies so AddActorsCommand.do inserts them.
  const sockets = takeInstanceSockets(world, copyIds).map((entry) => entry.socket);
  for (const id of copyIds) world.removeActor(id);

  executeCommand?.(
    new CompositeCommand({
      commands: [
        new AddActorsCommand({
          world,
          actorsJson,
          sockets,
          label: 'Duplicate and snap',
        }),
        new SetTransformsCommand({
          world,
          changes: plan.changes,
          label: 'Duplicate and snap',
        }),
      ],
      label: 'Duplicate and snap',
    }),
    { selectIds: copyIds },
  );
  setStatus?.('Duplicated and snapped');
  return { ...plan, copyIds };
}
