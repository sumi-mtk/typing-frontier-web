import { addResources, createResources } from './resources';
import { createInitialBuildings, getComboMultiplier, getResourceMultiplier } from './city';
import type { GameState, Resources, TypingMetrics, TypingPrompt, TypingReward } from './types';

export const SAVE_VERSION = 1;

export const createInitialGameState = (): GameState => ({
  version: SAVE_VERSION,
  resources: createResources({ coin: 18, wood: 8 }),
  buildings: createInitialBuildings(),
  stats: {
    completedPrompts: 0,
    totalKeystrokes: 0,
    totalMistakes: 0,
    bestCombo: 0,
    currentCombo: 0,
    totalScore: 0,
    fastestCpm: 0,
  },
});

const BASE_REWARD: Resources = createResources({
  coin: 1.1,
  wood: 0.5,
  stone: 0.26,
  knowledge: 0.2,
});

export const calculateTypingReward = (
  state: GameState,
  prompt: TypingPrompt,
  metrics: TypingMetrics,
): TypingReward => {
  const lengthFactor = Math.max(1, prompt.text.length);
  const accuracyFactor = Math.max(0.1, Math.min(1, metrics.accuracy));
  const speedFactor = 1 + Math.min(0.55, metrics.cpm / 520);
  const comboFactor = getComboMultiplier(state.buildings, metrics.combo);
  const baseScore = Math.round(lengthFactor * 12 * accuracyFactor * speedFactor * comboFactor);

  const resources = createResources();

  for (const resource of Object.keys(BASE_REWARD) as Array<keyof Resources>) {
    const bias = prompt.rewardBias?.[resource] ?? 1;
    const resourceMultiplier = getResourceMultiplier(state.buildings, resource);
    const reward = BASE_REWARD[resource] * lengthFactor * accuracyFactor * speedFactor;
    resources[resource] = Math.max(0, Math.round(reward * comboFactor * resourceMultiplier * bias));
  }

  return {
    resources,
    score: baseScore,
  };
};

export const applyTypingReward = (
  state: GameState,
  prompt: TypingPrompt,
  metrics: TypingMetrics,
): GameState => {
  const reward = calculateTypingReward(state, prompt, metrics);
  const nextCombo = metrics.accuracy >= 0.98 ? state.stats.currentCombo + 1 : 0;

  return {
    ...state,
    resources: addResources(state.resources, reward.resources),
    stats: {
      completedPrompts: state.stats.completedPrompts + 1,
      totalKeystrokes: state.stats.totalKeystrokes + metrics.keystrokes,
      totalMistakes: state.stats.totalMistakes + metrics.mistakes,
      bestCombo: Math.max(state.stats.bestCombo, nextCombo),
      currentCombo: nextCombo,
      totalScore: state.stats.totalScore + reward.score,
      fastestCpm: Math.max(state.stats.fastestCpm, Math.round(metrics.cpm)),
    },
  };
};
