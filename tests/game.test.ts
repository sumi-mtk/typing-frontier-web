import { describe, expect, it } from 'vitest';
import { analyze, applyEdit, plot, price } from '../src/domain/city';
import { createInitialGameState, calculateTypingReward } from '../src/domain/game';
import { createResources } from '../src/domain/resources';
import type { GameState, TypingMetrics, TypingPrompt } from '../src/domain/types';

const prompt: TypingPrompt = {
  id: 'test',
  text: 'しるし',
  tokens: [
    { kana: 'し', romaji: ['shi', 'si'] },
    { kana: 'る', romaji: ['ru'] },
    { kana: 'し', romaji: ['shi', 'si'] },
  ],
};

const metrics = (overrides: Partial<TypingMetrics> = {}): TypingMetrics => ({
  accuracy: 1,
  cpm: 280,
  combo: 1,
  elapsedMs: 2000,
  mistakes: 0,
  keystrokes: 7,
  ...overrides,
});

const wealthyState = (): GameState => ({
  ...createInitialGameState(),
  resources: createResources({ coin: 1000, wood: 1000, stone: 1000, knowledge: 1000 }),
});

describe('reward calculation', () => {
  it('increases reward for higher accuracy', () => {
    const state = createInitialGameState();
    const low = calculateTypingReward(state, prompt, metrics({ accuracy: 0.5 }));
    const high = calculateTypingReward(state, prompt, metrics({ accuracy: 1 }));

    expect(high.resources.coin).toBeGreaterThan(low.resources.coin);
    expect(high.score).toBeGreaterThan(low.score);
  });

  it('increases reward for higher combo', () => {
    const state = createInitialGameState();
    const low = calculateTypingReward(state, prompt, metrics({ combo: 1 }));
    const high = calculateTypingReward(state, prompt, metrics({ combo: 12 }));

    expect(high.resources.coin).toBeGreaterThan(low.resources.coin);
    expect(high.score).toBeGreaterThan(low.score);
  });

  it('applies building effects', () => {
    const state = wealthyState();
    const upgraded = {
      ...state,
      town: { extent: 1, plots: [plot('camp', { x: 0, z: 0 }, 0, 5)] },
    };
    const normal = calculateTypingReward(state, prompt, metrics());
    const boosted = calculateTypingReward(upgraded, prompt, metrics());

    expect(boosted.resources.coin).toBeGreaterThan(normal.resources.coin);
  });
});

describe('building upgrades', () => {
  it('upgrades only when resources are enough', () => {
    const state = createInitialGameState();

    expect(applyEdit(state, { type: 'place', plot: plot('workshop', { x: 2, z: 1 }) })).toBe(state);
  });
  it('spends resources after upgrade', () => {
    const state = wealthyState();
    const from = state.town.plots.find((p) => p.kind === 'camp')!;
    const cost = price('camp', state.town, 1);
    const upgraded = applyEdit(state, { type: 'upgrade', from });
    expect(analyze(upgraded.town.plots).best.camp).toBe(2);
    expect(upgraded.resources.coin).toBe(state.resources.coin - cost.coin);
    expect(upgraded.resources.wood).toBe(state.resources.wood - cost.wood);
  });
});
