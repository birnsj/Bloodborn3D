/**
 * First-person Play reload and draw/holster.
 * R plays the Reload clip. H holsters, then hides the hold; H again draws with Equip.
 * Ammo is not consumed here.
 * Fire rate uses the shared cooldown: 0 keeps unlimited click-to-fire.
 */

import { createWeaponFireCooldown } from './weaponFireRate.js';

function playingSlot(anim) {
  return typeof anim?.getPlayingSlot === 'function' ? anim.getPlayingSlot() : null;
}

function isBusy(anim) {
  return typeof anim?.isPlaying === 'function' ? anim.isPlaying() : false;
}

export function createEquippedWeaponPlay() {
  let drawn = true;
  let holstering = false;
  const cooldown = createWeaponFireCooldown();

  function holdOf(hold) {
    return hold && typeof hold === 'object' ? hold : null;
  }

  return {
    reset() {
      drawn = true;
      holstering = false;
      cooldown.reset();
    },
    isDrawn() {
      return drawn && !holstering;
    },
    canFire(anim) {
      if (!drawn || holstering || !cooldown.canFire()) return false;
      const slot = playingSlot(anim);
      return slot !== 'reload' && slot !== 'holster';
    },
    noteFired(fireRate) {
      cooldown.noteFired(fireRate);
    },
    cooldownRemaining() {
      return cooldown.remaining();
    },
    canAim(anim) {
      if (!drawn || holstering || anim?.isHolstered?.()) return false;
      const slot = playingSlot(anim);
      return slot !== 'reload' && slot !== 'holster' && slot !== 'equip';
    },
    reload(anim) {
      if (!drawn || holstering || isBusy(anim)) return false;
      if (typeof anim?.playReload !== 'function') return false;
      anim.playReload();
      return true;
    },
    toggleHolster({ anim = null, hold = null } = {}) {
      if (holstering || isBusy(anim)) return false;
      const node = holdOf(hold);
      if (drawn) {
        if (typeof anim?.playHolster === 'function') {
          anim.playHolster();
          holstering = true;
          return true;
        }
        drawn = false;
        if (node) node.visible = false;
        return true;
      }
      drawn = true;
      if (node) node.visible = true;
      anim?.playEquip?.();
      return true;
    },
    update({ anim = null, hold = null, dt = 0 } = {}) {
      cooldown.update(dt);
      if (!holstering || isBusy(anim)) return;
      holstering = false;
      drawn = false;
      const node = holdOf(hold);
      if (node) node.visible = false;
    },
  };
}
