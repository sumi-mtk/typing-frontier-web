import { RESOURCE_TYPES, type Resources } from './types';

export const ZERO_RESOURCES: Resources = {
  coin: 0,
  wood: 0,
  stone: 0,
  knowledge: 0,
};

export const createResources = (partial: Partial<Resources> = {}): Resources => ({
  coin: partial.coin ?? 0,
  wood: partial.wood ?? 0,
  stone: partial.stone ?? 0,
  knowledge: partial.knowledge ?? 0,
});

export const addResources = (left: Resources, right: Resources): Resources => ({
  coin: left.coin + right.coin,
  wood: left.wood + right.wood,
  stone: left.stone + right.stone,
  knowledge: left.knowledge + right.knowledge,
});

export const subtractResources = (left: Resources, right: Resources): Resources => ({
  coin: left.coin - right.coin,
  wood: left.wood - right.wood,
  stone: left.stone - right.stone,
  knowledge: left.knowledge - right.knowledge,
});

export const hasResources = (available: Resources, cost: Resources): boolean =>
  RESOURCE_TYPES.every((resource) => available[resource] >= cost[resource]);

export const scaleResources = (resources: Resources, multiplier: number): Resources => ({
  coin: Math.max(0, Math.round(resources.coin * multiplier)),
  wood: Math.max(0, Math.round(resources.wood * multiplier)),
  stone: Math.max(0, Math.round(resources.stone * multiplier)),
  knowledge: Math.max(0, Math.round(resources.knowledge * multiplier)),
});
