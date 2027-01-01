/**
 * Per-pawn view of PhysicsWorld so existing controllers keep reading `playerBody`
 * without a second Controller implementation.
 */

export function bindPawnPhysics(physics, pawnId) {
  if (!physics || !pawnId || pawnId === 'player') return physics;
  const view = Object.create(physics);
  Object.defineProperties(view, {
    playerBody: {
      configurable: true,
      enumerable: true,
      get() { return physics.getPawnBody(pawnId); },
    },
    playerCollider: {
      configurable: true,
      enumerable: true,
      get() { return physics.getPawnCollider(pawnId); },
    },
    playerColliders: {
      configurable: true,
      enumerable: true,
      get() { return physics.getPawnColliders(pawnId); },
    },
  });
  view.isPlayerGrounded = (maxGap) => physics.isPawnGrounded(pawnId, maxGap);
  view.setPlayerVelocity = (vx, vy, vz) => physics.setPawnVelocity(pawnId, vx, vy, vz);
  view.getPlayerPositionMeters = () => physics.getPawnPositionMeters(pawnId);
  view.canStairAssist = (wishX, wishZ, options) => physics.canPawnStairAssist(pawnId, wishX, wishZ, options);
  return view;
}
