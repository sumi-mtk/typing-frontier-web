import { createResources, hasResources, scaleResources, subtractResources } from './resources';
import {
  BUILDING_IDS,
  RESOURCE_TYPES,
  type BuildingDefinition,
  type BuildingId,
  type BuildingState,
  type GameState,
  type Resources,
} from './types';

export const BUILDINGS: Record<BuildingId, BuildingDefinition> = {
  camp: {
    id: 'camp',
    name: 'Camp',
    shortName: 'CP',
    description: 'coin gain',
    maxLevel: 5,
    baseCost: createResources({ coin: 24, wood: 6 }),
    effect: { resource: 'coin', resourceBonusPerLevel: 0.08 },
  },
  lumberYard: {
    id: 'lumberYard',
    name: 'Lumber Yard',
    shortName: 'LY',
    description: 'wood gain',
    maxLevel: 5,
    baseCost: createResources({ coin: 30, wood: 10 }),
    effect: { resource: 'wood', resourceBonusPerLevel: 0.16 },
  },
  quarry: {
    id: 'quarry',
    name: 'Quarry',
    shortName: 'QR',
    description: 'stone gain',
    maxLevel: 5,
    baseCost: createResources({ coin: 42, wood: 16 }),
    effect: { resource: 'stone', resourceBonusPerLevel: 0.16 },
  },
  library: {
    id: 'library',
    name: 'Library',
    shortName: 'LB',
    description: 'knowledge gain',
    maxLevel: 5,
    baseCost: createResources({ coin: 55, wood: 14, stone: 18 }),
    effect: { resource: 'knowledge', resourceBonusPerLevel: 0.16 },
  },
  workshop: {
    id: 'workshop',
    name: 'Workshop',
    shortName: 'WS',
    description: 'combo gain',
    maxLevel: 5,
    baseCost: createResources({ coin: 70, wood: 25, stone: 20, knowledge: 12 }),
    effect: { comboBonusPerLevel: 0.035 },
  },
};

export const createInitialBuildings = (): Record<BuildingId, BuildingState> => ({
  camp: { id: 'camp', level: 1 },
  lumberYard: { id: 'lumberYard', level: 0 },
  quarry: { id: 'quarry', level: 0 },
  library: { id: 'library', level: 0 },
  workshop: { id: 'workshop', level: 0 },
});

export const getUpgradeCost = (buildingId: BuildingId, currentLevel: number): Resources | null => {
  const definition = BUILDINGS[buildingId];

  if (currentLevel >= definition.maxLevel) {
    return null;
  }

  const costGrowth = Math.pow(1.55, currentLevel);
  return scaleResources(definition.baseCost, costGrowth);
};

export const canUpgradeBuilding = (state: GameState, buildingId: BuildingId): boolean => {
  const building = state.buildings[buildingId];
  const cost = getUpgradeCost(buildingId, building.level);

  return cost !== null && hasResources(state.resources, cost);
};

export const upgradeBuilding = (state: GameState, buildingId: BuildingId): GameState => {
  const building = state.buildings[buildingId];
  const cost = getUpgradeCost(buildingId, building.level);

  if (cost === null || !hasResources(state.resources, cost)) {
    return state;
  }

  return {
    ...state,
    resources: subtractResources(state.resources, cost),
    buildings: {
      ...state.buildings,
      [buildingId]: {
        id: buildingId,
        level: building.level + 1,
      },
    },
  };
};

export const getResourceMultiplier = (
  buildings: Record<BuildingId, BuildingState>,
  resource: keyof Resources,
): number => {
  const multiplier = BUILDING_IDS.reduce((total, buildingId) => {
    const definition = BUILDINGS[buildingId];
    const level = buildings[buildingId].level;

    if (definition.effect.resource !== resource) {
      return total;
    }

    return total + level * (definition.effect.resourceBonusPerLevel ?? 0);
  }, 1);

  return Number(multiplier.toFixed(4));
};

export const getComboMultiplier = (
  buildings: Record<BuildingId, BuildingState>,
  combo: number,
): number => {
  const workshopLevel = buildings.workshop.level;
  const workshopBonus = workshopLevel * (BUILDINGS.workshop.effect.comboBonusPerLevel ?? 0);
  const comboBonus = Math.min(0.85, combo * (0.025 + workshopBonus));

  return Number((1 + comboBonus).toFixed(4));
};

export const getDevelopedBuildingCount = (buildings: Record<BuildingId, BuildingState>): number =>
  RESOURCE_TYPES.length + BUILDING_IDS.filter((id) => buildings[id].level > 0).length;
