import { describe, expect, it, vi } from 'vitest';
import {
  PlayerController,
  applyGamepadDeadzone,
  pickActiveGamepad,
  GAMEPAD_BUTTON_JUMP,
} from '../runtime/PlayerController.js';

function mockPhysics() {
  return {
    playerBody: { linvel: () => ({ x: 0, y: 0, z: 0 }) },
    isPlayerGrounded: () => true,
    canStairAssist: () => false,
    setPlayerVelocity: vi.fn(),
    getPlayerPositionMeters: () => ({ x: 0, y: 1, z: 0 }),
  };
}

function mockCam() {
  return { position: { set() {} }, rotation: { order: 'YXZ', set() {} } };
}

function mockCanvas() {
  return { addEventListener() {}, removeEventListener() {} };
}

function fakePad({ axes = [0, 0, 0, 0], jump = false } = {}) {
  return {
    connected: true,
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({
      pressed: i === GAMEPAD_BUTTON_JUMP ? jump : false,
      value: i === GAMEPAD_BUTTON_JUMP && jump ? 1 : 0,
    })),
  };
}

describe('player gamepad', () => {
  it('applies a radial deadzone and remaps outside it', () => {
    expect(applyGamepadDeadzone(0.05, 0.02)).toEqual([0, 0]);
    const [x, y] = applyGamepadDeadzone(1, 0, 0.2);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
    const [sx] = applyGamepadDeadzone(0.6, 0, 0.2);
    expect(sx).toBeGreaterThan(0.4);
    expect(sx).toBeLessThan(1);
  });

  it('picks the first connected gamepad', () => {
    expect(pickActiveGamepad([null, fakePad(), fakePad({ jump: true })])).toBeTruthy();
    expect(pickActiveGamepad([null, { connected: false }])).toBeNull();
    expect(pickActiveGamepad(null)).toBeNull();
  });

  it('moves from left stick and looks from right stick', () => {
    const physics = mockPhysics();
    let pad = fakePad({ axes: [0, -1, 0, 0] }); // full forward
    const player = new PlayerController({
      camera: mockCam(),
      physics,
      canvas: mockCanvas(),
      moveSpeed: 450,
      getGamepads: () => [pad],
    });
    player.enabled = true;
    player.yaw = 0;
    player.update(1 / 60);
    const [vx, , vz] = physics.setPlayerVelocity.mock.calls[0];
    // yaw 0 → forward is (0,0,-1); left stick Y=-1 → add forward
    expect(vz).toBeLessThan(0);
    expect(Math.abs(vx)).toBeLessThan(0.01);

    physics.setPlayerVelocity.mockClear();
    const yawBefore = player.yaw;
    pad = fakePad({ axes: [0, 0, 1, 0] }); // look right
    player.update(1 / 60);
    expect(player.yaw).toBeLessThan(yawBefore);
  });

  it('queues jump on South-button press edge only', () => {
    const physics = mockPhysics();
    let jump = false;
    const player = new PlayerController({
      camera: mockCam(),
      physics,
      canvas: mockCanvas(),
      getGamepads: () => [fakePad({ jump })],
    });
    player.enabled = true;

    player.update(1 / 60);
    expect(physics.setPlayerVelocity.mock.calls[0][1]).toBeLessThan(1);

    physics.setPlayerVelocity.mockClear();
    jump = true;
    player.update(1 / 60);
    expect(physics.setPlayerVelocity.mock.calls[0][1]).toBeCloseTo(4.5, 5);

    physics.setPlayerVelocity.mockClear();
    player.update(1 / 60); // held
    expect(physics.setPlayerVelocity.mock.calls[0][1]).toBeLessThan(1);
  });
});
