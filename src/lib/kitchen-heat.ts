// Times are seconds in the parent scene.
export function createKitchenHeat() {
  let on = true;
  let start = 0;
  let from = { flame: 1, embers: 1, heat: 1 };

  function state(now: number) {
    function mix(value: number, duration: number) {
      const u = Math.max(0, Math.min(1, (now - start) / duration));
      return value + (Number(on) - value) * u * u * (3 - 2 * u);
    }
    return {
      flame: mix(from.flame, on ? 1.5 : 2),
      embers: mix(from.embers, on ? 0.6 : 8),
      heat: mix(from.heat, on ? 6 : 14),
    };
  }

  function toggle(now: number) {
    from = state(now);
    start = now;
    on = !on;
    return on;
  }

  return { state, toggle };
}
