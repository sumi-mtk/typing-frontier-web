import {
  createResources,
  scaleResources,
  hasResources,
  subtractResources,
  addResources,
  ZERO_RESOURCES,
} from './resources';
import {
  BUILDING_IDS,
  SHOPS,
  type Cell,
  type BuildingId,
  type Kind,
  type Resources,
  type Town,
  type Plot,
  type GameState,
} from './types';

export const CELL = 0.39;
export const areas = [5, 7, 9, 11, 14];
export const stages = ['浜辺', '開拓村', '港町', '交易都市', '星の都'];
export const thresholds = [0, 5, 14, 30, 55];
export const step = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
];
export function coast(a: number) {
  return 7 + 0.34 * Math.sin(3 * a + 0.5) + 0.28 * Math.cos(5 * a) + 0.19 * Math.sin(9 * a);
}
function item(
  name: string,
  coin: number,
  wood = 0,
  stone = 0,
  knowledge = 0,
  width = 1,
  depth = 1,
  max = 1,
) {
  return { name, cost: createResources({ coin, wood, stone, knowledge }), width, depth, max };
}
export const catalog = {
  road: item('道路', 1),
  plaza: item('広場', 4, 0, 1),
  house: item('家', 10, 4, 0, 0, 1, 1, 3),
  bakery: item('パン屋', 20, 6, 0, 0, 2, 1, 3),
  fish: item('魚屋', 22, 5, 0, 0, 2, 1, 3),
  florist: item('花屋', 18, 5, 0, 0, 2, 1, 3),
  cafe: item('カフェ', 24, 6, 1, 0, 2, 1, 3),
  lamp: item('街灯', 5, 1),
  bench: item('ベンチ', 3, 2),
  tree: item('木', 3),
  flowers: item('花壇', 4, 1),
  fountain: item('噴水', 15, 0, 6, 0, 2, 2),
  camp: item('野営地', 24, 6, 0, 0, 2, 2, 5),
  lumberYard: item('製材所', 30, 10, 0, 0, 2, 2, 5),
  quarry: item('採石場', 42, 16, 0, 0, 2, 2, 5),
  library: item('図書館', 55, 14, 18, 0, 2, 2, 5),
  workshop: item('工房', 70, 25, 20, 12, 2, 2, 5),
} satisfies Record<Kind, ReturnType<typeof item>>;
export const facilities = {
  camp: '金貨',
  lumberYard: '木材',
  quarry: '石材',
  library: '知識',
  workshop: 'コンボ',
};
export function facility(k: Kind): k is BuildingId {
  return BUILDING_IDS.some((id) => id === k);
}
export function shop(k: Kind) {
  return SHOPS.some((id) => id === k);
}
export const key = ({ x, z }: Cell) => x + ',' + z;
export const same = (a: Cell, b: Cell) => a.x === b.x && a.z === b.z;
export function plot(kind: Kind, { x, z }: Cell, rotation = 0, level = 1): Plot {
  return { kind, x, z, rotation, level };
}
export function size({ kind, rotation }: Plot) {
  const { width, depth } = catalog[kind];
  return rotation % 2 ? { width: depth, depth: width } : { width, depth };
}
export function footprint(p: Plot) {
  const { width, depth } = size(p);
  return Array.from({ length: width * depth }, (_, i) => ({
    x: p.x + (i % width),
    z: p.z + Math.floor(i / width),
  }));
}
export function center(p: Plot) {
  const { width, depth } = size(p);
  return { x: (p.x + width / 2) * CELL, z: (p.z + depth / 2) * CELL };
}
export function neighbors(c: Cell) {
  return step.map((d) => ({ x: c.x + d.x, z: c.z + d.z }));
}
export function terrainIssue(c: Cell, extent: number) {
  const x = (c.x + 0.5) * CELL,
    z = (c.z + 0.5) * CELL;
  if (
    !Number.isInteger(c.x) ||
    !Number.isInteger(c.z) ||
    Math.abs(c.x + 0.5) > 14 ||
    Math.abs(c.z + 0.5) > 11 ||
    Math.hypot(x, z / 0.79) + 0.33 > coast(Math.atan2(z / 0.79, x)) * 0.77
  )
    return '海岸には置けません';
  if (Math.hypot(x - 2.05, z + 3.05) < 1.54) return '灯台の岩場です';
  if (z > 3.4 && Math.abs(x - 0.2) < 1.3) return '桟橋の入口です';
  if (
    Math.abs(c.x + 0.5) > areas[extent]! ||
    Math.abs(c.z + 0.5) > Math.min(11, areas[extent]! - 1)
  )
    return '発展すると使える土地です';
  return '';
}
export const land = Array.from({ length: 28 * 22 }, (_, i) => ({
  x: (i % 28) - 14,
  z: Math.floor(i / 28) - 11,
})).filter((c) => !terrainIssue(c, 4));
export function roadLine(from: Cell, to: Cell): Cell[] {
  const cells = [{ x: from.x, z: from.z }];
  let { x, z } = from;
  const dx = Math.abs(to.x - x),
    dz = Math.abs(to.z - z);
  if (!Number.isInteger(dx) || !Number.isInteger(dz) || dx + dz > 64) return [];
  for (let i = 0; i < dx + dz; i++) {
    if (Math.abs(to.x - x) * dz >= Math.abs(to.z - z) * dx && x !== to.x) x += Math.sign(to.x - x);
    else z += Math.sign(to.z - z);
    cells.push({ x, z });
  }
  return cells;
}
export function initialTown(levels?: Record<BuildingId, number>): Town {
  const plots: Plot[] = [plot('house', { x: -3, z: 1 })];
  if (!levels) plots.push(plot('camp', { x: -1, z: -2 }));
  else {
    const starts = {
      camp: [-1, -2],
      lumberYard: [-5, -2],
      quarry: [3, -2],
      library: [-5, 1],
      workshop: [3, 1],
    } as const;
    for (const id of BUILDING_IDS)
      if (levels[id]) {
        const [x, z] = starts[id];
        plots.push(plot(id, { x, z }, 0, levels[id]));
      }
  }
  for (const c of roadLine({ x: levels ? -5 : -3, z: 0 }, { x: levels ? 4 : -2, z: 0 }))
    plots.push(plot('road', c));
  return { plots, extent: analyze(plots).stage };
}
export function analyze(plots: readonly Plot[]) {
  const occupied = new Map<string, Plot>();
  const roads = new Map<string, Plot>();
  const best = { camp: 0, lumberYard: 0, quarry: 0, library: 0, workshop: 0 };
  let levels = 0;
  for (const p of plots) {
    for (const cell of footprint(p)) occupied.set(key(cell), p);
    if (p.kind === 'road') roads.set(key(p), p);
    if (facility(p.kind)) {
      best[p.kind] = Math.max(best[p.kind], p.level);
      levels += p.level;
    }
  }
  const masks = new Map<Plot, number>();
  const components = new Map<string, Set<Plot>>();
  for (const [k, road] of roads) {
    if (components.has(k)) continue;
    const members = new Set<Plot>();
    const queue = [road];
    components.set(k, members);
    for (const p of queue) {
      let mask = 0;
      neighbors(p).forEach((n, i) => {
        const q = occupied.get(key(n));
        if (!q) return;
        if (q.kind !== 'road') {
          if (shop(q.kind) || q.kind === 'house') members.add(q);
          return;
        }
        mask |= 1 << i;
        if (!components.has(key(q))) {
          queue.push(q);
          components.set(key(q), members);
        }
      });
      masks.set(p, mask);
    }
  }
  const active = new Set<Plot>();
  const connected = new Set<Set<Plot>>();
  for (const group of new Set(components.values())) {
    const buildings = [...group];
    if (buildings.some((p) => shop(p.kind)) && buildings.some((p) => p.kind === 'house')) {
      connected.add(group);
      for (const p of group) active.add(p);
    }
  }
  const liveRoads = [...roads.values()].filter((p) => connected.has(components.get(key(p))!));
  const effects = new Map<Plot, number>();
  const stores: Plot[] = [];
  let residents = 0,
    bonus = 0;
  for (const p of active) {
    const garden = footprint(p).some((c) =>
      neighbors(c).some((n) => {
        const kind = occupied.get(key(n))?.kind;
        return kind === 'flowers' || kind === 'plaza';
      }),
    );
    const benefit = p.level * (p.kind === 'house' ? 2 : 1) + Number(garden);
    effects.set(p, benefit);
    if (p.kind === 'house') residents += benefit;
    else {
      stores.push(p);
      bonus += benefit;
    }
  }
  const points = levels + residents + stores.length * 2;
  const stage = thresholds.findLastIndex((n) => n <= points);
  return {
    occupied,
    roads,
    masks,
    active,
    stores,
    best,
    residents,
    levels,
    points,
    stage,
    bonus,
    liveRoads,
    effects,
  };
}
export type Network = ReturnType<typeof analyze>;
export type Edit =
  | { type: 'place'; plot: Plot }
  | { type: 'road'; path: readonly Cell[] }
  | { type: 'move'; from: Plot; to: Cell; rotation: number }
  | { type: 'remove' | 'upgrade'; from: Plot };
export function price(kind: Kind, town: Town, level = 0) {
  const base = catalog[kind].cost;
  if (level) return scaleResources(base, 1.55 ** level);
  if (catalog[kind].max === 1) return base;
  const count = town.plots.filter((p) => p.kind === kind).length;
  return createResources({ ...base, coin: base.coin + count * 3 });
}
export function preview(town: Town, net: Network, resources: Resources, edit: Edit) {
  const from = 'from' in edit ? edit.from : null;
  let reason = from && !town.plots.includes(from) ? '対象がありません' : '';
  let cost = ZERO_RESOURCES;
  let add: Plot[] = [];
  if (edit.type === 'road') {
    const unique = new Map<string, Cell>();
    for (const [i, c] of edit.path.entries()) {
      const prev = edit.path[i - 1];
      if (prev && Math.abs(prev.x - c.x) + Math.abs(prev.z - c.z) > 1)
        reason = '道路が途切れています';
      if (!net.roads.has(key(c))) unique.set(key(c), c);
    }
    add = [...unique.values()].map((c) => plot('road', c));
    if (!add.length) reason = '新しいマスを選んでください';
    cost = scaleResources(catalog.road.cost, add.length);
  } else if (edit.type === 'place') {
    add = [edit.plot];
    if (edit.plot.level !== 1) reason = 'レベルが不正です';
    cost = price(edit.plot.kind, town);
  } else if (edit.type === 'move') {
    add = [plot(edit.from.kind, edit.to, edit.rotation, edit.from.level)];
    if (same(edit.from, edit.to) && edit.from.rotation === edit.rotation)
      reason = '移動先を選んでください';
  } else if (edit.type === 'upgrade') {
    const { kind, level } = edit.from;
    if (level >= catalog[kind].max) reason = '最大レベルです';
    cost = price(kind, town, level);
    add = [{ ...edit.from, level: level + 1 }];
  } else {
    const { kind, level } = edit.from;
    let paid = catalog[kind].cost;
    for (let i = 1; i < level; i++) paid = addResources(paid, price(kind, town, i));
    cost = createResources({
      coin: -Math.floor(paid.coin / 2),
      wood: -Math.floor(paid.wood / 2),
      stone: -Math.floor(paid.stone / 2),
      knowledge: -Math.floor(paid.knowledge / 2),
    });
  }
  for (const p of add) {
    if (!Number.isInteger(p.rotation) || p.rotation < 0 || p.rotation > 3)
      reason = '向きが不正です';
    for (const c of footprint(p)) {
      reason ||= terrainIssue(c, town.extent);
      const hit = net.occupied.get(key(c));
      if (hit && hit !== from) reason ||= 'ほかのものと重なります';
    }
  }
  if (!hasResources(resources, cost)) reason ||= '資源が足りません';
  return { add, from, reason, cost };
}
export type Change = { town: Town; cost: Resources };
export function applyEdit(state: GameState, edit: Edit) {
  const plan = preview(state.town, analyze(state.town.plots), state.resources, edit);
  if (plan.reason) return state;
  const plots = state.town.plots.filter((p) => p !== plan.from).concat(plan.add);
  const next = analyze(plots);
  const extent = Math.max(state.town.extent, next.stage);
  return {
    ...state,
    town: { plots, extent },
    guided: state.guided && !next.stores.length,
    resources: subtractResources(state.resources, plan.cost),
  };
}
export function remember(history: readonly Change[], before: GameState, after: GameState) {
  if (before === after) return history;
  return [
    ...history.slice(-29),
    { town: before.town, cost: subtractResources(before.resources, after.resources) },
  ];
}
export function undo(state: GameState, change: Change): GameState {
  return { ...state, town: change.town, resources: addResources(state.resources, change.cost) };
}

// 連続するイベントがまとめられても、始点と終点の間の曲がり角を残す。
export function extendRoad(path: Cell[], samples: readonly Cell[]) {
  let result = path;
  for (const cell of samples) {
    const last = result.at(-1);
    if (last && same(last, cell)) continue;
    if (result === path) result = path.slice();
    if (last) result.push(...roadLine(last, cell).slice(1));
    else result.push(cell);
  }
  return result;
}
