import { expect, it } from 'vitest';
import {
  analyze,
  applyEdit,
  footprint,
  initialTown,
  land,
  plot,
  price,
  remember,
  roadLine,
  undo,
  type Change,
} from '../src/domain/city';
import { createInitialGameState, applyTypingReward } from '../src/domain/game';
import { question } from '../src/data/prompts';
import { createResources } from '../src/domain/resources';
import type { GameState, Kind } from '../src/domain/types';
const rich = (): GameState => ({
  ...createInitialGameState(),
  resources: createResources({ coin: 5000, wood: 1000, stone: 1000, knowledge: 1000 }),
});
const place = (s: GameState, k: Kind, x: number, z: number) =>
  applyEdit(s, { type: 'place', plot: plot(k, { x, z }) });
it('拡張しても海や岩場には建てられず、重なりや資源不足は一括で取り消す', () => {
  const s = rich();
  expect(land.length).toBeGreaterThan(320);
  expect(place(s, 'camp', -2, -1)).toBe(s);
  expect(place(s, 'house', 6, 1)).toBe(s);
  const full = { ...s, town: { ...s.town, extent: 4 } };
  for (const [x, z] of [
    [13, 10],
    [5, -8],
    [0, 10],
  ] as const)
    expect(place(full, 'house', x, z)).toBe(full);
  const poor = { ...s, resources: createResources({ coin: 2 }) };
  expect(applyEdit(poor, { type: 'road', path: roadLine({ x: 0, z: 0 }, { x: 4, z: 0 }) })).toBe(
    poor,
  );
  expect(applyEdit(s, { type: 'road', path: roadLine({ x: 0, z: 1 }, { x: 0, z: -1 }) })).toBe(s);
});
it('直線・曲がり角・分岐・交差点を隣接マスで判定し、同じ道の費用は重ねない', () => {
  const s = { ...rich(), town: { extent: 0, plots: [] } };
  const a = applyEdit(s, { type: 'road', path: roadLine({ x: -2, z: 0 }, { x: 2, z: 0 }) });
  const b = applyEdit(a, { type: 'road', path: roadLine({ x: 0, z: -2 }, { x: 0, z: 2 }) });
  expect(b.resources.coin).toBe(s.resources.coin - 9);
  const net = analyze(b.town.plots);
  expect(net.masks.get(net.roads.get('0,0')!)).toBe(15);
  expect(net.masks.get(net.roads.get('0,1')!)).toBe(5);
  expect(net.masks.get(net.roads.get('0,2')!)).toBe(1);
  const c = analyze(place(b, 'road', 1, 1).town.plots);
  expect(c.masks.get(c.roads.get('1,1')!)).toBe(9);
  expect(c.masks.get(c.roads.get('0,1')!)).toBe(7);
});
it('店と家が同じ道路網のときだけ効果が出て、花壇や広場は一度だけ加算する', () => {
  const s = place(rich(), 'bakery', 0, 1);
  expect(analyze(s.town.plots).bonus).toBe(0);
  const joined = applyEdit(s, { type: 'road', path: roadLine({ x: -2, z: 0 }, { x: 1, z: 0 }) });
  expect(analyze(joined.town.plots)).toMatchObject({ residents: 2, bonus: 1, stage: 1 });
  const green = place(place(joined, 'flowers', 0, 2), 'plaza', 1, 2);
  expect(analyze(green.town.plots).bonus).toBe(2);
  const cut = applyEdit(green, {
    type: 'remove',
    from: analyze(green.town.plots).roads.get('-1,0')!,
  });
  expect(analyze(cut.town.plots)).toMatchObject({ residents: 0, bonus: 0 });
  expect(cut.town.extent).toBe(1);
});
it('回転・移転・重複費用・返金を同じ規則で扱う', () => {
  const s = place(rich(), 'bakery', 0, 1);
  const from = s.town.plots.at(-1)!;
  const moved = applyEdit(s, { type: 'move', from, to: { x: 2, z: 0 }, rotation: 1 });
  expect(footprint(moved.town.plots.at(-1)!)).toEqual([
    { x: 2, z: 0 },
    { x: 2, z: 1 },
  ]);
  expect(moved.resources).toEqual(s.resources);
  expect(price('bakery', s.town).coin).toBe(23);
  expect(applyEdit(s, { type: 'remove', from }).resources.coin).toBe(s.resources.coin + 10);
  const repeat = place(s, 'camp', 2, -2);
  expect(analyze(repeat.town.plots).best.camp).toBe(1);
  expect(repeat.town.plots.length).toBe(s.town.plots.length + 1);
});
it('30手を保持し、途中で稼いだ報酬は戻さない', () => {
  let s = rich(),
    history: readonly Change[] = [];
  for (let i = 0; i < 30; i++) {
    const next = place(s, 'flowers', (i % 10) - 5, [-4, -3, 3][Math.floor(i / 10)]!);
    expect(next).not.toBe(s);
    history = remember(history, s, next);
    s = next;
  }
  expect(history.length).toBe(30);
  const earned = applyTypingReward(s, question(0), {
    accuracy: 1,
    cpm: 80,
    combo: 1,
    elapsedMs: 1100,
    mistakes: 0,
    keystrokes: 6,
  });
  const diff = earned.resources.coin - s.resources.coin;
  s = earned;
  for (const change of [...history].reverse()) s = undo(s, change);
  expect(s.town).toEqual(initialTown());
  expect(s.resources.coin).toBe(rich().resources.coin + diff);
  expect(s.stats.completedPrompts).toBe(1);
});
