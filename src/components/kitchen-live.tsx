import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createKitchenHeat } from '@/lib/kitchen-heat';
import { KitchenSteam } from './kitchen-steam';
import { KitchenWindow } from './kitchen-environment';
import type { KitchenEnvironment } from '@/lib/kitchen-environment';
import './kitchen-live.css';

function Lantern() {
  const [lit, setLit] = useState(true);
  return <>
    {lit && <><span className='live-lamp-light' /><span className='live-glass' /></>}
    <button type='button' className='live-lamp' aria-label='Farol de la cocina' aria-pressed={lit} onClick={() => setLit(!lit)} />
  </>;
}

/** Paint the temperature only while it changes. The mate and the lantern are independent. */
export function KitchenLive({ environment }: { environment: KitchenEnvironment | null }) {
  const [stove] = useState(createKitchenHeat);
  const [lit, setLit] = useState(true);
  const layer = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const toggle = () => {
    const start = performance.now() / 1000;
    const burning = stove.toggle(start);
    setLit(burning);
    cancelAnimationFrame(frame.current);
    const paint = (now: number) => {
      const node = layer.current;
      if (!node) return;
      const { flame, embers, heat } = stove.state(now / 1000);
      node.style.setProperty('--kitchen-heat', String(heat));
      node.style.setProperty('--flame', String(flame));
      node.style.setProperty('--embers', String(embers));
      if (heat !== Number(burning) || flame !== Number(burning) || embers !== Number(burning)) {
        frame.current = requestAnimationFrame(paint);
      }
    };
    if (environment?.paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) paint((start + 14) * 1000);
    else frame.current = requestAnimationFrame(paint);
  };

  return (
    <div className='kitchen-live' ref={layer} data-dark={environment?.dark} data-weather={environment?.weather} data-paused={environment?.paused}
      style={{ '--light-strength': 1 - 0.78 * (environment?.ambient ?? 1) } as CSSProperties}>
      <span className='live-base' />
      <span className='live-shade' />
      {environment && <KitchenWindow environment={environment} />}
      <span className='live-fire-light' />
      <span className='live-flame' />
      <span className='live-embers' />
      <KitchenSteam />
      <button type='button' className='live-stove' aria-label='Fogón de la cocina' aria-pressed={lit} onClick={toggle} />
      {environment?.dark && <Lantern />}
    </div>
  );
}
