import { Fog, Scene, Texture, type Vector3 } from 'three';
import { setSrgb } from './colors';
import { createCordillera, type Cordillera } from './cordillera';
import { disposeObjects } from './dispose';
import { createForest, type Forest } from './forest';
import { createIslands, type Islands } from './islands';
import { createLife, type Life } from './life';
import type { Look } from './look';
import { createMythology, type Mythology } from './mythology';
import { seededRandom } from './noise';
import { createPalafitos, type Palafitos } from './palafitos';
import { applySky, createSky, type Sky } from './sky';
import { applyLights, createLights, type Lights } from './sun-moon';
import { createWeatherFx, type WeatherFx } from './weather-fx';
import { applyWater, createWater, type WaterHandle } from './water';

/**
 * Assembles the exterior scene. It builds in Node: no renderer, no DOM. Textures are injected
 * (`textures.ts` makes them in the browser; tests pass empty ones).
 */

export type SceneTextures = { glow: Texture; mist: Texture; water: Texture };

export type WorldOptions = {
  /** Detail of the geometry (islands, forest, cordillera, water reflection, shadows). */
  high: boolean;
  textures: SceneTextures;
  /** 0 = new moon, 0.5 = full; from `moonPhase(date)` in `src/lib/ancud-time.ts`. */
  moonPhase: number;
  /** Random source of the shooting stars. */
  random?: () => number;
};

export type WorldFrame = {
  /** Animation step (s). */
  dt: number;
  /** Scene time (s); only advances while animating. */
  time: number;
  skyTime: number;
  rainTime: number;
  animate: boolean;
};

export type World = {
  scene: Scene;
  high: boolean;
  sky: Sky;
  water: WaterHandle;
  lights: Lights;
  islands: Islands;
  forest: Forest;
  cordillera: Cordillera;
  palafitos: Palafitos;
  life: Life;
  mythology: Mythology;
  weather: WeatherFx;
  /** Applies a look to everything but the renderer; returns the direction the sun or moon light comes from. */
  applyLook(look: Look): { lightDir: Vector3 };
  /** Current rain amount 0..1. */
  setRain(rainMix: number): void;
  /** Lights up the focused and the hovered house (`-1` or `-10` for none). */
  setHighlight(focus: number, hover: number): void;
  setQuality(high: boolean): void;
  /** Narrow screens pull the volcano in and shrink it. */
  place(aspect: number): void;
  update(frame: WorldFrame): void;
  dispose(): void;
};

export function buildWorld({ high, textures, moonPhase, random }: WorldOptions): World {
  const rnd = seededRandom(21);
  const scene = new Scene();
  scene.name = 'ChiloeExterior';
  scene.fog = new Fog(0xb0a090, 30, 190);

  // Build order fixes the random sequence, so the scene looks the same on every load.
  const palafitos = createPalafitos({ rnd, glow: textures.glow });
  const islands = createIslands(high);
  const cordillera = createCordillera(high);
  cordillera.place(1.6);
  const forest = createForest(rnd, high);
  const water = createWater(textures.water, high);
  const sky = createSky({ moonPhase });
  const lights = createLights(high);
  const life = createLife({ rnd, glow: textures.glow, rowboat: palafitos.rowboat, emitters: palafitos.houses.map((h) => h.smoke) });
  const mythology = createMythology({ rnd, glow: textures.glow, random });
  const weather = createWeatherFx(rnd, textures.mist);

  scene.add(palafitos.group, ...islands.meshes, cordillera.group, ...forest.meshes, weather.group, water.mesh, sky.mesh, lights.hemi, lights.sun, lights.sun.target, lights.fill, life.group, mythology.group);

  let glow = 0;
  let wind = 0.3;
  let smoke = 0.2;
  let rainMix = 0;
  let focus = -10;
  let hover = -10;

  const highlights = (): void => {
    for (const h of palafitos.houses) {
      const on = h.index === focus || h.index === hover;
      h.glassMat.emissiveIntensity = on ? 1.6 : glow * 1.25;
      h.wallMat.emissive.setRGB(on ? 0.06 : 0, on ? 0.05 : 0, on ? 0.03 : 0);
    }
  };
  const daylight = (): void => life.setDaylight(glow < 0.5 && rainMix < 0.5);

  return {
    scene,
    high,
    sky,
    water,
    lights,
    islands,
    forest,
    cordillera,
    palafitos,
    life,
    mythology,
    weather,
    applyLook(look) {
      applySky(sky, look);
      const fog = scene.fog;
      if (fog instanceof Fog) {
        setSrgb(fog.color, look.fog);
        fog.near = look.fogNear;
        fog.far = look.fogFar;
      }
      const lightDir = applyLights(lights, look);
      applyWater(water, look, lightDir);
      palafitos.haloMat.opacity = look.glow * 0.22;
      palafitos.lampHaloMat.opacity = look.glow * 0.45;
      palafitos.lampMat.emissiveIntensity = look.glow * 3;
      weather.applyLook(look);
      mythology.applyLook(look);
      cordillera.update(look);
      glow = look.glow;
      wind = look.wind;
      smoke = look.smoke;
      daylight();
      highlights();
      return { lightDir };
    },
    setRain(mix) {
      rainMix = mix;
      weather.setRain(mix);
      daylight();
    },
    setHighlight(f, h) {
      focus = f;
      hover = h;
      highlights();
    },
    setQuality(on) {
      lights.sun.castShadow = on;
      weather.setQuality(on);
    },
    place: (aspect) => cordillera.place(aspect),
    update({ dt, time, skyTime, rainTime, animate }) {
      water.time.value = time * 0.6;
      sky.uniforms.uTime.value = skyTime;
      life.update(time, wind, smoke);
      mythology.update(dt, time, animate);
      weather.tick(time, rainTime);
    },
    dispose() {
      lights.sun.shadow.dispose();
      disposeObjects(scene, sky.envScene);
    },
  };
}
