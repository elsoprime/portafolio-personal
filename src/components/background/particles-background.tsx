'use client';

import { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import Particles, { initParticlesEngine } from '@tsparticles/react';
import { loadSlim } from '@tsparticles/slim';
import type { ISourceOptions } from '@tsparticles/engine';
import { useTheme } from 'next-themes';

const PARTICLES_BG_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_PARTICLES_BG !== 'false';

function buildOptions(isDark: boolean, shouldReduceMotion: boolean): ISourceOptions {
  return {
    fullScreen: { enable: false },
    background: { color: { value: 'transparent' } },
    fpsLimit: 60,
    detectRetina: true,
    interactivity: {
      detectsOn: 'window',
      events: {
        onClick: { enable: false, mode: 'push' },
        onHover: {
          enable: !shouldReduceMotion,
          mode: 'grab',
        },
        resize: { enable: true },
      },
      modes: {
        grab: {
          distance: 130,
          links: {
            opacity: isDark ? 0.28 : 0.2,
            blink: false,
          },
        },
        repulse: {
          distance: 70,
          duration: 0.2,
        },
      },
    },
    particles: {
      number: {
        value: isDark ? 54 : 36,
        density: {
          enable: true,
          width: 1400,
          height: 900,
        },
      },
      color: {
        value: isDark
          ? ['#7c3aed', '#06d6a0', '#8aa0b6']
          : ['#5b44d9', '#0f9f7f', '#64748b'],
      },
      links: {
        enable: true,
        distance: 130,
        color: isDark ? '#7f8da0' : '#64748b',
        opacity: isDark ? 0.2 : 0.14,
        width: 1,
      },
      move: {
        enable: !shouldReduceMotion,
        speed: isDark ? 0.44 : 0.35,
        direction: 'none',
        random: false,
        straight: false,
        outModes: { default: 'out' },
      },
      opacity: {
        value: isDark ? 0.42 : 0.36,
      },
      size: {
        value: { min: 1, max: 2.6 },
      },
      shape: {
        type: 'circle',
      },
    },
  };
}

export function ParticlesBackground() {
  const [ready, setReady] = useState(false);
  const shouldReduceMotion = useReducedMotion();
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    if (!PARTICLES_BG_ENABLED) {
      return;
    }

    initParticlesEngine(async (engine) => {
      await loadSlim(engine);
    }).then(() => {
      setReady(true);
    });
  }, []);

  const isDark = (resolvedTheme ?? 'dark') === 'dark';
  const reducedMotionEnabled = Boolean(shouldReduceMotion);
  const options = useMemo(
    () => buildOptions(isDark, reducedMotionEnabled),
    [isDark, reducedMotionEnabled],
  );

  if (!PARTICLES_BG_ENABLED) {
    return null;
  }

  return (
    <div className='particles-layer-wrap' aria-hidden='true'>
      <div className='aurora-layer' />
      {ready ? (
        <Particles id='particles-bg' className='particles-layer' options={options} />
      ) : null}
    </div>
  );
}
