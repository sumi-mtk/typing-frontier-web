import * as T from 'three/webgpu';
import {
  Fn,
  color,
  cos,
  mix,
  positionLocal,
  rand,
  screenSize,
  screenUV,
  sin,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';

export function atmosphere(scene: T.Scene) {
  const clock = uniform(0),
    day = uniform(1),
    dusk = uniform(0),
    horizon = uniform(0.21),
    tide = uniform(0),
    aurora = uniform(0),
    festival = uniform(0);
  const night = day.oneMinus();
  const sky = new T.MeshBasicNodeMaterial({ side: T.BackSide, depthWrite: false, fog: false });
  const u = screenUV.x,
    v = screenUV.y;
  const aspect = screenSize.x.div(screenSize.y);
  const sunX = uniform(0.74);
  sky.colorNode = Fn(() => {
    const y = v.div(horizon);
    const base = mix(
      mix(color(0x061237), color(0x454885), y),
      mix(color(0x238adb), color(0xb4edfb), y),
      day,
    );
    const twilight = mix(color(0x574591), color(0xffaf59), y);
    const hue = mix(base, twilight, dusk);
    const orbit = vec2(u.sub(sunX).mul(aspect), v.sub(horizon.mul(dusk.mul(0.28).add(0.57))));
    const r = orbit.length();
    const radius = horizon.mul(0.149).min(0.034);
    const body = smoothstep(radius.sub(0.002), radius, r).oneMinus();
    const halo = r.mul(-26).exp().mul(0.61).add(body.mul(1.4));
    const rays = mix(vec3(0.51, 0.72, 1.28), vec3(1, 0.76, 0.28), day);
    const grid = screenUV.mul(screenSize.div(18));
    const seed = rand(grid.floor());
    const twinkle = sin(clock.mul(2.6).add(seed.mul(60)))
      .mul(0.32)
      .add(0.68);
    const stars = smoothstep(0.018, 0.108, grid.fract().sub(0.5).length())
      .oneMinus()
      .mul(smoothstep(0.68, 0.88, seed))
      .mul(twinkle)
      .mul(night);
    const phase = u.mul(aspect.clamp(0.5, 1.7)).mul(9).add(clock.mul(0.38));
    const curtain = y
      .sub(0.46)
      .add(sin(phase).mul(0.16))
      .add(sin(phase.mul(2.3)).mul(0.052));
    const band = curtain
      .abs()
      .mul(-7)
      .exp()
      .mul(sin(phase.mul(18).add(clock)).mul(0.12).add(0.88));
    const veil = mix(vec3(0.04, 1, 0.58), vec3(0.27, 0.36, 1), sin(phase).mul(0.5).add(0.5));
    const ribbon = veil.mul(band).mul(aurora).mul(night.mul(0.45).add(0.35));
    const second = vec3(0.05, 0.52, 1).mul(curtain.sub(0.26).abs().mul(-12).exp()).mul(festival);
    const drift = u.mul(aspect).mul(16).add(clock.mul(0.093));
    const mist = sin(drift)
      .add(sin(drift.mul(2.6).add(y.mul(3))).mul(0.45))
      .add(cos(drift.mul(5.1)).mul(0.22));
    const clouds = smoothstep(-0.38, 1.32, mist.sub(y.sub(0.79).abs().pow(2).mul(41))).mul(
      day.mul(0.24).add(0.046),
    );
    return hue.add(rays.mul(halo)).add(stars).add(ribbon).add(second).add(clouds);
  })();
  const dome = new T.Mesh(new T.SphereGeometry(135, 32, 16), sky);
  dome.renderOrder = 10;
  scene.add(dome);
  const beamMaterial = new T.MeshBasicNodeMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  beamMaterial.colorNode = vec3(1, 0.78, 0.36);
  const beam = new T.Mesh(
    new T.ConeGeometry(2.25, 14, 32, 1, true).translate(0, -7, 0),
    beamMaterial,
  );
  beamMaterial.opacityNode = positionLocal.y.div(14).add(1).clamp().pow(2).mul(night).mul(0.42);
  beam.rotation.z = 1.49;
  const rotor = new T.Group();
  rotor.position.set(2.05, 3.86, -3.05);
  rotor.add(beam);
  scene.add(rotor);
  return { clock, day, dusk, horizon, tide, aurora, festival, sunX, rotor, dome };
}
export type Weather = ReturnType<typeof atmosphere>;
