import { nextPhaseType, CycleState } from './pomodoro-cycle';

const base: CycleState = {
  lastCompletedPhaseType: null,
  sessionsSinceLastLongBreak: 0,
  longBreakInterval: 4,
  isNewDay: false,
};

describe('nextPhaseType', () => {
  it('starts a fresh cycle with focus', () => {
    expect(nextPhaseType(base)).toBe('focus');
  });

  it('offers a short break after focus', () => {
    expect(nextPhaseType({ ...base, lastCompletedPhaseType: 'focus', sessionsSinceLastLongBreak: 1 }))
      .toBe('short-break');
  });

  it('offers a long break once the interval is reached', () => {
    expect(nextPhaseType({ ...base, lastCompletedPhaseType: 'focus', sessionsSinceLastLongBreak: 4 }))
      .toBe('long-break');
  });

  it('returns to focus after either kind of break', () => {
    expect(nextPhaseType({ ...base, lastCompletedPhaseType: 'short-break' })).toBe('focus');
    expect(nextPhaseType({ ...base, lastCompletedPhaseType: 'long-break', sessionsSinceLastLongBreak: 4 }))
      .toBe('focus');
  });

  it('never offers a long break when the interval is zero', () => {
    expect(nextPhaseType({
      ...base,
      lastCompletedPhaseType: 'focus',
      sessionsSinceLastLongBreak: 99,
      longBreakInterval: 0,
    })).toBe('short-break');
  });

  describe('day rollover', () => {
    /**
     * The reported bug: finish a focus session in the evening, come back the
     * next morning, click the toolbar icon, and it started the short break that
     * was owed from yesterday instead of a new focus session.
     */
    it('starts with focus on a new day even though a break was owed', () => {
      expect(nextPhaseType({
        ...base,
        lastCompletedPhaseType: 'focus',
        sessionsSinceLastLongBreak: 2,
        isNewDay: true,
      })).toBe('focus');
    });

    it('starts with focus on a new day even when a long break was owed', () => {
      expect(nextPhaseType({
        ...base,
        lastCompletedPhaseType: 'focus',
        sessionsSinceLastLongBreak: 4,
        isNewDay: true,
      })).toBe('focus');
    });

    it('starts with focus on a new day after a break', () => {
      expect(nextPhaseType({ ...base, lastCompletedPhaseType: 'short-break', isNewDay: true }))
        .toBe('focus');
    });

    it('leaves the same-day cycle untouched', () => {
      const owed: CycleState = {
        ...base,
        lastCompletedPhaseType: 'focus',
        sessionsSinceLastLongBreak: 2,
      };
      expect(nextPhaseType(owed)).toBe('short-break');
      expect(nextPhaseType({ ...owed, isNewDay: true })).toBe('focus');
    });
  });
});
