/**
 * Fingerprint of ragdoll tuning that must rebuild the limp (not live hit params).
 */

import { normalizeCharacterRagdoll } from '../../characters/characterSchema.js';

function jointOverridesFingerprint(overrides) {
  if (!overrides || typeof overrides !== 'object') return '';
  const keys = Object.keys(overrides).sort();
  if (keys.length === 0) return '';
  return keys.map((k) => {
    const row = overrides[k];
    return `${k}:${Number(row?.limitMin) || 0},${Number(row?.limitMax) || 0}`;
  }).join(';');
}

export function ragdollSettingsKey(settings) {
  const s = normalizeCharacterRagdoll(settings);
  // Impulse aim / strength / target are live hit params — changing them must not
  // rebuild the limp (Apply / Aim click via applyHit, or Restart).
  return [
    s.gravityScale,
    s.radiusScale,
    s.densityScale,
    s.linearDamping,
    s.angularDamping,
    s.floorFriction,
    s.bodyFriction,
    s.restitution,
    s.includeArms ? 1 : 0,
    s.includeHead ? 1 : 0,
    s.includeHands ? 1 : 0,
    s.includeFeet ? 1 : 0,
    s.selfCollision ? 1 : 0,
    s.jointLimits ? 1 : 0,
    jointOverridesFingerprint(s.jointOverrides),
  ].join('|');
}
