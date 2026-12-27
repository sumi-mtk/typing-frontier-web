import { analyze, footprint, key, neighbors, plot } from '../src/domain/city';
import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, createInitialGameState } from '../src/domain/game';
import { readSave, parseSavedGame } from '../src/domain/save';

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

it('version 1 の建設状況、資源、記録を引き継ぐ', () => {
  const state = createInitialGameState();
  state.resources.stone = 84;
  state.stats.totalScore = 930;
  const levels = { camp: 5, lumberYard: 3, quarry: 1, library: 4, workshop: 2 };
  const buildings = Object.fromEntries(
    Object.entries(levels).map(([id, level]) => [id, { id, level }]),
  );
  const loaded = readSave(
    JSON.stringify({ version: 1, buildings, stats: state.stats, resources: state.resources }),
  );
  expect(loaded.invalid).toBe(false);
  expect(loaded.state.stats).toEqual(state.stats);
  expect(loaded.state.resources).toEqual(state.resources);
  const network = analyze(loaded.state.town.plots);
  expect(network.best).toEqual(levels);
  for (const p of loaded.state.town.plots.filter((p) => p.kind !== 'road')) {
    expect(footprint(p).some((c) => neighbors(c).some((n) => network.roads.has(key(n))))).toBe(
      true,
    );
  }
  expect(readSave(JSON.stringify(loaded.state))).toEqual(loaded);
  expect(parseSavedGame(JSON.stringify({ ...state, muted: true })).muted).toBe(true);
});
it('初回起動と破損を区別する', () => {
  const state = createInitialGameState();
  expect(readSave(null)).toEqual({ state, invalid: false });
  for (const raw of [
    '',
    '{',
    'null',
    JSON.stringify({ ...state, muted: 0 }),
    JSON.stringify({ ...state, stats: {} }),
    JSON.stringify({ ...state, resources: { ...state.resources, coin: -3 } }),
    ...[
      plot('camp', { x: 0, z: 0 }, 0, 9),
      plot('road', { x: -3, z: 1 }),
      plot('house', { x: 80, z: 6 }),
      plot('house', { x: 0, z: 1 }, 4),
      { kind: 'constructor' },
    ].map((p) =>
      JSON.stringify({ ...state, town: { extent: 0, plots: [...state.town.plots, p] } }),
    ),
  ]) {
    expect(readSave(raw)).toEqual({ state, invalid: true });
  }
});
