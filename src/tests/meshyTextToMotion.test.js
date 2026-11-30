import { describe, expect, it } from 'vitest';
import {
  MESHY_ANIMATE_RETARGET_CREDITS,
  MESHY_TTM_CREDITS_PRIME,
  MESHY_TTM_CREDITS_SWIFT,
  buildAnimateRetargetArgv,
  buildTextToMotionCreateArgv,
  estimateTextToMotionCredits,
  summarizeTextToMotionSettings,
  validateTextToMotionSettings,
} from '../dev/meshy/meshyTextToMotion.js';

const RIG = '01a229af-a5b8-7527-a5aa-6e672b40c316';
const MOTION = '018c425b-b2c6-727e-d333-3c1887i9h791';

describe('meshyTextToMotion', () => {
  it('validates prompt, mode, duration, and rig task', () => {
    const ok = validateTextToMotionSettings({
      prompt: 'a character waving',
      mode: 'swift',
      duration: 3,
      rig_task_id: RIG,
    });
    expect(ok.ok).toBe(true);
    expect(ok.settings.duration).toBe(3);
    expect(ok.settings.mode).toBe('swift');
  });

  it('rejects empty prompt and bad duration', () => {
    expect(validateTextToMotionSettings({
      prompt: '',
      rig_task_id: RIG,
    }).code).toBe('PROMPT_REQUIRED');
    expect(validateTextToMotionSettings({
      prompt: 'run',
      duration: 1.5,
      rig_task_id: RIG,
    }).code).toBe('INVALID_DURATION');
    expect(validateTextToMotionSettings({
      prompt: 'run',
      duration: 3,
    }).code).toBe('RIG_TASK_REQUIRED');
  });

  it('snaps duration to 0.5 steps', () => {
    const ok = validateTextToMotionSettings({
      prompt: 'jog',
      duration: 2.4,
      rig_task_id: RIG,
    });
    expect(ok.settings.duration).toBe(2.5);
  });

  it('estimates motion + retarget credits', () => {
    const swift = estimateTextToMotionCredits({
      prompt: 'run',
      mode: 'swift',
      duration: 3,
      rig_task_id: RIG,
    });
    expect(swift.credits).toBe(MESHY_TTM_CREDITS_SWIFT + MESHY_ANIMATE_RETARGET_CREDITS);
    const prime = estimateTextToMotionCredits({
      prompt: 'run',
      mode: 'prime',
      duration: 3,
      rig_task_id: RIG,
    });
    expect(prime.credits).toBe(MESHY_TTM_CREDITS_PRIME + MESHY_ANIMATE_RETARGET_CREDITS);
  });

  it('builds text-to-motion and animate argv', () => {
    const ttm = buildTextToMotionCreateArgv({
      settings: {
        prompt: 'a character running',
        mode: 'swift',
        duration: 4,
        rig_task_id: RIG,
      },
      async: true,
      operationId: 'op_ttmtest01',
    });
    expect(ttm).toEqual(expect.arrayContaining([
      'text-to-motion', 'create',
      '--prompt', 'a character running',
      '--mode', 'swift',
      '--duration', '4',
      '--async',
      '--operation-id', 'op_ttmtest01',
    ]));

    const anim = buildAnimateRetargetArgv({
      rigTaskId: RIG,
      motionTaskId: MOTION,
      async: true,
      operationId: 'op_animtest1',
    });
    expect(anim).toEqual(expect.arrayContaining([
      'animate', 'create',
      '--rig-task-id', RIG,
      '--motion-task-id', MOTION,
      '--async',
    ]));
  });

  it('summarizes for spend confirm', () => {
    const text = summarizeTextToMotionSettings({
      prompt: 'wave hello',
      mode: 'prime',
      duration: 2.5,
      rig_task_id: RIG,
    });
    expect(text).toMatch(/Text-to-Motion/);
    expect(text).toMatch(/prime/);
    expect(text).toMatch(/2\.5/);
    expect(text).toMatch(/credits/i);
  });
});
