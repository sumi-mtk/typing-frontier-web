import * as T from 'three/webgpu';
import {
  Fn,
  atan,
  color,
  cos,
  float,
  Discard,
  screenUV,
  mix,
  positionLocal,
  positionWorld,
  sin,
  smoothstep,
  vec3,
} from 'three/tsl';
import type { Weather } from './weather';
export function ocean(scene: T.Scene, weather: Weather) {
  const { clock, day, horizon, sunX, tide, festival, dusk } = weather;
  const sea = new T.MeshBasicNodeMaterial();
  const p = positionLocal;
  sea.positionNode = vec3(
    p.x,
    sin(p.x.mul(1.7).add(clock))
      .mul(0.052)
      .add(cos(p.z.mul(2.7).add(clock.mul(1.6))).mul(0.046)),
    p.z,
  );
  sea.colorNode = Fn(() => {
    Discard(screenUV.y.lessThan(horizon));
    const x = positionWorld.x,
      z = positionWorld.z;
    const v = z.div(0.79);
    const a = atan(v, x);
    const edge = sin(a.mul(3).add(0.5))
      .mul(0.34)
      .add(cos(a.mul(5)).mul(0.28))
      .add(sin(a.mul(9)).mul(0.19))
      .add(7);
    const radius = x.mul(x).add(v.mul(v)).sqrt();
    const wave = sin(x.mul(1.42).add(clock)).add(cos(z.mul(3.45).sub(clock.mul(1.6))));
    const ripple = sin(z.mul(12).add(clock).add(wave.mul(2))).mul(
      cos(x.mul(3).sub(clock).add(wave)),
    );
    const shore = radius.sub(edge).add(wave.mul(0.09)).add(ripple.mul(0.08));
    const foam = float(1)
      .sub(smoothstep(0.08, 0.24, shore.sub(0.15).abs()))
      .add(
        float(1)
          .sub(smoothstep(0.025, 0.095, shore.sub(0.62).sub(sin(clock).mul(0.18)).abs()))
          .mul(0.52),
      );
    const deep = mix(color(0x028cc1), color(0x155aab), smoothstep(10, 29, radius));
    const water = mix(color(0x48edc8), deep, smoothstep(-0.25, 6, shore.add(wave.mul(0.28))));
    const sun = smoothstep(0.92, 0.99, ripple)
      .mul(smoothstep(0.05, 1.2, wave))
      .mul(day.mul(1.13).add(0.045));
    const surface = water.mul(wave.mul(0.046).add(ripple.mul(0.068)).add(1));
    const dist = screenUV.y.sub(horizon);
    const dx = screenUV.x.sub(sunX).add(wave.mul(0.013));
    const path = dx
      .abs()
      .mul(-29)
      .exp()
      .mul(dist.mul(-5).exp())
      .mul(smoothstep(-0.28, 0.72, ripple));
    const moon = mix(vec3(0.48, 0.8, 1.5), vec3(1, 0.72, 0.24), day.add(dusk).clamp()).mul(path);
    const shallows = shore.abs().mul(-0.62).exp();
    const plankton = vec3(0.01, 0.69, 0.87).mul(tide).mul(shallows).mul(ripple.mul(0.36).add(0.52));
    const rings = sin(shore.mul(4.8).sub(clock.mul(2.5)).add(wave.mul(0.6)))
      .mul(0.5)
      .add(0.5)
      .pow(7);
    const crest = vec3(0.06, 0.88, 1.32).mul(rings).mul(festival).mul(shore.mul(-0.32).exp());
    const beam = cos(atan(z.add(3.05), x.sub(2.05)).add(clock.mul(0.72)))
      .max(0)
      .pow(84);
    const lamps = vec3(1, 0.52, 0.15)
      .mul(beam.mul(0.35).add(shallows.mul(0.16)))
      .mul(day.oneMinus())
      .mul(ripple.add(1));
    const waterline = mix(surface, color(0xe2fff5), foam.clamp()).mul(
      mix(vec3(0.035, 0.092, 0.26), vec3(1), day),
    );
    return waterline
      .add(sun)
      .add(moon)
      .add(crest)
      .add(plankton)
      .add(lamps)
      .add(dusk.mul(vec3(0.18, 0.025, 0)).mul(dist.mul(-6).exp()));
  })();
  const mesh = new T.Mesh(new T.PlaneGeometry(160, 160, 192, 192).rotateX(-Math.PI / 2), sea);
  scene.add(mesh);
}
