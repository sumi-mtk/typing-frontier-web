import * as T from 'three/webgpu';
import { Batch, type Shape, type makeIsland } from './island';
import { model } from './models';
import {
  CELL,
  center,
  facility,
  neighbors,
  key,
  land,
  shop,
  terrainIssue,
  type Network,
} from '../domain/city';
import type { Cell, Plot, Town } from '../domain/types';

type Island = ReturnType<typeof makeIsland>;
const up = new T.Vector3(0, 1, 0);
const front = new T.Vector3(0, 0, 1);
const box = new T.Matrix4();
const tone = new T.Color();
const matrix = new T.Matrix4();
const translate = new T.Matrix4();

// 形状ごとに描画をまとめ、必要な台数が増えた時だけバッファを広げる。
class Instances {
  group = new T.Group();
  meshes = new Map<Shape, T.InstancedMesh>();
  geo: Island['geo'];
  material: T.Material;
  shadows: boolean;
  constructor(scene: T.Scene, geo: Island['geo'], material: T.Material, shadows = false) {
    this.geo = geo;
    this.material = material;
    this.shadows = shadows;
    scene.add(this.group);
  }
  begin() {
    for (const mesh of this.meshes.values()) mesh.count = 0;
  }
  put(shape: Shape, pose: T.Matrix4, color: T.Color) {
    let mesh = this.meshes.get(shape);
    if (!mesh || mesh.count === mesh.instanceMatrix.count) {
      const old = mesh;
      mesh = new T.InstancedMesh(this.geo[shape], this.material, old ? old.count * 2 : 32);
      mesh.count = old?.count ?? 0;
      mesh.castShadow = mesh.receiveShadow = this.shadows;
      // カーソルと建設途中の形状も含む島全体を描画判定に使う。
      mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1, 0), 13);
      if (old) {
        mesh.instanceMatrix.array.set(old.instanceMatrix.array);
        mesh.setColorAt(0, color);
        mesh.instanceColor!.array.set(old.instanceColor!.array);
        this.group.remove(old);
        old.dispose();
      }
      this.meshes.set(shape, mesh);
      this.group.add(mesh);
    }
    mesh.setMatrixAt(mesh.count, pose);
    mesh.setColorAt(mesh.count++, color);
  }
  draw(batch: Batch, root: T.Matrix4) {
    for (const [shape, parts] of batch.parts)
      for (const part of parts)
        this.put(shape, matrix.multiplyMatrices(root, part.matrix), part.color);
  }
  end() {
    for (const mesh of this.meshes.values()) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }
  tile(c: Cell, color: number, y: number, width = 0.95) {
    this.put(
      'box',
      box
        .makeScale(CELL * width, 0.018, CELL * width)
        .setPosition((c.x + 0.5) * CELL, y, (c.z + 0.5) * CELL),
      tone.set(color),
    );
  }
}
export type CursorView = { cells: readonly Cell[]; models: readonly Plot[]; valid: boolean };
function pose(p: Plot) {
  const { x, z } = center(p);
  const s = CELL * (facility(p.kind) ? 0.82 : 1);
  return new T.Matrix4()
    .makeRotationY(p.kind === 'road' ? 0 : (-p.rotation * Math.PI) / 2)
    .scale(new T.Vector3(s, s, s))
    .setPosition(x, 1.035, z);
}
const cache = new Map<string, ReturnType<typeof model>>();
function design(p: Plot, mask = 0) {
  const id = p.kind + p.level + ':' + mask;
  let template = cache.get(id);
  if (!template) {
    template = model(p.kind, p.level, mask);
    for (const batch of [template.body, template.mechanism])
      for (const parts of batch.parts.values())
        for (const { color } of parts) if (color.getHex() === 0xffb32a) color.r = 1.01;
    cache.set(id, template);
  }
  return template;
}

export function townView(scene: T.Scene, island: Island) {
  const { geo, mat, leaves } = island;
  const buildings = new Instances(scene, geo, mat, true);
  const plants = new Instances(scene, geo, leaves, true);
  const machines = new Instances(scene, geo, mat);
  const walkers = new Instances(scene, geo, mat);
  const highlights = new Instances(
    scene,
    geo,
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const ghost = new Instances(
    scene,
    geo,
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.68,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const grid = new Instances(
    scene,
    geo,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.37, depthWrite: false }),
  );
  const smoke = new Instances(
    scene,
    geo,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.32, depthWrite: false }),
  );
  const coins = new Instances(scene, geo, new T.MeshBasicMaterial());
  const signs = new Instances(scene, geo, new T.MeshBasicMaterial());
  const groupOrder = [grid, highlights, ghost];
  groupOrder.forEach((pool, i) => (pool.group.renderOrder = 30 + i));
  const motors: Array<{ fresh: boolean; plot: Plot; root: T.Matrix4; batch: Batch }> = [];
  const shops: Cell[] = [];
  const chimneys: T.Vector3[] = [];
  const people: Array<{ from: Plot; to: Plot; progress: number }> = [];

  const routes = new Map<Plot, Plot[]>();
  let lastBonus = -10;
  const newParts: Array<{ shape: Shape; index: number; final: T.Matrix4 }> = [];
  let started = -10;
  // Worker への転送ごとにオブジェクトの参照が変わるため、配置の内容で比較する。
  const signature = (p: Plot) => [p.kind, p.x, p.z, p.rotation, p.level].join(':');
  let previous = new Map<string, Plot>();
  let initial = true;
  function sync(town: Town, net: Network, time: number, animate: boolean) {
    const current = new Map(town.plots.map((p) => [signature(p), p]));
    const changed: Cell[] = [];
    for (const [id, p] of previous) if (!current.has(id)) changed.push(center(p));
    buildings.begin();
    plants.begin();
    signs.begin();
    grid.begin();
    newParts.length = motors.length = shops.length = chimneys.length = people.length = 0;
    routes.clear();
    const roadMap = net.roads;
    island.develop(Math.min(25, net.points));
    for (const [index, c] of land.entries()) {
      const unlocked = !terrainIssue(c, town.extent);
      grid.tile(c, unlocked ? 0xfff7bb : 0x263f65, 1.034, 0.91);
      if (net.occupied.has(key(c))) continue;
      const seed = (Math.sin(index * 234.33) + 1) * 0.5;
      const outside = Math.abs(c.x + 0.5) > 4.5 || Math.abs(c.z + 0.5) > 3.5;
      const x = (c.x + 0.5) * CELL,
        z = (c.z + 0.5) * CELL;
      if (outside && seed > 0.79) {
        const s = (0.34 + seed * 0.27) * (z > 0 ? 0.7 : 1);
        plants.draw(tree, translate.makeScale(s, s, s).setPosition(x, 1.02, z));
      } else if (seed < 0.34) {
        plants.draw(grass, translate.makeTranslation(x, 1.03, z));
      }
    }
    for (const p of town.plots) {
      const root = pose(p);
      const template = design(p, net.masks.get(p));
      const fresh = !initial && !previous.has(signature(p));
      if (fresh) changed.push(center(p));
      for (const [shape, parts] of template.body.parts)
        for (const part of parts) {
          matrix.multiplyMatrices(root, part.matrix);
          buildings.put(shape, matrix, part.color);
          if (fresh && animate)
            newParts.push({
              shape,
              index: buildings.meshes.get(shape)!.count - 1,
              final: matrix.clone(),
            });
        }
      if (template.mechanism.parts.size)
        motors.push({
          fresh,
          plot: p,
          root: root
            .clone()
            .multiply(
              translate.makeTranslation(template.pivot.x, template.pivot.y, template.pivot.z),
            ),
          batch: template.mechanism,
        });
      if (p.kind === 'workshop')
        chimneys.push(new T.Vector3(0.52, 1.86 + p.level * 0.19, -0.23).applyMatrix4(root));
      if (shop(p.kind) && net.active.has(p)) shops.push(center(p));
      if ((shop(p.kind) || p.kind === 'house') && !net.active.has(p)) {
        const { x, z } = center(p);
        signs.put(
          'rock',
          box.makeScale(0.145, 0.17, 0.145).setPosition(x, 1.84, z),
          tone.set(0xde3b1c),
        );
        signs.put(
          'box',
          box.makeScale(0.105, 0.032, 0.16).setPosition(x, 1.845, z),
          tone.set(0xfffbdf),
        );
      }
    }
    for (const p of net.liveRoads) {
      const options = [];
      for (const n of neighbors(p)) {
        const q = roadMap.get(key(n));
        if (q) options.push(q);
      }
      routes.set(p, options);
      if (options.length && people.length < Math.min(40, net.residents))
        people.push({ from: p, to: options[0]!, progress: (people.length * 0.37) % 1 });
    }
    buildings.end();
    plants.end();
    signs.end();
    grid.end();
    previous = current;
    initial = false;
    started = time;
    lastBonus = -10;
    return changed;
  }
  function cursor(view: CursorView | null) {
    highlights.begin();
    ghost.begin();
    if (view) {
      for (const c of view.cells) highlights.tile(c, view.valid ? 0x14f5b5 : 0xff4124, 1.07);
      for (const p of view.models) {
        const { body, mechanism, pivot } = design(p);
        const base = pose(p);
        ghost.draw(body, base);
        ghost.draw(mechanism, base.multiply(translate.makeTranslation(pivot.x, pivot.y, pivot.z)));
      }
    }
    highlights.end();
    ghost.end();
  }
  const tree = model('tree', 1).body;
  const grass = new Batch();
  for (const j of [-1, 0, 1])
    grass.add('cone', j ? 0x539e2c : 0xd9e755, j * 0.043, 0.06, 0, 0.061, 0.17, 0.061, -j * 0.35);
  const motion = new T.Matrix4(),
    spin = new T.Matrix4(),
    scale = new T.Vector3();
  function animate(t: number, dt: number, still: boolean) {
    const age = still ? 2 : t - started;
    if (newParts.length) {
      for (const part of newParts) {
        const mesh = buildings.meshes.get(part.shape)!;
        const progress = T.MathUtils.smoothstep(
          age - (part.final.elements[13] - 1) * 0.23,
          0,
          0.45,
        );
        motion.copy(part.final).scale(scale.setScalar(progress));
        motion.elements[13] += (1 - progress) * 0.68;
        mesh.setMatrixAt(part.index, motion);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (age >= 1) newParts.length = 0;
    }
    machines.begin();
    for (const motor of motors) {
      if (motor.fresh && age < 0.48 && !still && newParts.length) continue;
      const kind = motor.plot.kind;
      const angle = still
        ? 0
        : kind === 'quarry'
          ? Math.sin(t * 0.6) * 0.55
          : t * (kind === 'workshop' ? -0.85 : 0.6);
      spin.makeRotationAxis(kind === 'quarry' ? up : front, angle);
      machines.draw(motor.batch, motion.multiplyMatrices(motor.root, spin));
    }
    machines.end();
    smoke.begin();
    if (!still)
      for (const pos of chimneys)
        for (let j = 0; j < 5; j++) {
          const a = (t * 0.47 + j * 0.2) % 1,
            s = Math.sin(a * Math.PI) * 0.15;
          smoke.put(
            'round',
            box.makeScale(s, s, s).setPosition(pos.x + a * 0.26, pos.y + a * 0.72, pos.z),
            tone.set(0xfff5dd),
          );
        }
    smoke.end();
    walkers.begin();
    for (let i = 0; i < people.length; i++) {
      const person = people[i]!;
      if (!still) person.progress += dt * (1.2 + (i % 3) * 0.24);
      if (person.progress >= 1) {
        person.progress--;
        const options = routes.get(person.to)!;
        const next = options[(i + Math.floor(t)) % options.length]!;
        person.from = person.to;
        person.to = next;
      }
      const x = (person.from.x + 0.5 + (person.to.x - person.from.x) * person.progress) * CELL;
      const z = (person.from.z + 0.5 + (person.to.z - person.from.z) * person.progress) * CELL;
      const y = 1.15 + Math.sin(person.progress * Math.PI * 4) * 0.015;
      walkers.put(
        'taper',
        box.makeScale(0.115, 0.145, 0.115).setPosition(x, y, z),
        tone.set(i % 2 ? 0x274daf : 0xf24c18),
      );
      walkers.put(
        'rock',
        box.makeScale(0.122, 0.128, 0.122).setPosition(x, y + 0.125, z),
        tone.set(0xffd48a),
      );
    }
    walkers.end();
    coins.begin();
    const elapsed = t - lastBonus;
    if (!still && elapsed < 1)
      for (const point of shops) {
        const s = Math.sin(elapsed * Math.PI) * 0.24;
        coins.put(
          'round',
          box.makeScale(s, s, s * 0.36).setPosition(point.x, 1.63 + elapsed * 0.89, point.z),
          tone.set(0xffce19),
        );
      }
    coins.end();
    return newParts.length > 0;
  }
  return {
    sync,
    cursor,
    animate,
    prepareBonus() {
      coins.begin();
      coins.put('round', box.makeScale(0, 0, 0), tone.set(0xffce19));
      coins.end();
    },
    bonus(t: number) {
      lastBonus = t;
    },
    mode(enabled: boolean) {
      grid.group.visible = enabled;
      plants.group.visible = !enabled;
      if (!enabled) cursor(null);
    },
    buildings,
  };
}
