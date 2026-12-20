'use client';

import { useEffect, useRef, useState } from 'react';
import type { SceneController } from '@/scene/controller';
import { createEngine, type EngineOptions } from '@/scene/engine';

type Props = {
  options: Omit<EngineOptions, 'onContextLost'>;
  onReady: (controller: SceneController) => void;
  onFailure: (error: unknown) => void;
};

/**
 * The WebGL canvas. This is the only component that imports three.js, and `HeroScene` loads it with
 * `next/dynamic` (`ssr: false`), so three.js stays out of the initial JavaScript of the page.
 */
export default function HeroSceneCanvas({ options, onReady, onFailure }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [initial] = useState(options);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    // A fresh canvas per effect run: a disposed engine loses its WebGL context for good (Strict Mode runs effects twice).
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    wrap.append(canvas);
    let controller: SceneController;
    try {
      controller = createEngine(canvas, { ...initial, onContextLost: () => onFailure(new Error('WebGL context lost')) });
    } catch (error) {
      canvas.remove();
      onFailure(error);
      return;
    }
    // Pause the loop while the hero is scrolled out of view.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) controller.setVisible(entry.isIntersecting);
    });
    observer.observe(canvas.closest('.hero') ?? canvas);
    onReady(controller);
    return () => {
      observer.disconnect();
      controller.dispose();
      canvas.remove();
    };
  }, [initial, onReady, onFailure]);

  return <div className='scene-canvas' ref={wrapRef} />;
}
