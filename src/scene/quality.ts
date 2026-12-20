export type SceneQuality = 'high' | 'low';

export type DeviceHints = {
  /** Viewport width in CSS pixels. */
  width: number;
  /** `navigator.hardwareConcurrency`, when known. */
  cores?: number;
  /** `navigator.deviceMemory` (GB), when known. */
  memoryGb?: number;
};

/** Automatic quality: low on narrow screens and on devices with fewer than 4 cores or less than 4 GB. */
export function autoQuality({ width, cores, memoryGb }: DeviceHints): SceneQuality {
  if (width < 768) return 'low';
  if (cores !== undefined && cores < 4) return 'low';
  if (memoryGb !== undefined && memoryGb < 4) return 'low';
  return 'high';
}
