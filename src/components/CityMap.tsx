import { BUILDINGS } from '../domain/city';
import { BUILDING_IDS, type BuildingId, type BuildingState } from '../domain/types';

type CityMapProps = {
  buildings: Record<BuildingId, BuildingState>;
};

export const CityMap = ({ buildings }: CityMapProps) => (
  <section className="city-map" aria-labelledby="city-heading">
    <div className="panel-title-row">
      <div>
        <p className="eyebrow">Town</p>
        <h2 id="city-heading">Frontier Map</h2>
      </div>
    </div>
    <div className="map-grid" role="list">
      {BUILDING_IDS.map((id) => {
        const definition = BUILDINGS[id];
        const level = buildings[id].level;

        return (
          <div
            className={`map-plot plot-${id} ${level > 0 ? 'plot-built' : 'plot-empty'}`}
            key={id}
            role="listitem"
            aria-label={`${definition.name} level ${level}`}
            data-level={level}
          >
            <div className="building-shape">
              <span>{definition.shortName}</span>
            </div>
            <strong>{definition.name}</strong>
            <small>Lv {level}</small>
          </div>
        );
      })}
    </div>
  </section>
);
