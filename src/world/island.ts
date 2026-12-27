import * as T from 'three/webgpu';
import { instanceColor, positionLocal, positionGeometry, sin, vec3 } from 'three/tsl';
import type { Weather } from './weather';
import { type BuildingId } from '../domain/types';

import { coast } from '../domain/city';
const tau = Math.PI * 2;
const bark = 0x784333,
  oak = 0xb96a39,
  cream = 0xffe4ab,
  red = 0xe44922,
  slate = 0x254861,
  white = 0xfff6dc;
export function shapes() {
  return {
    ring: new T.TorusGeometry(0.44, 0.065, 6, 16),
    box: new T.BoxGeometry(),
    rock: new T.DodecahedronGeometry(0.5),
    round: new T.IcosahedronGeometry(0.5, 1),
    pin: new T.CylinderGeometry(0.5, 0.5, 1, 10),
    taper: new T.CylinderGeometry(0.35, 0.5, 1, 10),
    cone: new T.ConeGeometry(0.5, 1, 8),
    roof: new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4),
  };
}
export type Shape = keyof ReturnType<typeof shapes>;
type Part = { matrix: T.Matrix4; color: T.Color };
export class Batch {
  parts = new Map<Shape, Part[]>();
  add(
    shape: Shape,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h = w,
    d = w,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    const matrix = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z);
    let list = this.parts.get(shape);
    if (!list) this.parts.set(shape, (list = []));
    list.push({ matrix, color: new T.Color(c) });
  }
  bake(geo: ReturnType<typeof shapes>, material: T.Material) {
    const group = new T.Group();

    for (const [shape, parts] of this.parts) {
      const mesh = new T.InstancedMesh(geo[shape], material, parts.length);
      mesh.castShadow = mesh.receiveShadow = true;
      parts.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix);
        if (color.getHex() === 0xffb32a || color.getHex() === 0xffce47) color.r = 1.01;
        mesh.setColorAt(i, color);
      });
      group.add(mesh);
    }
    return group;
  }
}
function terrain() {
  const points: number[] = [],
    colors: number[] = [];
  const rings = [
    [0, 1.02, 0x9ccf46],
    [0.44, 1.02, 0xa5d44b],
    [0.81, 1.01, 0x8ec349],
    [0.86, 0.86, 0x70b341],
    [0.87, 0.53, 0xca904e],
    [0.94, 0.45, 0xffda82],
    [1, 0.04, 0xffe4a0],
    [1.06, -0.4, 0xe8b973],
  ] as const;
  const point = (r: number, a: number, h: number) => {
    const rad = coast(a) * r;
    return [rad * Math.cos(a), h, rad * 0.79 * Math.sin(a)];
  };
  const shade = new T.Color();
  for (let i = 1; i < rings.length; i++) {
    const [r, h, c] = rings[i]!,
      [r0, h0] = rings[i - 1]!;
    for (let j = 0; j < 80; j++) {
      const a = (j * tau) / 80,
        b = ((j + 1) * tau) / 80;
      const p = point(r0, a, h0),
        q = point(r, a, h),
        s = point(r, b, h),
        t = point(r0, b, h0);
      points.push(...p, ...s, ...q, ...p, ...t, ...s);
      shade.set(c).multiplyScalar(0.95 + 0.05 * Math.sin(j * 31));
      for (let k = 0; k < 6; k++) colors.push(shade.r, shade.g, shade.b);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true }),
  );
  mesh.receiveShadow = true;
  return mesh;
}

export function makeIsland(scene: T.Scene, weather: Weather) {
  const geo = shapes();
  const mat = new T.MeshStandardNodeMaterial({ flatShading: true, roughness: 0.94 });
  mat.emissiveNode = vec3(2.2, 1.02, 0.19).mul(
    instanceColor.r.greaterThan(1).select(weather.day.oneMinus(), 0),
  );
  const foliage = new Batch();
  const leaves = new T.MeshStandardNodeMaterial({ flatShading: true, roughness: 1 });
  const gust = sin(positionLocal.x.add(positionLocal.z.mul(1.45)).add(weather.clock.mul(2.6)));
  leaves.positionNode = positionLocal.add(
    vec3(gust.mul(0.098).mul(positionGeometry.y.add(0.5)), 0, 0),
  );
  const land = new Batch();
  const add = land.add.bind(land);
  let seed = 83;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tree = (x: number, y: number, z: number, s: number) => {
    if (y === 1) add('pin', 0x689e39, x, 1.025, z, 0.69 * s, 0.024);
    add('pin', bark, x, y + s * 0.25, z, s * 0.14, s * 0.55);
    const hue = rand() > 0.5 ? 0x127957 : 0x288c54;
    for (let k = 0; k < 3; k++)
      foliage.add(
        'cone',
        [hue, 0x38a656, 0x79bd42][k]!,
        x,
        y + (0.48 + k * 0.23) * s,
        z,
        s * (0.73 - k * 0.13),
        0.69 * s,
      );
  };
  for (let i = 0; i < 74; i++) {
    const angle = rand() * tau,
      r = coast(angle) * (0.89 + rand() * 0.24),
      s = rand() ** 3 * 1.08 + 0.13;
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r * 0.79;
    if (Math.abs(x) > 1.1)
      add(
        'rock',
        i % 3 ? 0x829294 : 0x626f7c,
        x,
        r < coast(angle) * 0.96 ? 0.38 : 0.03,
        z,
        s * 1.4,
        s,
        s,
        rand(),
        angle,
      );
  }
  for (let i = 0; i < 14; i++)
    add(
      'box',
      i % 2 ? oak : 0xcf8647,
      0.2,
      0.63,
      4.28 + i * 0.26,
      1.42,
      0.14,
      0.245,
      0,
      rand() * 0.045,
    );
  for (let i = 0; i < 8; i++) {
    const x = i % 2 ? 0.87 : -0.47,
      z = 4.5 + Math.floor(i / 2) * 1.02;
    add('pin', bark, x, 0.38, z, 0.18, 1.2);
    add('pin', cream, x, 0.91, z, 0.2, 0.09);
  }
  // 灯台は建設の進捗にかかわらず、島の奥行きを示す目印にする。
  const lx = 2.05,
    lz = -3.05;
  const tower = new Batch();
  tower.add('rock', 0x83928d, lx, 1.12, lz, 3, 1.6, 2.55);
  for (let i = 0; i < 4; i++)
    tower.add('pin', i % 2 ? red : white, lx, 1.97 + i * 0.64, lz, 1.38 - i * 0.116, 0.65);
  tower.add('pin', slate, lx, 4.3, lz, 1.52, 0.2);
  tower.add('pin', 0xffce47, lx, 4.76, lz, 0.8, 0.78);
  for (let i = 0; i < 8; i++)
    tower.add(
      'pin',
      slate,
      lx + 0.5 * Math.cos((i * tau) / 8),
      4.76,
      lz + 0.5 * Math.sin((i * tau) / 8),
      0.06,
      0.78,
    );
  tower.add('cone', red, lx, 5.48, lz, 1.56, 0.84);
  tower.add('pin', slate, lx, 5.98, lz, 0.07, 0.44);
  for (let k = 0; k < 3; k++)
    tower.add('box', slate, lx, 2.1 + k * 0.68, lz + 0.67 - k * 0.052, 0.19, 0.31, 0.07);
  const lightHouse = tower.bake(geo, mat);
  lightHouse.scale.y = 0.76;
  lightHouse.position.y = 0.24;
  scene.add(lightHouse);
  for (const [x, z, s] of [
    [-12, -8, 1.25],
    [13, -8, 1.3],
  ] as const) {
    add('rock', 0x608a91, x, -0.3, z, 3.2 * s, 1.8 * s, 2.75 * s);
    add('rock', 0x78b857, x, s * 0.32, z, 3 * s, 1.2 * s, 2.5 * s);
    for (let i = -1; i < 2; i++) tree(x + i * s * 0.55, s * 0.68, z, s * (i === 0 ? 1.45 : 1));
  }
  const boat = new Batch();
  boat.add('taper', bark, 0, 0.27, 0, 1.12, 0.49, 2.48, Math.PI);
  boat.add('box', cream, 0, 0.5, 0, 1.08, 0.1, 2.1);
  boat.add('pin', oak, 0, 1.66, 0, 0.07, 2.52);
  boat.add('cone', white, 0, 1.83, 0.38, 0.12, 1.98, 1.12, 0, 0, -0.29);
  boat.add('cone', red, 0, 1.59, -0.43, 0.12, 1.38, 0.9, 0, 0, 0.37);
  boat.add('box', red, 0, 2.89, 0.26, 0.05, 0.23, 0.52);
  const vessel = boat.bake(geo, mat);
  vessel.position.set(2.07, 0, 6.24);
  vessel.rotation.y = 0.84;
  const flock = new Batch();
  for (let i = 0; i < 5; i++) {
    for (const side of [-1, 1])
      flock.add(
        'rock',
        white,
        side * 0.21 + i * 0.76,
        Math.cos(i) * 0.3,
        Math.abs(2 - i) * 1.23,
        0.55,
        0.12,
        0.19,
        side * 0.44,
      );
  }
  const birds = flock.bake(geo, mat);
  birds.position.set(-10, 3, 2);
  scene.add(birds);
  scene.add(terrain(), land.bake(geo, mat), foliage.bake(geo, leaves), vessel);
  const fleet = [vessel];
  for (let i = 0; i < 2; i++) {
    const ship = boat.bake(geo, mat);
    ship.scale.setScalar(0.76 + i * 0.1);
    ship.rotation.y = i ? 1.8 : -0.92;
    ship.position.set(i ? 8.2 : -8.4, 0, i ? -0.4 : 2.4);
    fleet.push(ship);
    scene.add(ship);
  }
  const lamps = new Batch();
  for (const x of [-0.77, 1.13])
    for (const z of [3.76, 5.56, 7.2]) {
      const h = z < 4 ? 1 : 0.58;
      lamps.add('pin', slate, x, h + 0.49, z, 0.086, 1);
      lamps.add('box', 0xffb32a, x, h + 1, z, 0.22, 0.34);
      lamps.add('cone', slate, x, h + 1.25, z, 0.4, 0.22);
    }
  const street = lamps.bake(geo, mat);
  const balloon = new Batch();
  balloon.add('round', red, 0, 0, 0, 1.88, 2.18);
  balloon.add('pin', cream, 0, 0, 0, 1.9, 0.39);
  balloon.add('box', bark, 0, -1.68, 0, 0.63, 0.44);
  for (const x of [-0.27, 0.27]) balloon.add('pin', oak, x, -1.2, 0, 0.044, 0.8);
  const air = balloon.bake(geo, mat);
  const pier = new Batch();
  for (let i = 0; i < 11; i++)
    pier.add('box', i % 2 ? oak : bark, -0.55 - i * 0.26, 0.63, 6.82, 0.24, 0.15, 1.12);
  for (const z of [6.36, 7.28]) pier.add('pin', bark, -3, 0.4, z, 0.19, 1.22);
  const extension = pier.bake(geo, mat);
  scene.add(street, air, extension);
  for (const dynamic of [birds, air, ...fleet])
    dynamic.traverse((obj) => {
      obj.castShadow = false;
    });
  function develop(points: number) {
    street.visible = points >= 5;
    fleet[1]!.visible = points >= 10;
    extension.visible = points >= 15;
    fleet[2]!.visible = points >= 20;
    air.visible = points >= 25;
  }
  function animate(t: number, still: boolean) {
    if (still) t = 0;
    air.position.set(-7.4 + Math.sin(t * 0.24), 3.95 + 0.44 * Math.sin(t * 0.71), -2);
    for (let i = 0; i < fleet.length; i++) {
      const ship = fleet[i]!;
      if (!ship.visible) continue;
      ship.position.y = Math.sin(t * 1.92 + i) * 0.094;
      ship.rotation.z = 0.047 * Math.sin(t * 1.7 + i);
    }
  }
  return { develop, animate, birds, geo, mat, leaves };
}
export function house(id: BuildingId, level: number) {
  const body = new Batch(),
    mechanism = new Batch(),
    pivot = new T.Vector3();
  const a = body.add.bind(body),
    m = mechanism.add.bind(mechanism);
  const brass = 0xf9a329,
    glass = 0xffb32a,
    teal = 0x12605c,
    blue = 0x1556ad;
  const h = 0.68 + level * 0.14;
  a('box', bark, 0, 0.08, 0, 1.94, 0.16, 1.52);
  function windows(width: number, z: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const x = width * ((i + 0.5) / count - 0.5);
      a('box', slate, x, y, z, 0.25, 0.39, 0.09);
      a('box', glass, x, y, z + 0.05, 0.17, 0.29, 0.07);
    }
  }
  if (id === 'camp') {
    if (level < 3) {
      a('roof', red, 0, 0.99, 0, 2.27, 1.88, 1.85);
      a('roof', cream, 0, 0.74, 0.23, 1.2, 1.37, 1.88);
      a('roof', bark, 0, 0.55, 0.52, 0.85, 1, 1.57);
      if (level === 2)
        for (const side of [-1, 1]) a('roof', red, side * 0.94, 0.51, 0, 1.03, 0.98, 1.3);
    } else {
      a('box', cream, 0, h / 2, 0, 2, h, 1.48);
      a('roof', red, 0, h + 0.52, 0, 2.42, 1.18, 1.93);
      a('box', bark, 0, 0.51, 0.79, 0.54, 1, 0.14);
      windows(1.98, 0.76, h - 0.3, 4);
      if (level >= 4)
        for (const x of [-0.94, 0.94]) {
          a('pin', white, x, 0.86, -0.27, 0.78, 1.72);
          a('cone', red, x, 2.08, -0.27, 1.05, 0.92);
        }
      if (level === 5) {
        a('box', cream, 0, 2.23, 0, 0.91, 0.94, 0.84);
        a('roof', red, 0, 3, 0, 1.25, 0.88, 1.08);
        a('pin', slate, 0, 2.39, 0.43, 0.48, 0.1, 0.48, 0, 0, Math.PI / 2);
        a('pin', glass, 0, 2.39, 0.5, 0.37, 0.09, 0.37, 0, 0, Math.PI / 2);
      }
    }
    const top = level === 5 ? 3.37 : level < 3 ? 1.82 : h + 1.03;
    a('pin', bark, 0, top + 0.42, 0, 0.062, 1.22);
    a('box', brass, 0.37, top + 0.84, 0, 0.75, 0.4, 0.076, 0.08);
  } else if (id === 'quarry') {
    for (let i = 0; i < level + 3; i++) {
      const x = ((i % 3) - 1) * 0.64,
        y = 0.24 + Math.floor(i / 3) * 0.43;
      a('box', i % 2 ? 0x8da1ad : 0x57768b, x, y, -0.32, 0.6, 0.45, 0.72);
    }
    for (let i = 0; i < 5; i++)
      a('rock', i % 2 ? 0x9daebe : slate, 0.66 - i * 0.36, 0.31, 0.46, 0.56, 0.59, 0.6, 0, i);
    const tip = 1.25 + level * 0.27;
    pivot.set(0, tip, 0);
    for (const x of [-0.17, 0.17]) a('box', brass, x, tip * 0.5, 0, 0.13, tip, 0.21);
    for (let i = 0; i < level + 2; i++)
      a('box', oak, 0, 0.28 + i * 0.32, 0, 0.51, 0.091, 0.15, i % 2 ? 0.64 : -0.64);
    m('box', brass, 0, 0, 0, 1.85 + level * 0.19, 0.19, 0.24);
    m('box', slate, 0.81, -0.14, 0, 0.56, 0.46, 0.48);
    m('pin', bark, -0.84, -0.44, 0, 0.038, 0.87);
    m('box', slate, -0.84, -0.89, 0, 0.43, 0.37, 0.44);
    if (level >= 3) {
      m('box', brass, 0.18, 0.28, 0, 0.12, 0.74, 0.12);
      m('box', bark, -0.54, 0.3, 0, 1.49, 0.052, 0.07, 0.4);
    }
    if (level === 5) m('box', glass, 0.46, 0.35, 0, 0.55, 0.48, 0.54);
  } else if (id === 'library') {
    const radius = 1.47 + level * 0.094;
    a('pin', white, 0, h / 2, 0, radius, h);
    a('pin', brass, 0, h, 0, radius + 0.22, 0.16);
    a('round', blue, 0, h, 0, radius + 0.16, 1.33 + 0.09 * level);
    for (let i = 0; i < level + 5; i++) {
      const angle = (tau * i) / (level + 5),
        x = Math.sin(angle),
        z = Math.cos(angle);
      a('pin', cream, x * radius * 0.52, h * 0.5, z * radius * 0.52, 0.135, h);
      a(
        'box',
        glass,
        Math.sin(angle + 0.27) * radius * 0.5,
        h * 0.57,
        Math.cos(angle + 0.27) * radius * 0.5,
        0.23,
        0.54,
        0.12,
        0,
        angle + 0.27,
      );
    }
    if (level >= 2) a('pin', brass, 0, h + 0.8, 0, 0.28, 0.51);
    if (level >= 3) a('round', glass, 0, h + 1.12, 0, 0.34);
    if (level >= 4) a('ring', brass, 0, h + 1.14, 0, 0.88, 0.88, 0.88, -0.41);
    if (level === 5) a('ring', brass, 0, h + 1.14, 0, 1.03, 1.03, 1.03, 0.27, 0, 1.2);
  } else {
    const mill = id === 'lumberYard';
    a('box', mill ? oak : 0xc8582e, 0, h / 2, 0, 1.81, h, 1.37);
    a('box', mill ? teal : slate, 0, h + 0.09, 0, 2.04, 0.21, 1.58);
    windows(1.58, 0.69, h - 0.28, 3);
    if (mill) {
      a('roof', teal, 0, h + 0.47, 0, 2.03, 0.85, 1.6);
      for (let i = 0; i < level + 1; i++)
        a('pin', bark, 0.8, 0.22 + i * 0.21, 0.83, 0.22, 0.84, 0.22, 0, 0, Math.PI / 2);
      if (level >= 3) a('roof', teal, -0.68, h + 0.91, -0.26, 0.88, 1, 0.97);
      if (level >= 4) a('box', cream, -0.68, h + 0.55, -0.26, 0.72, 0.84, 0.72);
      if (level === 5) a('box', glass, -0.68, h + 0.68, 0.11, 0.32, 0.34, 0.12);
    } else {
      const chimney = 1.85 + level * 0.19;
      a('taper', bark, 0.52, chimney / 2, -0.23, 0.54, chimney);
      for (const y of [chimney - 0.1, chimney - 0.42]) a('pin', cream, 0.52, y, -0.23, 0.46, 0.14);
      if (level >= 2) a('pin', slate, -0.48, h + 0.5, -0.3, 0.42, 1.06);
      if (level >= 3) a('box', brass, 0, h + 0.19, 0, 1.98, 0.17, 1.59);
      if (level >= 4) a('box', slate, -0.52, h + 0.44, 0.13, 0.76, 0.66, 0.81);
      if (level === 5) a('box', glass, -0.52, h + 0.47, 0.54, 0.52, 0.31, 0.075);
    }
    pivot.set(mill ? -0.31 : -0.23, 0.57 + 0.046 * level, 0.9);
    const diameter = (mill ? 1 : 0.76) + level * 0.09;
    m('ring', mill ? bark : brass, 0, 0, 0, diameter, diameter, diameter);
    m('pin', mill ? cream : slate, 0, 0, 0, 0.31, 0.32, 0.31, 0, 0, Math.PI / 2);
    for (let k = 0; k < 10; k++) {
      const angle = (tau * k) / 10;
      m(
        'box',
        mill ? oak : brass,
        Math.cos(angle) * diameter * 0.49,
        Math.sin(angle) * diameter * 0.49,
        0,
        0.19,
        0.16,
        0.27,
        angle,
      );
      if (k % 2 === 0) m('box', mill ? bark : brass, 0, 0, 0, diameter, 0.064, 0.12, angle);
    }
  }
  return { body, mechanism, pivot };
}
