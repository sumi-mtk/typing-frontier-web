import {
  BUILDING_IDS,
  RESOURCE_TYPES,
  type BuildingId,
  type GameState,
  type Resources,
} from './types';
import { SAVE_VERSION, createInitialGameState } from './game';

export const SAVE_KEY = 'typing-frontier-save';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const numberOrZero = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

const parseResources = (value: unknown): Resources | null => {
  if (!isRecord(value)) {
    return null;
  }

  return {
    coin: numberOrZero(value.coin),
    wood: numberOrZero(value.wood),
    stone: numberOrZero(value.stone),
    knowledge: numberOrZero(value.knowledge),
  };
};

const isValidBuildingId = (value: string): value is BuildingId =>
  BUILDING_IDS.includes(value as BuildingId);

export const normalizeGameState = (value: unknown): GameState | null => {
  if (!isRecord(value) || value.version !== SAVE_VERSION) {
    return null;
  }

  const resources = parseResources(value.resources);
  const buildingsValue = value.buildings;
  const statsValue = value.stats;

  if (!resources || !isRecord(buildingsValue) || !isRecord(statsValue)) {
    return null;
  }

  const fallback = createInitialGameState();
  const buildings = { ...fallback.buildings };

  for (const id of BUILDING_IDS) {
    const savedBuilding = buildingsValue[id];

    if (!isRecord(savedBuilding) || savedBuilding.id !== id) {
      return null;
    }

    buildings[id] = {
      id,
      level: Math.max(0, Math.min(5, Math.floor(numberOrZero(savedBuilding.level)))),
    };
  }

  if (!RESOURCE_TYPES.every((resource) => Number.isFinite(resources[resource]))) {
    return null;
  }

  return {
    version: SAVE_VERSION,
    resources,
    buildings,
    stats: {
      completedPrompts: Math.floor(numberOrZero(statsValue.completedPrompts)),
      totalKeystrokes: Math.floor(numberOrZero(statsValue.totalKeystrokes)),
      totalMistakes: Math.floor(numberOrZero(statsValue.totalMistakes)),
      bestCombo: Math.floor(numberOrZero(statsValue.bestCombo)),
      currentCombo: Math.floor(numberOrZero(statsValue.currentCombo)),
      totalScore: Math.floor(numberOrZero(statsValue.totalScore)),
      fastestCpm: Math.floor(numberOrZero(statsValue.fastestCpm)),
    },
  };
};

export const parseSavedGame = (raw: string | null): GameState => {
  if (!raw) {
    return createInitialGameState();
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return normalizeGameState(parsed) ?? createInitialGameState();
  } catch {
    return createInitialGameState();
  }
};

export const loadGame = (storage: Pick<Storage, 'getItem'>): GameState => {
  try {
    return parseSavedGame(storage.getItem(SAVE_KEY));
  } catch {
    return createInitialGameState();
  }
};

export const saveGame = (storage: Pick<Storage, 'setItem'>, state: GameState): boolean => {
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
};

export const clearSavedGame = (storage: Pick<Storage, 'removeItem'>): boolean => {
  try {
    storage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
};

export const isBuildingId = isValidBuildingId;
