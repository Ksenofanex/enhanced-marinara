import { useState } from 'react';

/**
 * The accent colour for the whole statistics page.
 *
 * One choice drives every surface that encodes "a completed focus session":
 * the summary numbers, both distribution charts, and the heatmap grid. Letting
 * it govern only the heatmap would have left the page in two different colours
 * saying the same thing.
 *
 * Both ramps are single-hue with intensity carrying the meaning, and both run
 * pale to deep for quiet to busy in either theme.
 */
export type RampName = 'tomato' | 'green';

export interface Ramp {
  label: string;
  /** Colour of the selector swatch. */
  swatch: string;
  /** Bar fill for the recharts distributions. */
  bar: string;
  /** Tailwind classes for the large summary numbers. */
  statText: string;
}

export const RAMPS: Record<RampName, Ramp> = {
  tomato: {
    label: 'Tomato',
    swatch: '#dc2626',
    bar: 'rgb(185, 28, 28)',
    statText: 'text-red-700 dark:text-red-400',
  },
  green: {
    label: 'Green',
    swatch: '#239a3b',
    bar: 'rgb(21, 128, 61)',
    statText: 'text-green-700 dark:text-green-400',
  },
};

const STORAGE_KEY = 'marinara-heatmap-ramp';
const DEFAULT_RAMP: RampName = 'tomato';

export function readStoredRamp(): RampName {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === 'green' || stored === 'tomato' ? stored : DEFAULT_RAMP;
  } catch {
    return DEFAULT_RAMP;
  }
}

/** Ramp preference, persisted across sessions. */
export function useStatsRamp(): [RampName, (next: RampName) => void] {
  const [ramp, setRamp] = useState<RampName>(() => readStoredRamp());

  const select = (next: RampName) => {
    setRamp(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Persisting the choice is best-effort.
    }
  };

  return [ramp, select];
}
