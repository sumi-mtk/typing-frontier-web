import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, createInitialGameState } from '../src/domain/game';
import { parseSavedGame } from '../src/domain/save';

describe('save data', () => {
  it('loads valid save data', () => {
    const state = createInitialGameState();
    const loaded = parseSavedGame(JSON.stringify(state));

    expect(loaded).toEqual(state);
  });

  it('does not crash with broken save data', () => {
    const loaded = parseSavedGame('{broken-json');

    expect(loaded).toEqual(createInitialGameState());
  });

  it('keeps a save version', () => {
    const loaded = parseSavedGame(JSON.stringify(createInitialGameState()));

    expect(loaded.version).toBe(SAVE_VERSION);
  });
});
