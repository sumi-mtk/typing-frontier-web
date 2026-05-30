import type { Resources } from '../domain/types';

const RESOURCE_LABELS: Record<keyof Resources, string> = {
  coin: 'coin',
  wood: 'wood',
  stone: 'stone',
  knowledge: 'knowledge',
};

export const ResourcePanel = ({ resources }: { resources: Resources }) => (
  <section className="resource-panel" aria-labelledby="resource-heading">
    <p className="eyebrow">Stock</p>
    <h2 id="resource-heading">Resources</h2>
    <div className="resource-grid">
      {(Object.keys(RESOURCE_LABELS) as Array<keyof Resources>).map((resource) => (
        <div className={`resource resource-${resource}`} key={resource}>
          <span>{RESOURCE_LABELS[resource]}</span>
          <strong>{resources[resource]}</strong>
        </div>
      ))}
    </div>
  </section>
);
