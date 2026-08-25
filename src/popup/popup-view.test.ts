import {
  RING_CIRCUMFERENCE,
  arcDashArray,
  ctaLabel,
  displayPhase,
  formatClock,
  isLivePhase,
  pipSize,
  remainingSeconds,
  ringLabel,
  subtitle
} from './popup-view';
import { TimerState, TimerType, DEFAULT_SETTINGS } from '../background/core/pomodoro-settings';

function timerState(over: Partial<TimerState> = {}): TimerState {
  return {
    version: 1,
    timerStatus: 'stopped',
    timerType: null,
    lastCompletedPhaseType: null,
    endTime: null,
    remainingTime: null,
    initialDurationMinutes: null,
    sessionsSinceLastLongBreak: 0,
    lastSessionDate: '2026-08-24',
    completionReason: 'none',
    ...over
  };
}

describe('formatClock', () => {
  it('zero-pads both halves', () => {
    expect(formatClock(125)).toBe('02:05');
    expect(formatClock(0)).toBe('00:00');
  });

  it('renders a full focus phase', () => {
    expect(formatClock(1500)).toBe('25:00');
  });

  it('does not roll over past an hour', () => {
    expect(formatClock(5400)).toBe('90:00');
  });

  it('pins the real ceiling, not just a plausible one', () => {
    // settings-manager caps a phase at MAX_DURATION_MINUTES = 24 * 60, so this
    // is the widest string the ring can ever be asked to hold. Seven characters
    // do not fit the 168px ring at 38px; the component has to handle that, and
    // this test exists so the number stops being a surprise.
    expect(formatClock(24 * 60 * 60)).toBe('1440:00');
  });

  it('clamps negatives to zero rather than showing a minus sign', () => {
    expect(formatClock(-30)).toBe('00:00');
  });
});

describe('arcDashArray', () => {
  it('draws a full ring when nothing has elapsed', () => {
    const [filled] = arcDashArray(1500, 1500).split(' ').map(Number);
    expect(filled).toBeCloseTo(RING_CIRCUMFERENCE, 1);
  });

  it('draws an empty ring at zero', () => {
    const [filled] = arcDashArray(0, 1500).split(' ').map(Number);
    expect(filled).toBeCloseTo(0, 1);
  });

  it('draws half a ring at the midpoint', () => {
    const [filled] = arcDashArray(750, 1500).split(' ').map(Number);
    expect(filled).toBeCloseTo(RING_CIRCUMFERENCE / 2, 1);
  });

  it('clamps rather than overdrawing when remaining exceeds total', () => {
    const [filled] = arcDashArray(2000, 1500).split(' ').map(Number);
    expect(filled).toBeCloseTo(RING_CIRCUMFERENCE, 1);
  });

  it('does not divide by zero', () => {
    const [filled] = arcDashArray(10, 0).split(' ').map(Number);
    expect(filled).toBe(0);
  });
});

describe('pipSize', () => {
  it('stays large through a single row', () => {
    expect(pipSize(1)).toBe(23);
    expect(pipSize(10)).toBe(23);
  });

  it('shrinks once the row would wrap', () => {
    expect(pipSize(11)).toBe(15);
    expect(pipSize(40)).toBe(15);
  });
});

describe('displayPhase', () => {
  it('uses the running phase when one is active', () => {
    const timer = timerState({ timerStatus: 'running', timerType: 'short-break' });
    expect(displayPhase(timer, 'focus')).toBe('short-break');
  });

  it('uses the next phase when stopped', () => {
    expect(displayPhase(timerState(), 'long-break')).toBe('long-break');
  });

  it('falls back to the next phase when there is no timer at all', () => {
    expect(displayPhase(null, 'focus')).toBe('focus');
  });
});

describe('remainingSeconds', () => {
  it('reads the configured duration when stopped', () => {
    expect(remainingSeconds(timerState(), 'focus', DEFAULT_SETTINGS)).toBe(1500);
    expect(remainingSeconds(timerState(), 'short-break', DEFAULT_SETTINGS)).toBe(300);
  });

  it('reads the frozen value when paused', () => {
    const timer = timerState({ timerStatus: 'paused', remainingTime: 742 });
    expect(remainingSeconds(timer, 'focus', DEFAULT_SETTINGS)).toBe(742);
  });

  it('derives from endTime when running, not from a stored counter', () => {
    const now = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const timer = timerState({
      timerStatus: 'running',
      endTime: now + 600_000,
      remainingTime: 9999
    });
    expect(remainingSeconds(timer, 'focus', DEFAULT_SETTINGS)).toBe(600);
    jest.restoreAllMocks();
  });

  it('floors at zero when endTime is already past', () => {
    const now = 1_700_000_000_000;
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const timer = timerState({ timerStatus: 'running', endTime: now - 5_000 });
    expect(remainingSeconds(timer, 'focus', DEFAULT_SETTINGS)).toBe(0);
    jest.restoreAllMocks();
  });
});

describe('isLivePhase', () => {
  it('is live only for the phase actually running', () => {
    const timer = timerState({ timerStatus: 'running', timerType: 'focus' });
    expect(isLivePhase(timer, 'focus')).toBe(true);
    expect(isLivePhase(timer, 'short-break')).toBe(false);
    expect(isLivePhase(timer, 'long-break')).toBe(false);
  });

  it('stays live while paused, so the frozen clock still shows', () => {
    const timer = timerState({ timerStatus: 'paused', timerType: 'long-break' });
    expect(isLivePhase(timer, 'long-break')).toBe(true);
    expect(isLivePhase(timer, 'focus')).toBe(false);
  });

  it('is never live when stopped or absent', () => {
    expect(isLivePhase(timerState({ timerType: 'focus' }), 'focus')).toBe(false);
    expect(isLivePhase(null, 'focus')).toBe(false);
  });
});

describe('ringLabel', () => {
  it('reports readiness when stopped', () => {
    expect(ringLabel(timerState(), 'focus')).toBe('READY');
  });

  it('reports pause regardless of phase', () => {
    const timer = timerState({ timerStatus: 'paused', timerType: 'long-break' });
    expect(ringLabel(timer, 'long-break')).toBe('PAUSED');
  });

  it('names the running phase', () => {
    const running = (t: TimerType) => timerState({ timerStatus: 'running', timerType: t });
    expect(ringLabel(running('focus'), 'focus')).toBe('FOCUSING');
    expect(ringLabel(running('short-break'), 'short-break')).toBe('SHORT BREAK');
    expect(ringLabel(running('long-break'), 'long-break')).toBe('LONG BREAK');
  });
});

describe('ctaLabel', () => {
  it('offers to start the upcoming phase by name when stopped', () => {
    expect(ctaLabel(timerState(), 'focus')).toBe('Start Focusing');
    expect(ctaLabel(timerState(), 'short-break')).toBe('Start Short Break');
    expect(ctaLabel(timerState(), 'long-break')).toBe('Start Long Break');
  });

  it('offers pause and resume while a timer exists', () => {
    expect(ctaLabel(timerState({ timerStatus: 'running', timerType: 'focus' }), 'focus')).toBe('Pause');
    expect(ctaLabel(timerState({ timerStatus: 'paused', timerType: 'focus' }), 'focus')).toBe('Resume');
  });
});

describe('subtitle', () => {
  it('counts down to the long break during focus', () => {
    expect(subtitle('focus', 2, 5)).toBe('2 Pomodoros until long break');
  });

  it('uses the singular at one', () => {
    expect(subtitle('focus', 1, 5)).toBe('1 Pomodoro until long break');
  });

  it('reports the day total during breaks', () => {
    expect(subtitle('short-break', 2, 5)).toBe('5 Pomodoros today');
    expect(subtitle('long-break', 2, 1)).toBe('1 Pomodoro today');
  });

  it('falls back to the day total when long breaks are disabled', () => {
    expect(subtitle('focus', 0, 3)).toBe('3 Pomodoros today');
  });

  it('says zero out loud on a fresh day', () => {
    // The completion page hides its session block entirely at zero. The popup
    // subtitle always renders, so this string is reachable every morning --
    // pinned here so a later decision to hide it is a deliberate change.
    expect(subtitle('focus', 0, 0)).toBe('0 Pomodoros today');
    expect(subtitle('short-break', 2, 0)).toBe('0 Pomodoros today');
  });
});
