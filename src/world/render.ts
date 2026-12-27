import * as T from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import type { Cell, Town } from '../domain/types';
import { makeIsland } from './island';
import { ocean } from './effects';
import { sparks } from './particles';
import { atmosphere } from './weather';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { adjustQuality, initialQuality } from '../domain/quality';
import { areas, CELL, type Network } from '../domain/city';
import { townView } from './town';

import type { Command, FrameMessage } from './engine';
function reply(message: FrameMessage) {
  self.postMessage(message);
}
function render(start: Extract<Command, { type: 'start' }>) {
  let view = start.view;
  const query = new URLSearchParams(start.query);
  const stats = query.has('stats');
  const renderer = new T.WebGPURenderer({
    canvas: start.canvas,
    forceWebGL: query.get('renderer') === 'webgl',
    alpha: false,
    antialias: true,
  });
  const skyMode = query.get('sky');
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, 0.3, 180);

  const sky = new T.Color(),
    noon = new T.Color(0xabe6f5),
    night = new T.Color(0x142848),
    sunset = new T.Color(0xffbc88);

  const fog = new T.Fog(sky, 36, 84);
  scene.fog = fog;
  const light = new T.DirectionalLight(0xffecd0, 2.25);
  light.position.set(-9, 15, 6);
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  light.shadow.mapSize.set(1024, 1024);
  light.shadow.normalBias = 0.035;
  Object.assign(light.shadow.camera, {
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
    near: 0.1,
    far: 40,
  });
  light.shadow.camera.updateProjectionMatrix();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const ambient = new T.HemisphereLight(0xfffaff, 0xb5dcec, 1.54);
  const beacon = new T.PointLight(0xffb124, 5, 8);
  beacon.position.set(2.05, 3.93, -3.05);
  scene.add(light, ambient, beacon);
  const sea = atmosphere(scene);
  ocean(scene, sea);
  const particles = sparks(scene, sea);
  const island = makeIsland(scene, sea);

  const town = townView(scene, island);
  town.mode(false);
  const scenePass = pass(scene, camera);
  const frame = scenePass.getTextureNode();
  const glow = bloom(frame, 0.28, 0.28, 0.91);
  glow.setResolutionScale(0.5);
  // r188 の実装は null で深度から法線を復元するが、型定義は Node のみを受け付ける。
  const contact = ao(scenePass.getTextureNode('depth'), null!, camera);
  contact.resolutionScale = 0.5;
  contact.radius.value = 0.54;
  contact.samples.value = 8;
  contact.thickness.value = 0.8;
  const detailed = frame.mul(contact.getTextureNode().r.mul(0.62).add(0.38)).add(glow);
  const pipeline = new T.RenderPipeline(renderer, detailed);
  let beat = 0,
    pull = 0,
    intro = 1;

  const aim = new T.Vector3(),
    velocity = new T.Vector3(),
    goal = new T.Vector3();
  let built: Town | undefined,
    editing = false,
    combo = 0,
    assembling = false;
  const center = new T.Vector2();
  let zoom = 1,
    rotation = 0,
    yaw = 0,
    tilt = 0.42;
  // 地面 (y=1.04) から画面への射影を逆にし、ポインターの全通過点を同期的に拾えるようにする。
  const clip = new T.Matrix4(),
    inverse = new T.Matrix3(),
    lastInverse = new T.Matrix3();
  function projection() {
    const m = clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements;
    inverse
      .set(
        m[0],
        m[8],
        m[4] * 1.04 + m[12],
        m[1],
        m[9],
        m[5] * 1.04 + m[13],
        m[3],
        m[11],
        m[7] * 1.04 + m[15],
      )
      .invert();
    if (!lastInverse.equals(inverse)) {
      lastInverse.copy(inverse);
      reply({ type: 'projection', matrix: inverse.elements });
    }
  }
  function navigate(dx: number, dy: number, factor = 1, turn = 0) {
    const units = (aim.z * 0.592) / Math.max(1, view.height);
    center.x = T.MathUtils.clamp(
      center.x - units * (dx * Math.cos(yaw) + (dy * Math.sin(yaw)) / Math.sin(tilt)),
      -5,
      5,
    );
    center.y = T.MathUtils.clamp(
      center.y - units * (-dx * Math.sin(yaw) + (dy * Math.cos(yaw)) / Math.sin(tilt)),
      -4,
      4,
    );
    rotation += turn;
    zoom = T.MathUtils.clamp(zoom * factor, 0.45, 3.4);
  }
  function follow(c: Cell) {
    center.set(
      T.MathUtils.clamp((c.x + 0.5) * CELL, -5, 5),
      T.MathUtils.clamp((c.z + 0.5) * CELL, -4, 4),
    );
  }
  function sync(layout: { town: Town; net: Network } | null, streak: number, enabled: boolean) {
    if (stopped) return;
    if (editing !== enabled) {
      editing = enabled;
      town.mode(enabled);
      light.shadow.needsUpdate = true;
      center.set(0, 0);
      zoom = 1;
      rotation = 0;
      if (ready) frameCamera();
    }
    combo = streak;
    if (!layout) return;
    const changed = town.sync(layout.town, layout.net, sea.clock.value, !view.reduced);
    assembling = changed.length > 0;
    if (!view.reduced) for (const c of changed.slice(-5)) particles.build(c);
    light.shadow.needsUpdate = true;
    const changedArea = built?.extent !== layout.town.extent;
    built = layout.town;
    if (changedArea && ready) frameCamera();
  }
  let stopped = false,
    ready = false,
    compiled = false,
    visible = false,
    request = 0,
    last = 0,
    elapsed = 0,
    samples = 0,
    quality = initialQuality,
    min = Infinity,
    max = 0;
  let distance = 30;

  function resize() {
    if (!ready || stopped) return;
    const w = view.width,
      h = view.height;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(view.dpr, 2) * [0.55, 0.75, 1][quality.level]!);
    renderer.setSize(w, h, false);
    frameCamera();
  }
  function frameCamera() {
    const w = view.width,
      h = view.height;
    if (!w || !h) return;
    const mobile = w < 660;
    sea.horizon.value = editing ? 0.002 : mobile ? 0.35 : 0.207;
    sea.sunX.value = mobile ? 0.79 : 0.732;
    const top = editing ? (mobile ? 159 : 104) : mobile ? 180 : 84;
    const bottom = editing ? (mobile ? 218 : 164) : Math.min(h * 0.38, mobile ? 240 : 250);
    const space = Math.max(h * 0.35, h - top - bottom);
    const growth = (areas[built?.extent ?? 0]! - areas[0]!) / (areas.at(-1)! - areas[0]!);
    const near = Math.max((5.45 * h) / space, (4.85 * h) / w);
    if (!editing) center.x = -0.48 * (1 - growth);
    const far = Math.max((16.95 * h) / space, (25.9 * h) / w);
    distance = editing
      ? Math.max((8.8 * h) / space, (8.2 * h) / w)
      : T.MathUtils.lerp(near, far, growth);
    camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h);
    if (!last) aim.z = distance;
  }
  const backend = () => ('isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL2');
  function tick(now: number) {
    if (stopped || view.hidden) return;
    try {
      const ms = last ? now - last : 16.67;
      last = now;
      const dt = Math.min(0.05, ms * 0.001);
      min = Math.min(min, ms);
      max = Math.max(max, ms);
      elapsed += ms;
      samples++;
      if (elapsed >= 1500 && samples >= 5) {
        const mean = elapsed / samples;
        const next = adjustQuality(quality, mean, min, max);
        if (stats)
          reply({
            type: 'stats',
            text: backend() + ' ' + ['低', '中', '高'][next.level] + ' ' + mean.toFixed(1) + ' ms',
          });
        const changed = next.level !== quality.level;
        quality = next;
        if (changed) {
          pipeline.outputNode = quality.level === 2 ? detailed : frame.add(glow);
          pipeline.needsUpdate = true;
          resize();
        }
        elapsed = samples = max = 0;
        min = Infinity;
      }
      const still = view.reduced;
      const t = (sea.clock.value += dt * (still ? 0.12 : 1));
      const phase =
        skyMode === 'day'
          ? 1
          : skyMode === 'night'
            ? -1
            : skyMode === 'dusk'
              ? 0
              : Math.cos((t * Math.PI) / 38);
      const daylight = T.MathUtils.smoothstep(phase, -0.58, 0.58);
      const dusk = 1 - Math.abs(2 * daylight - 1);
      sea.day.value = daylight;
      sea.dusk.value = dusk;
      const speed = still ? 1 : 1 - Math.exp(-dt * 2.9);
      sea.tide.value += ((combo >= 5 ? 1 : 0) - sea.tide.value) * speed;
      sea.aurora.value += ((combo >= 10 ? 1 : 0) - sea.aurora.value) * speed;
      sea.festival.value += ((combo >= 20 ? 1 : 0) - sea.festival.value) * speed;
      sky
        .copy(night)
        .lerp(noon, daylight)
        .lerp(sunset, 0.84 * dusk);
      fog.color.copy(sky);
      ambient.intensity = 0.92 + daylight * 0.56;
      ambient.color.setRGB(0.46 + 0.54 * daylight, 0.62 + 0.35 * daylight, 1);
      light.intensity = 0.54 + daylight * 1.65;
      light.color.setRGB(
        0.55 + 0.45 * daylight + dusk * 0.45,
        0.69 + daylight * 0.16 - dusk * 0.26,
        1 - daylight * 0.36 - dusk * 0.47,
      );
      beacon.intensity = 3 + (1 - daylight) * 11;
      sea.rotor.rotation.y = -t * 0.72;
      sea.rotor.visible = !still && daylight < 0.98;
      island.animate(t, still);
      if (!still) {
        const angle = t * 0.17;
        island.birds.position.set(
          10 * Math.cos(angle),
          3.15 + 0.44 * Math.sin(t),
          8 * Math.sin(angle),
        );
        island.birds.rotation.y = -angle - Math.PI / 2;
      }
      if (assembling) light.shadow.needsUpdate = true;
      assembling = town.animate(t, dt, still);
      goal.set(center.x, center.y, distance / zoom);
      if (still) {
        aim.copy(goal);
        velocity.setScalar(0);
      } else {
        velocity.addScaledVector(goal.sub(aim), dt * 72).multiplyScalar(Math.exp(-dt * 14));
        aim.addScaledVector(velocity, dt);
      }
      intro = still ? 0 : Math.max(0, intro - dt * 0.71);
      beat *= Math.exp(-dt * 12);
      pull *= Math.exp(-dt * 3);
      const damping = still ? 1 : 1 - Math.exp(-dt * 11);
      const targetYaw = editing
        ? rotation
        : still
          ? 0.12
          : 0.12 + Math.sin(t * 0.18) * 0.06 + intro * intro * 0.18;
      const delta = targetYaw - yaw;
      yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * damping;
      tilt += ((editing ? 1.09 : camera.aspect < 0.8 ? 0.62 : 0.51) - tilt) * damping;
      const distanceNow =
        aim.z * (1 + (still || editing ? 0 : intro * intro * 0.12 + pull * 0.032 - beat * 0.0035));
      const d = distanceNow * Math.cos(tilt);
      camera.position.set(
        aim.x + d * Math.sin(yaw),
        1.18 + distanceNow * Math.sin(tilt),
        aim.y + d * Math.cos(yaw),
      );
      camera.lookAt(aim.x, 1.18, aim.y);
      fog.near = aim.z + 6;
      fog.far = aim.z + 30;
      sea.dome.position.copy(camera.position);
      particles.update(renderer, quality.level, still, fail);
      if (quality.level === 0) renderer.render(scene, camera);
      else pipeline.render();
      if (editing || !visible) projection();
      if (stopped) return;
      if (!visible) {
        visible = true;
        reply({ type: 'ready' });
      }
      request = requestAnimationFrame(tick);
    } catch (error) {
      fail(error);
    }
  }
  function visibility() {
    cancelAnimationFrame(request);
    last = 0;
    if (!view.hidden && ready && !stopped) request = requestAnimationFrame(tick);
  }
  function dispose() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(request);
    void initialized
      .then(release)
      .catch((error: unknown) => console.error(error))
      .finally(() => reply({ type: 'stopped' }));
  }
  function release() {
    const geometries = new Set<T.BufferGeometry>();
    const materials = new Set<T.Material>();
    scene.traverse((obj) => {
      if (obj instanceof T.InstancedMesh) obj.dispose();
      if (obj instanceof T.Mesh) {
        geometries.add(obj.geometry as T.BufferGeometry);
        const material = obj.material as T.Material;
        materials.add(material);
      }
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    light.shadow.dispose();

    particles.dispose();
    glow.dispose();
    contact.dispose();
    scenePass.dispose();
    pipeline.dispose();
    return renderer.dispose();
  }
  function fail(error: unknown) {
    if (stopped) return;
    console.error(error);
    reply({ type: 'failed' });
    dispose();
  }
  renderer.onDeviceLost = fail;
  renderer.onError = fail;
  sync(start, start.combo, false);
  const initialized = renderer
    .init()
    .then(async () => {
      if (stopped) return;
      ready = true;
      resize();
      camera.position.set(0, 1.18 + distance * 0.5, distance * 0.866);
      camera.lookAt(0, 1.18, 0);
      sea.dome.position.copy(camera.position);
      town.animate(0, 0, view.reduced);
      if (!view.reduced) {
        await particles.compile(renderer);
        if (stopped) return;
        town.prepareBonus();
      }
      await scenePass.compileAsync(renderer);
      if (stopped) return;

      compiled = true;
      visibility();
    })
    .catch(fail);
  return (command: Command) => {
    if (stopped) return;
    switch (command.type) {
      case 'sync':
        sync(command.layout, command.combo, command.editing);
        break;
      case 'view': {
        const old = view;
        view = command.view;
        if (old.width !== view.width || old.height !== view.height || old.dpr !== view.dpr)
          resize();
        if (old.hidden !== view.hidden && compiled) visibility();
        break;
      }
      case 'stop':
        dispose();
        break;
      case 'navigate':
        navigate(command.dx, command.dy, command.factor, command.turn);
        break;
      case 'follow':
        follow(command.cell);
        break;
      case 'cursor':
        town.cursor(command.value);
        break;
      case 'hit':
        if (!view.reduced) {
          particles.hit(command.cell);
          beat = 1;
        }
        break;
      case 'celebrate':
        if (!view.reduced) {
          town.bonus(sea.clock.value);
          particles.celebrate();
          pull = 1;
        }
        break;
    }
  };
}
let dispatch: ReturnType<typeof render> | undefined;
self.onmessage = ({ data }: MessageEvent<Command>) => {
  if (data.type === 'start') dispatch = render(data);
  else dispatch?.(data);
};
