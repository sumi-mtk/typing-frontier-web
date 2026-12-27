import { addResources, createResources } from './resources';
import { initialTown, analyze, type Network } from './city';
import type { GameState, Resources, TypingMetrics, TypingPrompt, TypingReward } from './types';

export const SAVE_VERSION = 2;

export const createInitialGameState = (): GameState => ({
  version: SAVE_VERSION,
  muted: false,
  resources: createResources({ coin: 18, wood: 8 }),
  town: initialTown(),
  guided: true,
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
  net: Network = analyze(state.town.plots),
): TypingReward => {
  const lengthFactor = Math.max(1, prompt.tokens.length);
  const accuracyFactor = Math.max(0.1, Math.min(1, metrics.accuracy));
  const speedFactor = 1 + Math.min(0.55, metrics.cpm / 520);
  const comboFactor = 1 + Math.min(0.85, metrics.combo * (0.025 + net.best.workshop * 0.035));
  const baseScore = Math.round(lengthFactor * 12 * accuracyFactor * speedFactor * comboFactor);

  const resources = createResources();

  for (const resource of Object.keys(BASE_REWARD) as Array<keyof Resources>) {
    const bias = prompt.rewardBias?.[resource] ?? 1;
    const resourceMultiplier =
      1 +
      net.best[
        ({ coin: 'camp', wood: 'lumberYard', stone: 'quarry', knowledge: 'library' } as const)[
          resource
        ]
      ] *
        (resource === 'coin' ? 0.08 : 0.16);
    const reward = BASE_REWARD[resource] * lengthFactor * accuracyFactor * speedFactor;
    resources[resource] = Math.max(0, Math.round(reward * comboFactor * resourceMultiplier * bias));
  }

  return {
    resources: { ...resources, coin: resources.coin + net.bonus },
    score: baseScore,
  };
};

export const applyTypingReward = (
  state: GameState,
  prompt: TypingPrompt,
  metrics: TypingMetrics,
  net: Network = analyze(state.town.plots),
): GameState => {
  const reward = calculateTypingReward(state, prompt, metrics, net);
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
