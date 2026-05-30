import type { PlayerStats } from '../domain/types';

export const StatsPanel = ({ stats }: { stats: PlayerStats }) => {
  const accuracy =
    stats.totalKeystrokes === 0 ? 1 : Math.max(0, 1 - stats.totalMistakes / stats.totalKeystrokes);

  return (
    <section className="stats-panel" aria-labelledby="stats-heading">
      <p className="eyebrow">Record</p>
      <h2 id="stats-heading">Stats</h2>
      <dl className="stats-grid">
        <div>
          <dt>Score</dt>
          <dd>{stats.totalScore}</dd>
        </div>
        <div>
          <dt>Clear</dt>
          <dd>{stats.completedPrompts}</dd>
        </div>
        <div>
          <dt>Combo</dt>
          <dd>{stats.currentCombo}</dd>
        </div>
        <div>
          <dt>Best</dt>
          <dd>{stats.bestCombo}</dd>
        </div>
        <div>
          <dt>Accuracy</dt>
          <dd>{Math.round(accuracy * 100)}%</dd>
        </div>
        <div>
          <dt>Fastest</dt>
          <dd>{stats.fastestCpm}</dd>
        </div>
      </dl>
    </section>
  );
};
