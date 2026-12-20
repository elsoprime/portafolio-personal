import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraEye, overviewCamera } from './camera';
import { FOV_DEG, ISLANDS } from './constants';
import { createCordillera } from './cordillera';
import { computeLook } from './look';
import { MOON_DIRECTION, sunDirection } from './sun-moon';

const day = computeLook({ t: 0, morning: false, weather: 'despejado', rainMix: 0 });

function cameraFor(aspect: number): PerspectiveCamera {
  const rig = overviewCamera(aspect);
  const camera = new PerspectiveCamera(FOV_DEG, aspect, 0.1, 400);
  camera.position.set(...cameraEye(rig));
  camera.lookAt(...rig.target);
  camera.updateMatrixWorld();
  return camera;
}

describe('cordillera', () => {
  it('has two far ridges and a volcano, with more triangles in high quality', () => {
    const high = createCordillera(true);
    const low = createCordillera(false);
    expect(high.group.children).toHaveLength(3);
    expect(high.triangles).toBeGreaterThan(low.triangles);
    expect(low.triangles).toBeGreaterThan(500);
  });

  it('stands completely behind the far islands, with finite vertices', () => {
    const cordillera = createCordillera(true);
    cordillera.place(1.6);
    const rearEdgeOfFarIslands = Math.min(...ISLANDS.filter((i) => i.far).map((i) => i.cz - i.rz));
    cordillera.group.updateMatrixWorld(true);
    for (const o of [cordillera.near, cordillera.back, cordillera.volcano]) {
      const pos = o.geometry.getAttribute('position');
      const p = new Vector3();
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        expect(Number.isFinite(p.x + p.y + p.z)).toBe(true);
        expect(p.z).toBeLessThan(rearEdgeOfFarIslands);
      }
    }
  });

  it.each([1.6, 390 / 844])('puts the volcano well off the centre where the sun and moon sit (aspect %f)', (aspect) => {
    const cordillera = createCordillera(true);
    cordillera.place(aspect);
    const camera = cameraFor(aspect);
    const ndcX = (v: Vector3): number => v.project(camera).x;
    const peak = ndcX(new Vector3(...cordillera.peak()));
    const sun = ndcX(camera.position.clone().add(sunDirection(day).multiplyScalar(300)));
    const moon = ndcX(camera.position.clone().add(MOON_DIRECTION.clone().multiplyScalar(300)));
    expect(Math.abs(peak - sun)).toBeGreaterThan(0.3);
    expect(Math.abs(peak - moon)).toBeGreaterThan(0.3);
    expect(Math.abs(peak)).toBeLessThan(1);
  });

  it('is hazier and less snowy in fog, whiter by day than at night', () => {
    const clear = createCordillera(false);
    clear.update(day);
    const fog = createCordillera(false);
    fog.update(computeLook({ t: 0, morning: false, weather: 'niebla', rainMix: 0 }));
    expect(fog.uniforms.uHazeAmt.value).toBeGreaterThan(clear.uniforms.uHazeAmt.value);
    expect(fog.uniforms.uSnowAmt.value).toBeLessThan(clear.uniforms.uSnowAmt.value);
    const night = createCordillera(false);
    night.update(computeLook({ t: 1, morning: false, weather: 'despejado', rainMix: 0 }));
    expect(night.uniforms.uSnow.value.r).toBeLessThan(clear.uniforms.uSnow.value.r);
  });
});
