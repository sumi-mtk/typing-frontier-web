import { Hammer } from 'lucide-react';
import { BUILDINGS, canUpgradeBuilding, getUpgradeCost } from '../domain/city';
import { BUILDING_IDS, RESOURCE_TYPES, type BuildingId, type GameState } from '../domain/types';

type BuildingPanelProps = {
  state: GameState;
  onUpgrade: (buildingId: BuildingId) => void;
};

export const BuildingPanel = ({ state, onUpgrade }: BuildingPanelProps) => (
  <section className="building-panel" aria-labelledby="building-heading">
    <p className="eyebrow">Build</p>
    <h2 id="building-heading">Buildings</h2>
    <div className="building-list">
      {BUILDING_IDS.map((id) => {
        const definition = BUILDINGS[id];
        const level = state.buildings[id].level;
        const cost = getUpgradeCost(id, level);
        const canUpgrade = canUpgradeBuilding(state, id);

        return (
          <article className="building-item" key={id}>
            <div>
              <div className="building-name-row">
                <h3>{definition.name}</h3>
                <span>Lv {level}</span>
              </div>
              <p>{definition.description}</p>
              <p className="cost-line">
                {cost
                  ? RESOURCE_TYPES.filter((resource) => cost[resource] > 0)
                      .map((resource) => `${resource} ${cost[resource]}`)
                      .join(' / ')
                  : 'Max level'}
              </p>
            </div>
            <button
              className="primary-button"
              type="button"
              disabled={!canUpgrade}
              onClick={() => onUpgrade(id)}
            >
              <Hammer aria-hidden="true" size={16} />
              <span>{level === 0 ? 'Build' : 'Upgrade'}</span>
            </button>
          </article>
        );
      })}
    </div>
  </section>
);
