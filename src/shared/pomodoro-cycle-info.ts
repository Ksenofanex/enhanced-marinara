/**
 * How many Pomodoros remain before the next long break.
 *
 * Driven by the cycle counter, not the daily total: the two diverge as soon as
 * a long break is taken or the day rolls over.
 *
 * Returns 0 when long breaks are disabled, meaning "say nothing about long
 * breaks". Note the completion page does not read that sentinel -- it gates on
 * `settings['long-break'].interval > 0` separately -- so 0 is a safe default
 * there rather than a signal. The popup's subtitle does read it.
 *
 * Extracted from phaseCompletion.tsx so the popup can use the same arithmetic
 * rather than keeping a second copy that can drift.
 */
export function pomodorosUntilLongBreak(
  sessionsSinceLastLongBreak: number,
  interval: number
): number {
  if (interval <= 0) return 0;
  return interval - (sessionsSinceLastLongBreak % interval);
}
