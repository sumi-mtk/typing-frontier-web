import { X } from 'lucide-react';
import type { PlayerStats } from '../domain/types';
import type { RefObject } from 'react';
export function StatsPanel({
  stats,
  dialog,
  reset,
}: {
  stats: PlayerStats;
  dialog: RefObject<HTMLDialogElement | null>;
  reset: () => void;
}) {
  return (
    <dialog className="paper" ref={dialog} aria-labelledby="stats-title">
      <div className="row">
        <h2 id="stats-title">開拓の記録</h2>
        <button aria-label="記録を閉じる" onClick={() => dialog.current?.close()}>
          <X />
        </button>
      </div>
      <dl>
        {Object.entries({
          スコア: stats.totalScore,
          完成した問題: stats.completedPrompts,
          最高コンボ: stats.bestCombo,
          '最高速度（打鍵数／分）': stats.fastestCpm,
          ミス: stats.totalMistakes,
        }).map(([label, value]) => (
          <div className="row" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <button className="danger" onClick={reset}>
        島をリセット
      </button>
    </dialog>
  );
}
