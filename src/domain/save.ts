import { BUILDING_IDS, RESOURCE_TYPES, type PlayerStats, type Kind, type Plot } from './types';
import {
  catalog,
  initialTown,
  analyze,
  footprint,
  terrainIssue,
  key,
  land,
  areas,
  plot,
} from './city';
import { SAVE_VERSION, createInitialGameState } from './game';
export const SAVE_KEY = 'typing-frontier-save';
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const count = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
function migrate(data: unknown) {
  if (
    !record(data) ||
    (data.version !== 1 && data.version !== SAVE_VERSION) ||
    !record(data.resources) ||
    !record(data.stats)
  )
    return null;
  const state = createInitialGameState();
  if (data.version === SAVE_VERSION) {
    if (typeof data.muted !== 'boolean') return null;
    state.muted = data.muted;
  }
  for (const key of RESOURCE_TYPES) {
    const value = data.resources[key];
    if (!count(value)) return null;
    state.resources[key] = value;
  }
  if (data.version === 1) {
    if (!record(data.buildings)) return null;
    const levels = { camp: 0, lumberYard: 0, quarry: 0, library: 0, workshop: 0 };
    for (const id of BUILDING_IDS) {
      const b = data.buildings[id];
      if (!record(b) || b.id !== id || !count(b.level) || b.level > 5) return null;
      levels[id] = b.level;
    }
    state.town = initialTown(levels);
    state.guided = false;
  } else {
    if (!record(data.town) || typeof data.guided !== 'boolean') return null;
    const { plots, extent } = data.town;
    if (
      !count(extent) ||
      extent >= areas.length ||
      !Array.isArray(plots) ||
      plots.length > land.length
    )
      return null;
    const placed: Plot[] = [];
    const occupied = new Set<string>();
    for (const p of plots) {
      if (
        !record(p) ||
        typeof p.kind !== 'string' ||
        !Object.hasOwn(catalog, p.kind) ||
        typeof p.x !== 'number' ||
        typeof p.z !== 'number' ||
        !count(p.rotation) ||
        p.rotation > 3 ||
        !count(p.level) ||
        p.level < 1
      )
        return null;
      const item = plot(p.kind as Kind, { x: p.x, z: p.z }, p.rotation, p.level);
      if (item.level > catalog[item.kind].max) return null;
      for (const cell of footprint(item)) {
        if (terrainIssue(cell, extent) || occupied.has(key(cell))) return null;
        occupied.add(key(cell));
      }
      placed.push(item);
    }
    if (analyze(placed).stage > extent) return null;
    state.town = { plots: placed, extent };
    state.guided = data.guided;
  }
  for (const key of Object.keys(state.stats) as (keyof PlayerStats)[]) {
    const value = data.stats[key];
    if (!count(value)) return null;
    state.stats[key] = value;
  }
  return state;
}
export function readSave(raw: string | null) {
  if (raw === null) return { state: createInitialGameState(), invalid: false };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state: createInitialGameState(), invalid: true };
  }
  const state = migrate(data);
  return { state: state ?? createInitialGameState(), invalid: !state };
}
export const parseSavedGame = (raw: string | null) => readSave(raw).state;
