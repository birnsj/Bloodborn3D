import { particleOpenArtProgress } from './particleOpenArtProgress.js';

/** Progress bar under OpenArt Generate while Estimate or Generate is waiting. */
export function ParticleOpenArtProgress({ phase, busyStartedAt, now, label }) {
  const progress = particleOpenArtProgress({ phase, busyStartedAt, now, label });
  if (!progress) return null;
  return (
    <div
      className="bb-particle-ai__progress"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress.percent}
      aria-label={progress.label}
    >
      <div className="bb-particle-ai__progress-bar">
        <div
          className="bb-particle-ai__progress-fill"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
      <span className="bb-particle-ai__progress-label">
        {progress.label}
        {' '}
        ({progress.percent}%)
      </span>
    </div>
  );
}
