/**
 * Package Game window progress. Percents follow the real packaging stages.
 */

const STAGES = {
  building: { percent: 25, label: 'Building the player…' },
  planning: { percent: 70, label: 'Collecting the files this game needs…' },
  writing: { percent: 90, label: 'Writing the game package…' },
  done: { percent: 100, label: 'The game package is ready.' },
};

export function packageGamePercent(stage, state = 'running') {
  if (state === 'ok' || stage === 'done') return 100;
  return STAGES[stage]?.percent ?? 10;
}

export function packageGameStageLabel(stage, state = 'running') {
  if (state === 'ok' || stage === 'done') return STAGES.done.label;
  if (state === 'error') return '';
  return STAGES[stage]?.label || 'Packaging…';
}
