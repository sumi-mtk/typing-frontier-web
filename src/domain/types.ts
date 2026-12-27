export const RESOURCE_TYPES = ['coin', 'wood', 'stone', 'knowledge'] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];
export type Resources = Record<ResourceType, number>;

export const BUILDING_IDS = ['camp', 'lumberYard', 'quarry', 'library', 'workshop'] as const;
export type BuildingId = (typeof BUILDING_IDS)[number];

export const SHOPS = ['bakery', 'fish', 'florist', 'cafe'] as const;
export type Kind =
  | BuildingId
  | (typeof SHOPS)[number]
  | 'road'
  | 'plaza'
  | 'house'
  | 'lamp'
  | 'bench'
  | 'tree'
  | 'flowers'
  | 'fountain';
export type Cell = { x: number; z: number };
export type Plot = Cell & { kind: Kind; rotation: number; level: number };
export type Town = { plots: readonly Plot[]; extent: number };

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
  muted: boolean;
  resources: Resources;
  town: Town;
  guided: boolean;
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
