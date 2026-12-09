import { describe, expect, it } from 'vitest';
import {
  gradeLoopSeamScore,
  scoreLoopSeam,
} from '../animation/loopSeamScore.js';

function matchingLoop() {
  return [
    {
      path: 'Hips.position',
      valueType: 'vector3',
      times: [0, 0.5, 1],
      values: [
        0, 10, 0,
        4, 11, 3,
        0, 10, 0,
      ],
    },
    {
      path: 'Hips.quaternion',
      valueType: 'quaternion',
      times: [0, 1],
      values: [0, 0, 0, 1, 0, 0, 0, 1],
    },
  ];
}

function mismatchedLoop() {
  return [
    {
      path: 'Hips.position',
      valueType: 'vector3',
      times: [0, 1],
      values: [
        0, 10, 0,
        20, 10, 15,
      ],
    },
  ];
}

describe('loopSeamScore', () => {
  it('grades thresholds', () => {
    expect(gradeLoopSeamScore(0)).toBe('good');
    expect(gradeLoopSeamScore(0.04)).toBe('good');
    expect(gradeLoopSeamScore(0.05)).toBe('fair');
    expect(gradeLoopSeamScore(0.2)).toBe('poor');
  });

  it('scores a clean 0↔end seam as good', () => {
    const result = scoreLoopSeam(matchingLoop(), 1);
    expect(result.grade).toBe('good');
    expect(result.label).toMatch(/Good/);
    expect(result.label).toMatch(/0↔end/);
    expect(result.trackCount).toBeGreaterThan(0);
  });

  it('scores a mismatched seam as poor', () => {
    const result = scoreLoopSeam(mismatchedLoop(), 1);
    expect(result.grade).toBe('poor');
    expect(result.score).toBeGreaterThan(0.12);
  });

  it('uses In↔Out when both marks are set', () => {
    const tracks = [
      {
        path: 'Hips.position',
        valueType: 'vector3',
        times: [0, 0.25, 0.75, 1],
        values: [
          0, 0, 0,
          1, 10, 2,
          1, 10, 2,
          50, 0, 40,
        ],
      },
    ];
    const whole = scoreLoopSeam(tracks, 1);
    const region = scoreLoopSeam(tracks, 1, { start: 0.25, end: 0.75 });
    expect(region.label).toMatch(/In↔Out/);
    expect(region.grade).toBe('good');
    expect(whole.grade).toBe('poor');
  });
});

