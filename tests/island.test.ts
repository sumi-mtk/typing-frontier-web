import { expect, it } from 'vitest';
import { Matrix4, Scene, Sphere } from 'three/webgpu';
import { BUILDING_IDS } from '../src/domain/types';
import { analyze, plot } from '../src/domain/city';
import { makeIsland } from '../src/world/island';
import { townView } from '../src/world/town';
import { atmosphere } from '../src/world/weather';

it('建設途中と完成時の部品が描画判定の球に収まり、撤去後も同じバッファを使う', () => {
  const scene = new Scene(),
    island = makeIsland(scene, atmosphere(scene));
  const view = townView(scene, island);
  view.sync({ plots: [], extent: 4 }, analyze([]), 0, true);
  const part = new Sphere(),
    matrix = new Matrix4();
  for (const kind of BUILDING_IDS)
    for (let i = 1; i <= 5; i++) {
      const plots = [plot(kind, { x: 0, z: 0 }, 0, i)];
      view.sync({ plots, extent: 4 }, analyze(plots), 0, true);
      for (const t of [0, 0.2, 0.5, 1]) {
        view.animate(t, 0.016, false);
        for (const mesh of view.buildings.meshes.values()) {
          mesh.geometry.computeBoundingSphere();
          for (let j = 0; j < mesh.count; j++) {
            mesh.getMatrixAt(j, matrix);
            part.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix);
            const bounds = mesh.boundingSphere!;
            expect(bounds.center.distanceTo(part.center) + part.radius).toBeLessThanOrEqual(
              bounds.radius + 0.0001,
            );
          }
        }
      }
    }
  const before = [...view.buildings.meshes.values()];
  for (let i = 0; i < 40; i++) {
    const plots = i % 2 ? [plot('camp', { x: 0, z: 0 })] : [];
    view.sync({ plots, extent: 4 }, analyze(plots), 0, false);
  }
  expect(before.length).toBeGreaterThan(0);
  expect([...view.buildings.meshes.values()].every((m, i) => m === before[i])).toBe(true);
});
