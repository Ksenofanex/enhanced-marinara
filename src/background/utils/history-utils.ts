import { PomodoroHistory, CountedValue, CompletedSession } from '../core/pomodoro-history';
import { toEpochMinutes } from '../../shared/date-utils';

export class HistoryUtils {
  /**
   * Converts a Date object to a Unix timestamp in minutes.
   *
   * @deprecated Prefer `toEpochMinutes` from shared/date-utils.
   */
  static dateToTimestamp(date: Date): number {
    return toEpochMinutes(date);
  }

  /**
   * Appends a value to a run-length-encoded array, extending the trailing run
   * when the value repeats.
   */
  static updateCountedValues<T>(array: CountedValue<T>[], newValue: T): CountedValue<T>[] {
    if (array.length === 0 || array[array.length - 1].value !== newValue) {
      array.push({ value: newValue, count: 1 });
    } else {
      array[array.length - 1].count++;
    }
    return array;
  }

  /**
   * Expands a run-length-encoded array into one entry per session.
   *
   * The encoded arrays are positional: the Nth expanded entry describes the Nth
   * completion timestamp.
   */
  static expandCountedValues<T>(array: CountedValue<T>[]): T[] {
    const expanded: T[] = [];
    for (const { value, count } of array) {
      for (let i = 0; i < count; i++) {
        expanded.push(value);
      }
    }
    return expanded;
  }

  /** Re-encodes a flat list back into run-length form. */
  static encodeCountedValues<T>(values: T[]): CountedValue<T>[] {
    const encoded: CountedValue<T>[] = [];
    for (const value of values) {
      HistoryUtils.updateCountedValues(encoded, value);
    }
    return encoded;
  }

  /**
   * Decodes stored history into one self-contained record per session.
   *
   * Every consumer previously re-derived the timestamp/duration/timezone
   * alignment itself, and each did it slightly differently -- one scanned with
   * `findIndex` inside a loop (quadratic), another walked the duration runs
   * backwards, a third looked the offset up and then ignored it. Decoding once,
   * here, is what makes the rest of the history code boring.
   *
   * Encoded runs can fall short of the timestamp count if earlier versions
   * wrote them inconsistently, so trailing entries fall back to the last known
   * value rather than producing `undefined`.
   */
  static decodeHistory(history: PomodoroHistory): CompletedSession[] {
    const durations = HistoryUtils.expandCountedValues(history.durations);
    const timezones = HistoryUtils.expandCountedValues(history.timezones);
    const fallbackDuration = durations[durations.length - 1] ?? 0;
    const fallbackTimezone = timezones[timezones.length - 1] ?? new Date().getTimezoneOffset();

    return history.completion_timestamps.map((timestamp, index) => ({
      timestamp,
      duration: durations[index] ?? fallbackDuration,
      tzOffset: timezones[index] ?? fallbackTimezone,
    }));
  }

  /** Re-encodes decoded sessions back into the on-disk format. */
  static encodeHistory(sessions: CompletedSession[], version: number): PomodoroHistory {
    return {
      completion_timestamps: sessions.map(s => s.timestamp),
      durations: HistoryUtils.encodeCountedValues(sessions.map(s => s.duration)),
      timezones: HistoryUtils.encodeCountedValues(sessions.map(s => s.tzOffset)),
      version,
    };
  }

  /**
   * Binary search to find insertion point
   */
  static binarySearch(arr: number[], min: number, lo: number = 0, hi: number = arr.length - 1): number {
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (arr[mid] >= min) {
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }
    return Math.min(lo, arr.length);
  }
}
