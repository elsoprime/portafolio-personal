'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { setSceneController, useSceneController } from '@/components/scene-controller';
import { useReducedMotion } from '@/components/use-reduced-motion';
import { useStageControls } from '@/components/use-stage-controls';
import { cssVars } from '@/lib/css-vars';
import { loadSceneOverride } from '@/lib/load-scene-override';
import { seededRandom } from '@/scene/noise';
import { WEATHER, computePosterVars } from '@/scene/look';
import { autoQuality } from '@/scene/quality';
import { computeSceneInputs, type SceneInputs, type SceneWeather } from '@/lib/scene-inputs';
import type { SceneController } from '@/scene/controller';
import type { EngineOptions } from '@/scene/engine';

// three.js lives in this chunk only: it is requested after first paint, never with the page's initial JS.
const HeroSceneCanvas = dynamic(() => import('@/components/hero-scene-canvas'), { ssr: false });

type Phase =
  | { kind: 'idle' }
  | { kind: 'loading' | 'ready'; options: Omit<EngineOptions, 'onContextLost'> }
  | { kind: 'fallback' };

/** The four palafitos of the no-WebGL fallback: house colours of the artboard. */
const FALLBACK_HOUSES = ['#bd3340', '#e5ad38', '#268794', '#5c9973'] as const;

const webglAvailable = (): boolean => {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return gl !== null;
};

const whenIdle = (run: () => void): (() => void) => {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 1500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 200);
  return () => window.clearTimeout(id);
};

const deviceMemory = (): number | undefined => {
  if (!('deviceMemory' in navigator)) return undefined;
  return typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : undefined;
};

/** Development only: `?hora` and `?clima` force the scene (see `loadSceneOverride`). */
async function loadInputs(weather: SceneWeather | null): Promise<SceneInputs> {
  return computeSceneInputs({ now: new Date(), weather, override: await loadSceneOverride(window.location.search) });
}

const STAGE_LABEL =
  'Escena 3D inspirada en Chiloé: palafitos de Castro, mar interior y cordillera. Arrastra o usa las flechas para mirar; cada casa lleva a su sección.';

/** Static star field of the poster (CSS box-shadows; viewport units so it needs no measuring). */
function starShadows(): string {
  const rnd = seededRandom(11);
  const shadows: string[] = [];
  for (let i = 0; i < 150; i++) {
    const x = (rnd() * 100).toFixed(1);
    const y = (rnd() * 55).toFixed(1);
    const spread = rnd() < 0.15 ? 1 : 0;
    shadows.push(`${x}vw ${y}vh 0 ${spread}px rgba(255,255,255,${(0.4 + rnd() * 0.6).toFixed(2)})`);
  }
  return shadows.join(',');
}

/**
 * The 3D hero scene. Server HTML shows the CSS poster (`.sky`, tinted here for the real Ancud time);
 * after first paint and idle the WebGL chunk loads. Without WebGL, or if it fails, the CSS fallback
 * stays. `html[data-scene]` is `ready` or `fallback` once decided. Reduced motion renders one still frame.
 */
export function HeroScene({ weather }: { weather: SceneWeather | null }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneController = useSceneController();
  const reducedMotion = useReducedMotion();
  const inputsRef = useRef<Promise<SceneInputs> | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });

  // Tint the poster for the visitor's real Ancud time before the first paint (a microtask in production).
  useLayoutEffect(() => {
    const hero = hostRef.current?.closest<HTMLElement>('.hero');
    let cancelled = false;
    const inputs = loadInputs(weather);
    inputsRef.current = inputs;
    void inputs.then((resolved) => {
      if (cancelled || !hero) return;
      const vars = computePosterVars({ ...resolved.time, weather: resolved.weather, rainMix: WEATHER[resolved.weather].rain });
      for (const [name, value] of Object.entries(vars)) hero.style.setProperty(name, value);
      const stars = hero.querySelector<HTMLElement>('.stars');
      if (stars) stars.style.boxShadow = starShadows();
    });
    return () => {
      cancelled = true;
    };
  }, [weather]);

  // Load the scene after first paint, when the browser is idle.
  useEffect(() => {
    let cancelled = false;
    const cancelIdle = whenIdle(() => {
      if (!webglAvailable()) {
        setPhase({ kind: 'fallback' });
        return;
      }
      void (inputsRef.current ?? loadInputs(weather)).then((inputs) => {
        if (cancelled) return;
        setPhase({
          kind: 'loading',
          options: {
            quality: autoQuality({ width: window.innerWidth, cores: navigator.hardwareConcurrency, memoryGb: deviceMemory() }),
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
            time: inputs.time,
            weather: inputs.weather,
          },
        });
      });
    });
    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, [weather]);

  useStageControls(hostRef, sceneController, reducedMotion);

  const onReady = useCallback((controller: SceneController) => {
    setSceneController(controller);
    setPhase((p) => (p.kind === 'loading' ? { kind: 'ready', options: p.options } : p));
  }, []);
  const onFailure = useCallback((error: unknown) => {
    console.error('[scene]', error);
    setSceneController(null);
    setPhase({ kind: 'fallback' });
  }, []);

  useEffect(() => {
    if (phase.kind !== 'ready' && phase.kind !== 'fallback') return;
    document.documentElement.dataset.scene = phase.kind;
    return () => {
      delete document.documentElement.dataset.scene;
      setSceneController(null);
    };
  }, [phase.kind]);

  // The stage is a labelled, focusable group once the scene is live: arrow keys look around (not with reduced motion).
  const interactive = phase.kind === 'ready';
  return (
    <div
      className='scene-host'
      ref={hostRef}
      role={interactive ? 'group' : undefined}
      aria-label={interactive ? STAGE_LABEL : undefined}
      tabIndex={interactive && !reducedMotion ? 0 : undefined}
    >
      {phase.kind === 'loading' || phase.kind === 'ready' ? <HeroSceneCanvas options={phase.options} onReady={onReady} onFailure={onFailure} /> : null}
      {phase.kind === 'fallback' ? (
        <div className='fallback' aria-hidden='true'>
          <div className='turntable'>
            {FALLBACK_HOUSES.map((color, i) => (
              <div className='ph' style={{ left: 20 + i * 130, ...cssVars({ '--house': color }) }} key={color}>
                <div className='roof' />
                <div className='front' />
                <div className='side' />
                <div className='stilts' />
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
