/** Ignore stick noise below this magnitude (standard ~0.1–0.2). */
export const GAMEPAD_DEADZONE = 0.18;

/** Full-stick look rate in radians/sec (scaled by mouseSensitivity / 0.002). */
export const GAMEPAD_LOOK_SPEED = 2.4;

/** Standard Gamepad mapping: South / A / Cross. */
export const GAMEPAD_BUTTON_JUMP = 0;

/**
 * Apply a radial deadzone; returns [0,0] inside the zone, remapped outside.
 * @param {number} x
 * @param {number} y
 * @param {number} [deadzone]
 * @returns {[number, number]}
 */
export function applyGamepadDeadzone(x, y, deadzone = GAMEPAD_DEADZONE) {
  const ax = Number(x) || 0;
  const ay = Number(y) || 0;
  const mag = Math.hypot(ax, ay);
  if (mag <= deadzone) return [0, 0];
  const scale = (mag - deadzone) / (1 - deadzone);
  const nx = (ax / mag) * Math.min(1, scale);
  const ny = (ay / mag) * Math.min(1, scale);
  return [nx, ny];
}

/**
 * Pick the first connected standard-ish gamepad from a getGamepads() list.
 * @param {Array<Gamepad|null>|GamepadList|null|undefined} pads
 * @returns {Gamepad|null}
 */
export function pickActiveGamepad(pads) {
  if (!pads) return null;
  for (let i = 0; i < pads.length; i++) {
    const pad = pads[i];
    if (pad?.connected) return pad;
  }
  return null;
}
