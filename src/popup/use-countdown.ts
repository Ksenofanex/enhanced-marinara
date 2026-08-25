import { useEffect, useState } from 'react';
import { TimerStatus } from '../background/core/pomodoro-settings';

/**
 * Re-renders once a second while a timer runs.
 *
 * Deliberately holds no countdown state. The displayed value is derived from
 * `endTime` on every render by `remainingSeconds`, so a popup reopened after
 * the worker slept shows the truth rather than a counter that stopped when the
 * document was torn down. This hook only decides *when* to recompute.
 */
export function useCountdown(status: TimerStatus | undefined): void {
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (status !== 'running') return;

    const id = window.setInterval(() => forceRender(n => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [status]);
}
