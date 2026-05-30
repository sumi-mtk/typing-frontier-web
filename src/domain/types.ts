export const RESOURCE_TYPES = ['coin', 'wood', 'stone', 'knowledge'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export type Resources = Record<ResourceType, number>;

export const BUILDING_IDS = ['camp', 'lumberYard', 'quarry', 'library', 'workshop'] as const;
export type BuildingId = (typeof BUILDING_IDS)[number];

export type BuildingState = {
  id: BuildingId;
  level: number;
};

export type BuildingDefinition = {
  id: BuildingId;
  name: string;
  shortName: string;
  description: string;
  maxLevel: number;
  baseCost: Resources;
  effect: {
    resource?: ResourceType;
    resourceBonusPerLevel?: number;
    comboBonusPerLevel?: number;
  };
};

export type PlayerStats = {
  completedPrompts: number;
  totalKeystrokes: number;
  totalMistakes: number;
  bestCombo: number;
  currentCombo: number;
  totalScore: number;
  fastestCpm: number;
};

export type GameState = {
  version: number;
  resources: Resources;
  buildings: Record<BuildingId, BuildingState>;
  stats: PlayerStats;
};

export type PromptToken = {
  kana: string;
  romaji: readonly string[];
};

export type TypingPrompt = {
  id: string;
  text: string;
  tokens: readonly PromptToken[];
  rewardBias?: Partial<Record<ResourceType, number>>;
};

export type TypingMetrics = {
  accuracy: number;
  cpm: number;
  combo: number;
  elapsedMs: number;
  mistakes: number;
  keystrokes: number;
};

export type TypingReward = {
  resources: Resources;
  score: number;
};
