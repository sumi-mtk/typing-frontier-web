import { Coins, Trees, Mountain, BookOpen } from 'lucide-react';
import { RESOURCE_TYPES, type Resources } from '../domain/types';
const labels = { coin: '金貨', wood: '木材', stone: '石材', knowledge: '知識' };
const icons = { coin: Coins, wood: Trees, stone: Mountain, knowledge: BookOpen };
export function ResourcePanel({
  resources,
  stock,
  gain = false,
}: {
  resources: Resources;
  stock?: Resources;
  gain?: boolean;
}) {
  return (
    <ul
      className="resources"
      aria-label={stock ? '必要な資源' : gain ? '獲得した資源' : '持っている資源'}
    >
      {RESOURCE_TYPES.map((key) => {
        const Icon = icons[key];
        if ((stock || gain) && !resources[key]) return null;
        return (
          <li key={key} title={labels[key]} data-low={stock && stock[key] < resources[key]}>
            <Icon className={key} size={23} aria-hidden />
            <span className="sr">{labels[key]}</span>
            {gain ? '+' : ''}
            {stock && stock[key] + '/'}
            {resources[key]}
          </li>
        );
      })}
    </ul>
  );
}
