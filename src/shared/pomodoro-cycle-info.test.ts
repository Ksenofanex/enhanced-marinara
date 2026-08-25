import { pomodorosUntilLongBreak } from './pomodoro-cycle-info';

describe('pomodorosUntilLongBreak', () => {
  it('counts down across a cycle of four', () => {
    expect(pomodorosUntilLongBreak(0, 4)).toBe(4);
    expect(pomodorosUntilLongBreak(1, 4)).toBe(3);
    expect(pomodorosUntilLongBreak(2, 4)).toBe(2);
    expect(pomodorosUntilLongBreak(3, 4)).toBe(1);
  });

  it('resets to a full cycle once the interval is reached', () => {
    expect(pomodorosUntilLongBreak(4, 4)).toBe(4);
    expect(pomodorosUntilLongBreak(8, 4)).toBe(4);
  });

  it('returns 0 when long breaks are disabled, whatever the session count', () => {
    // Three points rather than one, so the invariant is legible: the session
    // count is irrelevant once the interval is 0, and a reader can tell that
    // was intended rather than an accident of the single case that was picked.
    expect(pomodorosUntilLongBreak(0, 0)).toBe(0);
    expect(pomodorosUntilLongBreak(2, 0)).toBe(0);
    expect(pomodorosUntilLongBreak(99, 0)).toBe(0);
  });

  it('treats a negative interval as disabled rather than dividing by it', () => {
    expect(pomodorosUntilLongBreak(2, -1)).toBe(0);
  });
});
