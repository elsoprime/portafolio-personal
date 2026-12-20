'use client';

import { useEffect, useRef } from 'react';
import { activateHouse } from '@/components/house-activation';
import { useSceneController } from '@/components/scene-controller';
import { cssVars } from '@/lib/css-vars';
import { HOUSE_TAGS } from '@/lib/house-tags';
import { placeLabel } from '@/scene/labels';

/**
 * The four house labels. Real buttons, always in the DOM; CSS hides them until the scene is ready
 * (and in the no-WebGL fallback). While the scene runs, every frame moves them over their house with
 * a transform written straight to the element: no React re-render per frame.
 */
export function HeroLabels() {
  const controller = useSceneController();
  const containerRef = useRef<HTMLDivElement>(null);
  const tagRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!controller || !container) return;
    const tags = tagRefs.current;
    let size = { width: container.clientWidth, height: container.clientHeight };
    const observer = new ResizeObserver(() => {
      size = { width: container.clientWidth, height: container.clientHeight };
    });
    observer.observe(container);
    const place = (): void => {
      for (const { index } of HOUSE_TAGS) {
        const tag = tags[index];
        if (!tag) continue;
        const placement = placeLabel(controller.project(index), size, index);
        tag.style.visibility = placement.visible ? 'visible' : 'hidden';
        tag.style.setProperty('--stem', `${placement.stem}px`);
        if (placement.visible) {
          tag.style.transform = `translate(${placement.x.toFixed(1)}px, ${placement.y.toFixed(1)}px) translate(-50%, calc(-100% - ${placement.stem}px))`;
        }
      }
    };
    place();
    const unsubscribe = controller.onFrame(place);
    return () => {
      unsubscribe();
      observer.disconnect();
      for (const tag of tags) tag?.style.removeProperty('visibility');
    };
  }, [controller]);

  return (
    <div className='labels' ref={containerRef}>
      {HOUSE_TAGS.map((tag) => (
        <button
          className='house-tag'
          type='button'
          key={tag.index}
          ref={(element) => {
            tagRefs.current[tag.index] = element;
          }}
          style={cssVars({ '--d': tag.index })}
          onClick={() => activateHouse(tag.index)}
          onPointerEnter={() => controller?.setHover(tag.index)}
          onPointerLeave={() => controller?.setHover(null)}
          onFocus={() => controller?.setHover(tag.index)}
          onBlur={() => controller?.setHover(null)}
        >
          <span className='n'>{tag.number}</span> {tag.title}
        </button>
      ))}
    </div>
  );
}
