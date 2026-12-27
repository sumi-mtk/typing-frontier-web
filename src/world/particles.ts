import * as T from 'three/webgpu';
import {
  Fn,
  cos,
  float,
  instanceIndex,
  instancedArray,
  mix,
  positionLocal,
  rand,
  sin,
  uint,
  uniform,
  uniformArray,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';

import type { Cell } from '../domain/types';
import type { Weather } from './weather';

function pool(
  scene: T.Scene,
  { clock }: Weather,
  kind: 'key' | 'firework' | 'dust',
  slots: number,
  density: number,
) {
  const count = slots * density;
  const records = Array.from({ length: slots }, () => new T.Vector4());
  const events = uniformArray(records, 'vec4' as const);
  const coords = instancedArray(count, 'vec4');
  const stride = uniform(density);
  const lifetime = kind === 'key' ? 1 : 1.5;
  const kernel = Fn(() => {
    const i = float(instanceIndex);
    const id = i.div(stride).floor();
    const event = events.element(uint(id));
    const t = clock.sub(event.w);
    const seed = rand(vec2(i, 1.6));
    const angle = seed.mul(6.283185);
    const power = rand(vec2(i, 13.1));
    const height = rand(vec2(i, 0.17));
    const ray = vec3(cos(angle), height.sub(0.5).mul(2.2), sin(angle));
    const point = coords.element(instanceIndex);
    if (kind === 'key') {
      const tail = power.pow(2);
      const progress = t.mul(1.85).sub(tail.mul(0.39)).clamp();
      const arc = sin(progress.mul(Math.PI));
      const head = mix(vec3(0, 0.78, 7.6), event.xyz, progress);
      const flight = head.add(
        vec3(sin(event.w.mul(21)).mul(1.55), 3.85, 0)
          .add(ray.mul(tail.mul(0.19)))
          .mul(arc),
      );
      const burst = t.sub(0.55).div(0.45).clamp();
      const splash = ray.mul(burst.mul(power).mul(1.2));
      const size = arc
        .mul(tail.oneMinus())
        .mul(0.078)
        .add(sin(burst.mul(Math.PI)).mul(0.034));
      point.assign(vec4(flight.add(splash), size));
    } else if (kind === 'firework') {
      const n = i.mod(3);
      const origin = vec3(n.sub(1).mul(5), float(5).sub(n.sub(1).abs().mul(1.5)), -1);
      const age = t.sub(n.mul(0.13)).mul(0.84).clamp();
      const radius = age.mul(2).sub(age.pow(2)).mul(2.35).mul(power.mul(0.6).add(0.4));
      const spray = ray.mul(radius).add(vec3(0, age.mul(1.7).sub(age.pow(2).mul(3.5)), 0));
      point.assign(
        vec4(origin.add(spray), sin(age.mul(Math.PI)).mul(height.mul(0.036).add(0.012))),
      );
    } else {
      const age = t.sub(seed.mul(0.42)).clamp();
      const plume = vec3(cos(angle), 0, sin(angle)).mul(power.mul(0.66).add(0.78));
      const lift = height.mul(3.2).mul(sin(age.mul(Math.PI)));
      point.assign(
        vec4(
          event.xyz.add(plume.mul(age.add(0.48))).add(vec3(0, lift, 0)),
          sin(age.mul(Math.PI)).mul(0.037),
        ),
      );
    }
  })().compute(count);
  const material = new T.MeshBasicNodeMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const coord = coords.toAttribute();
  material.positionNode = positionLocal.mul(coord.w).add(coord.xyz);
  material.colorNode =
    kind === 'key'
      ? vec3(2.2, 1.15, 0.24)
      : kind === 'dust'
        ? vec3(1.35, 0.49, 0.095)
        : mix(vec3(0.12, 1, 1.75), vec3(2, 0.36, 0.16), float(instanceIndex).mod(3).mul(0.5));
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(), material, count);
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  let used = 0;
  function emit(x: number, y: number, z: number) {
    if (used === slots) {
      for (let i = 1; i < slots; i++) records[i - 1]!.copy(records[i]!);
      used--;
    }
    records[used++]!.set(x, y, z, clock.value);
  }
  function update(renderer: T.WebGPURenderer, quality: number, reduced: boolean) {
    if (reduced) used = 0;
    let start = 0;
    while (start < used && clock.value - records[start]!.w > lifetime) start++;
    if (start) {
      used -= start;
      for (let i = 0; i < used; i++) records[i]!.copy(records[i + start]!);
    }
    mesh.visible = used > 0;
    if (!used) return;
    stride.value = density >> (2 - quality);
    kernel.count = mesh.count = used * stride.value;
    return renderer.compute(kernel);
  }
  return {
    emit,
    mesh,
    kernel,
    update,
    dispose() {
      kernel.dispose();
    },
  };
}

export function sparks(scene: T.Scene, weather: Weather) {
  const keys = pool(scene, weather, 'key', 24, 384);
  const fireworks = pool(scene, weather, 'firework', 3, 4096);
  const construction = pool(scene, weather, 'dust', 5, 1536);
  const { clock, day, tide, festival } = weather;
  const dust = new T.MeshBasicNodeMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const i = float(instanceIndex);
  const seed = rand(vec2(i, 2));
  const a = seed.mul(6.28).add(clock.mul(0.06));
  const phase = clock.mul(1.45).add(i.mul(17));
  const radius = rand(vec2(i, 8)).mul(8);
  const shore = i.mod(3).equal(0);
  const r = shore.select(sin(phase).mul(0.4).add(7.35), radius);
  const y = shore.select(
    sin(phase).abs().mul(0.41),
    sin(phase).mul(0.48).add(seed.mul(3)).add(1.51),
  );
  const size = sin(phase)
    .mul(0.5)
    .add(0.5)
    .mul(day.oneMinus().mul(0.026).add(0.019).add(festival.mul(0.03)));
  dust.positionNode = positionLocal.mul(size).add(vec3(cos(a).mul(r), y, sin(a).mul(r).mul(0.8)));
  dust.colorNode = mix(vec3(1.3, 0.85, 0.19), vec3(0.25, 1.5, 1.35), tide);
  const drift = new T.InstancedMesh(new T.PlaneGeometry(), dust, 720);
  drift.frustumCulled = false;
  scene.add(drift);
  return {
    async compile(renderer: T.WebGPURenderer) {
      // 非表示のエフェクトはシーンの事前コンパイルから漏れる。初回描画前の update で表示を戻す。
      const pools = [keys, fireworks, construction];
      for (const pool of pools) pool.mesh.visible = true;
      await renderer.compileComputeAsync(pools.map((pool) => pool.kernel));
    },
    hit({ x, z }: Cell) {
      keys.emit(x, 1.48, z);
    },
    celebrate() {
      fireworks.emit(0, 0, 0);
    },
    build({ x, z }: Cell) {
      construction.emit(x, 1.04, z);
    },
    update(
      renderer: T.WebGPURenderer,
      quality: number,
      reduced: boolean,
      fail: (e: unknown) => void,
    ) {
      drift.visible = !reduced;
      drift.count = Math.floor(
        (128 + weather.tide.value * 196 + festival.value * 396) / (3 - quality),
      );
      keys.update(renderer, quality, reduced)?.catch(fail);
      fireworks.update(renderer, quality, reduced)?.catch(fail);
      construction.update(renderer, quality, reduced)?.catch(fail);
    },
    dispose() {
      keys.dispose();
      fireworks.dispose();
      construction.dispose();
    },
  };
}
