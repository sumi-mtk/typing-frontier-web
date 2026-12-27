import * as T from 'three/webgpu';
import { Batch, house } from './island';
import { facility, shop, step } from '../domain/city';
import type { Kind } from '../domain/types';
const gold = 0xffb32a,
  bark = 0x794129,
  oak = 0xb46a39,
  cream = 0xffefc4,
  navy = 0x254865;
export function model(kind: Kind, level: number, mask = 0) {
  if (facility(kind)) return house(kind, level);
  const body = new Batch(),
    mechanism = new Batch(),
    pivot = new T.Vector3();
  const a = body.add.bind(body);
  if (kind === 'road') {
    a('box', 0xe8ba73, 0, 0.04, 0, 0.74, 0.08, 0.74);
    step.forEach(({ x, z }, i) => {
      if (mask & (1 << i))
        a('box', 0xe8ba73, x * 0.43, 0.04, z * 0.43, x ? 0.16 : 0.74, 0.079, z ? 0.16 : 0.74);
      else a('box', 0xffdf97, x * 0.36, 0.09, z * 0.36, x ? 0.059 : 0.76, 0.038, z ? 0.059 : 0.76);
    });
    a('box', 0xf9d789, 0, 0.085, 0, 0.18, 0.012, 0.12);
  } else if (kind === 'plaza') {
    for (const x of [-0.25, 0.25])
      for (const z of [-0.25, 0.25])
        a('box', x === z ? 0xe1b496 : 0xf4d1ac, x, 0.045, z, 0.48, 0.09);
  } else if (kind === 'house' || shop(kind)) {
    const h = 0.52 + level * 0.23,
      w = kind === 'house' ? 0.87 : 1.8;
    const roof =
      kind === 'bakery'
        ? 0xdd7720
        : kind === 'fish'
          ? 0x1278a5
          : kind === 'florist'
            ? 0xed5269
            : kind === 'cafe'
              ? 0x30735a
              : 0xb64320;
    a('box', cream, 0, h * 0.5, 0, w, h, 0.8);
    a('box', bark, 0, 0.3, 0.42, 0.27, 0.59, 0.05);
    a('roof', roof, 0, h + 0.23, 0, w + 0.14, 0.51, 0.98);
    for (const x of [-1, 1]) {
      a('box', gold, x * w * 0.33, h - 0.23, 0.41, w * 0.21, 0.24, 0.06);
      if (level > 1) a('box', bark, x * w * 0.46, h / 2, 0.4, 0.06, h, 0.1);
    }
    if (level === 3) a('box', navy, -w * 0.28, h + 0.37, -0.19, 0.18, 0.52);
    if (shop(kind)) {
      for (let i = 0; i < 9; i++)
        a('box', i % 2 ? cream : roof, (i - 4) * 0.202, h, 0.46, 0.205, 0.13, 0.34, 0, 0, 0.4);
      if (kind === 'bakery')
        for (let i = -1; i < 2; i++)
          a('round', 0xffb93a, 0.42 * i, h + 0.49, 0, 0.51, 0.32, 0.28, 0.6);
      if (kind === 'fish') {
        a('rock', 0x78dff9, 0, h + 0.58, 0, 0.88, 0.38, 0.26);
        a('cone', 0x49b1cf, -0.47, h + 0.58, 0, 0.41, 0.36, 0.2, -Math.PI / 2);
      }
      if (kind === 'florist')
        for (let i = -3; i <= 3; i++)
          a('rock', i % 2 ? 0xffca17 : 0xfa3d83, i * 0.235, 0.35, 0.51, 0.27);
      if (kind === 'cafe') {
        a('taper', cream, 0, h + 0.62, 0, 0.55, 0.41, 0.55, Math.PI);
        a('ring', cream, 0.27, h + 0.64, 0, 0.27);
        a('pin', bark, 0, h + 0.83, 0, 0.46, 0.035);
      }
    }
  } else if (kind === 'tree') {
    a('pin', bark, 0, 0.48, 0, 0.21, 0.92);
    for (let i = 0; i < 3; i++)
      a('cone', [0x136c52, 0x2a9953, 0x80bf40][i]!, 0, 0.75 + 0.34 * i, 0, 1.06 - i * 0.19, 0.93);
  } else if (kind === 'lamp') {
    a('pin', navy, 0, 0.61, 0, 0.13, 1.21);
    a('box', gold, 0, 1.24, 0, 0.32, 0.42);
    a('cone', navy, 0, 1.58, 0, 0.56, 0.31);
  } else if (kind === 'bench') {
    for (const x of [-0.31, 0.31]) a('box', bark, x, 0.16, 0, 0.1, 0.32, 0.4);
    a('box', oak, 0, 0.36, 0, 0.89, 0.12, 0.44);
    a('box', oak, 0, 0.58, -0.2, 0.89, 0.35, 0.09);
  } else if (kind === 'flowers') {
    a('box', 0x479943, 0, 0.1, 0, 0.91, 0.2);
    for (let i = 0; i < 9; i++)
      a(
        'rock',
        [0xf75256, 0xffda40, 0xfff2df][i % 3]!,
        Math.floor(i / 3) * 0.28 - 0.28,
        0.27,
        (i % 3) * 0.28 - 0.28,
        0.24,
      );
  } else if (kind === 'fountain') {
    a('pin', cream, 0, 0.2, 0, 1.92, 0.4);
    a('pin', 0x35bfea, 0, 0.41, 0, 1.68, 0.08);
    a('taper', cream, 0, 0.7, 0, 0.46, 0.56);
    a('pin', cream, 0, 0.96, 0, 0.96, 0.18);
    a('round', 0x8af0ff, 0, 1.22, 0, 0.5, 0.7);
  }
  return { body, mechanism, pivot };
}
