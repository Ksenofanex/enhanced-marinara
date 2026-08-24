import { Mutex, withMutex } from '../ui/mutex';
import { PomodoroHistoryStorage } from '../managers/history-storage';
import { HistoryUtils } from '../utils/history-utils';
import { debugLogger } from '../services/debug-logger';
import {
  toEpochMinutes,
  localDateKey,
  sessionDayKey,
  sessionLocalTime,
  startOfLocalWeek,
  startOfLocalMonth,
  formatTimezoneOffset,
} from '../../shared/date-utils';

export interface CountedValue<T> {
  value: T;
  count: number;
}

/**
 * One completed focus session, with everything needed to place it on a
 * calendar already resolved. Produced by `HistoryUtils.decodeHistory`.
 */
export interface CompletedSession {
  /** Epoch minutes at which the session completed. */
  timestamp: number;
  /** Focus duration in minutes. */
  duration: number;
  /** `getTimezoneOffset()` captured at completion time. */
  tzOffset: number;
}

export interface PomodoroStats {
  daily: number;    // Sessions completed today
  weekly: number;   // Sessions completed this week
  monthly: number;  // Sessions completed this month
  dailyAvg: number;   // Average sessions per day across all history
  weeklyAvg: number;  // Average sessions per week across all history
  monthlyAvg: number; // Average sessions per month across all history
}

export interface PomodoroHistory {
  completion_timestamps: number[];  // Unix timestamps in minutes
  durations: CountedValue<number>[];  // Durations in minutes with count
  timezones: CountedValue<number>[];  // Timezone offset in minutes from UTC with count
  version: number;
}

export interface ImportData {
  durations: number[];  // Array of pairs [count1, value1, count2, value2, ...]
  pomodoros: number[];
  timezones: number[];  // Array of pairs [count1, value1, count2, value2, ...]
  version: number;
}

export interface CsvRow {
  isoDate: string;
  dateStr: string;
  timeStr: string;
  timestamp: number;
  timezoneOffset: number;
  duration: number;
}

// Create singleton instances
const historyMutex = new Mutex();
const historyStorage = new PomodoroHistoryStorage();

/**
 * Creates empty stats object with all counters initialized to zero
 */
const createEmptyStats = (): PomodoroStats => ({
  daily: 0,
  weekly: 0,
  monthly: 0,
  dailyAvg: 0,
  weeklyAvg: 0,
  monthlyAvg: 0
});

/**
 * Counts sessions falling into today, this week, and this month.
 *
 * Comparison happens on `YYYY-MM-DD` day keys rather than on raw timestamps.
 * Those keys sort lexicographically in calendar order, which sidesteps the
 * whole class of bug this function used to have: the previous version compared
 * only `getMonth()`, with no year, so a session from March 2024 counted toward
 * "this month" in March 2026.
 */
export function computeStats(sessions: CompletedSession[], now: Date = new Date()): PomodoroStats {
  const stats = createEmptyStats();
  if (sessions.length === 0) return stats;

  const todayKey = localDateKey(now);
  const weekStartKey = localDateKey(startOfLocalWeek(now));
  const monthStartKey = localDateKey(startOfLocalMonth(now));

  for (const session of sessions) {
    const dayKey = sessionDayKey(session.timestamp, session.tzOffset);

    // Guard the upper bound too, so a clock skew that parks a session in the
    // future can't inflate the running totals.
    if (dayKey > todayKey) continue;

    if (dayKey === todayKey) stats.daily++;
    if (dayKey >= weekStartKey) stats.weekly++;
    if (dayKey >= monthStartKey) stats.monthly++;
  }

  const oldest = sessions.reduce((min, s) => Math.min(min, s.timestamp), sessions[0].timestamp);
  const elapsedMs = Math.max(now.getTime() - oldest * 60000, 0);
  const dayCount = Math.max(elapsedMs / (1000 * 60 * 60 * 24), 1);

  stats.dailyAvg = sessions.length / dayCount;
  stats.weeklyAvg = sessions.length / Math.max(dayCount / 7, 1);
  stats.monthlyAvg = sessions.length / Math.max(dayCount / (365.25 / 12), 1);

  return stats;
}

/**
 * Get historical stats for completed pomodoros
 */
export async function getHistoricalStats(): Promise<PomodoroStats> {
  return await withMutex(historyMutex, async () => {
    const history = await historyStorage.loadHistory();
    return computeStats(HistoryUtils.decodeHistory(history));
  });
}

/**
 * Records a completed focus session.
 *
 * @param duration      Focus length in minutes.
 * @param completedAt   When the phase actually ended. Defaults to now, but the
 *                      caller passes the phase's `endTime` so a session
 *                      discovered late (service worker asleep) is still filed
 *                      under the minute -- and calendar day -- it belongs to.
 * @param phaseEndTime  Idempotency key. Replaying the same phase end is
 *                      ignored, which is what makes it safe for the completion
 *                      path to run more than once.
 */
export async function addCompletedSession(
  duration: number,
  completedAt: Date = new Date(),
  phaseEndTime?: number
): Promise<void> {
  await withMutex(historyMutex, async () => {
    // Identity comes from which phase ended, not from the wall clock. Keying on
    // a minute-resolution timestamp -- as this used to -- silently discarded
    // genuine sessions that happened to land in the same minute.
    if (phaseEndTime !== undefined) {
      const lastRecorded = await historyStorage.getLastRecordedPhaseEnd();
      if (lastRecorded === phaseEndTime) {
        await debugLogger.log('PomodoroHistory', 'addCompletedSession', 'phase already recorded - skipping', {
          phaseEndTime
        });
        return;
      }
    }

    const history = await historyStorage.loadHistory();
    const newTimestamp = toEpochMinutes(completedAt);

    history.completion_timestamps.push(newTimestamp);
    HistoryUtils.updateCountedValues(history.durations, duration);
    // Offset is read off the completion Date, so a session recorded across a
    // DST boundary gets the offset that was in force at the time.
    HistoryUtils.updateCountedValues(history.timezones, completedAt.getTimezoneOffset());

    await historyStorage.saveHistory(history);

    if (phaseEndTime !== undefined) {
      await historyStorage.setLastRecordedPhaseEnd(phaseEndTime);
    }

    await debugLogger.log('PomodoroHistory', 'addCompletedSession', 'session recorded', {
      timestamp: newTimestamp,
      dayKey: sessionDayKey(newTimestamp, completedAt.getTimezoneOffset()),
      duration,
      totalSessions: history.completion_timestamps.length
    });
  });
}

export async function getSessionHistory(): Promise<PomodoroHistory> {
  return await historyStorage.loadHistory();
}

export async function clearSessionHistory(): Promise<void> {
  await historyStorage.clearHistory();
}

/**
 * Remove duplicate timestamps from history and adjust duration counts accordingly
 */
export async function deduplicateHistory(): Promise<{ removed: number }> {
  return await withMutex(historyMutex, async () => {
    const history = await historyStorage.loadHistory();
    const originalCount = history.completion_timestamps.length;

    if (originalCount === 0) {
      return { removed: 0 };
    }

    // Decode first, so the duration and timezone runs are carried along with
    // their sessions. The previous version dropped timestamps but left both
    // encoded arrays untouched, which permanently misaligned every later read.
    const sessions = HistoryUtils.decodeHistory(history);
    const seen = new Set<number>();
    const deduped = sessions.filter(session => {
      if (seen.has(session.timestamp)) return false;
      seen.add(session.timestamp);
      return true;
    });

    const duplicatesCount = originalCount - deduped.length;

    if (duplicatesCount > 0) {
      await debugLogger.log('PomodoroHistory', 'deduplicateHistory', 'removing duplicate timestamps', {
        duplicatesCount
      });
      await historyStorage.saveHistory(HistoryUtils.encodeHistory(deduped, history.version));
    }

    return { removed: duplicatesCount };
  });
}

/**
 * Merges imported history data with existing history
 */
export async function mergeHistory(importedData: ImportData): Promise<void> {
  await withMutex(historyMutex, async () => {
    const currentHistory = await historyStorage.loadHistory();

    // Convert imported pairs to CountedValue arrays
    const importedDurations: CountedValue<number>[] = [];
    const importedTimezones: CountedValue<number>[] = [];
    
    for (let i = 0; i < importedData.durations.length; i += 2) {
      importedDurations.push({
        count: importedData.durations[i],
        value: importedData.durations[i + 1]
      });
    }
    
    for (let i = 0; i < importedData.timezones.length; i += 2) {
      importedTimezones.push({
        count: importedData.timezones[i],
        value: importedData.timezones[i + 1]
      });
    }

    const mergedTimestamps = [...currentHistory.completion_timestamps];
    const mergedDurations = [...currentHistory.durations];
    const mergedTimezones = [...currentHistory.timezones];
    let addedCount = 0;

    const durationAdjustments = new Map<number, number>();
    const timezoneAdjustments = new Map<number, number>();

    for (let i = 0; i < importedData.pomodoros.length; i++) {
      const timestamp = importedData.pomodoros[i];
      const insertIndex = HistoryUtils.binarySearch(mergedTimestamps, timestamp);
      
      if (mergedTimestamps[insertIndex] === timestamp) {
        continue;
      }

      mergedTimestamps.splice(insertIndex, 0, timestamp);
      addedCount++;

      let durationSum = 0;
      let durationValue = 0;
      for (let j = 0; j < importedDurations.length; j++) {
        durationSum += importedDurations[j].count;
        if (i < durationSum) {
          durationValue = importedDurations[j].value;
          durationAdjustments.set(
            durationValue, 
            (durationAdjustments.get(durationValue) || 0) + 1
          );
          break;
        }
      }

      let timezoneSum = 0;
      let timezoneValue = 0;
      for (let j = 0; j < importedTimezones.length; j++) {
        timezoneSum += importedTimezones[j].count;
        if (i < timezoneSum) {
          timezoneValue = importedTimezones[j].value;
          timezoneAdjustments.set(
            timezoneValue, 
            (timezoneAdjustments.get(timezoneValue) || 0) + 1
          );
          break;
        }
      }
    }

    if (addedCount > 0) {
      // Adjust duration counts
      for (const [value, countToAdd] of durationAdjustments) {
        let found = false;
        for (let i = 0; i < mergedDurations.length; i++) {
          if (mergedDurations[i].value === value) {
            mergedDurations[i].count += countToAdd;
            found = true;
            break;
          }
        }
        if (!found) {
          mergedDurations.push({ value, count: countToAdd });
        }
      }

      // Adjust timezone counts
      for (const [value, countToAdd] of timezoneAdjustments) {
        let found = false;
        for (let i = 0; i < mergedTimezones.length; i++) {
          if (mergedTimezones[i].value === value) {
            mergedTimezones[i].count += countToAdd;
            found = true;
            break;
          }
        }
        if (!found) {
          mergedTimezones.push({ value, count: countToAdd });
        }
      }

      const mergedHistory: PomodoroHistory = {
        completion_timestamps: mergedTimestamps,
        durations: mergedDurations,
        timezones: mergedTimezones,
        version: Math.max(currentHistory.version, importedData.version)
      };

      await historyStorage.saveHistory(mergedHistory);
    }
  });
}

/**
 * Creates export data from history in the format needed for JSON export
 */
export function createExportData(history: PomodoroHistory): ImportData {
  const durations: number[] = [];
  history.durations.forEach(d => {
    durations.push(d.count, d.value);
  });

  const timezones: number[] = [];
  history.timezones.forEach(t => {
    timezones.push(t.count, t.value);
  });

  return {
    durations,
    pomodoros: history.completion_timestamps,
    timezones,
    version: history.version
  };
}

/**
 * Creates CSV data from history
 */
export function createCsvData(history: PomodoroHistory): CsvRow[] {
  return HistoryUtils.decodeHistory(history).map(({ timestamp, duration, tzOffset }) => {
    // Date and time are both rendered in the session's own local time. The
    // previous version mixed a UTC date with a local time in the same row.
    const dateStr = sessionDayKey(timestamp, tzOffset);
    const timeStr = sessionLocalTime(timestamp, tzOffset);

    return {
      isoDate: `${dateStr}T${timeStr}${formatTimezoneOffset(tzOffset)}`,
      dateStr,
      timeStr,
      timestamp: timestamp * 60,
      timezoneOffset: tzOffset,
      duration: duration * 60,
    };
  });
}

/**
 * Counts sessions per calendar day, keyed by the epoch-milliseconds of local
 * midnight so the heatmap can index by date.
 *
 * Single pass over the sessions rather than the old day-by-day rescan of the
 * entire history, which was O(days x sessions) and grew unusable over a year.
 */
export function getDailyGroups(history: PomodoroHistory, since: Date): Record<number, number> {
  const daily: Record<number, number> = {};
  const sinceKey = localDateKey(since);
  const todayKey = localDateKey();

  for (const session of HistoryUtils.decodeHistory(history)) {
    const dayKey = sessionDayKey(session.timestamp, session.tzOffset);
    if (dayKey < sinceKey || dayKey > todayKey) continue;

    const [year, month, day] = dayKey.split('-').map(Number);
    const localMidnight = new Date(year, month - 1, day).getTime();
    daily[localMidnight] = (daily[localMidnight] ?? 0) + 1;
  }

  return daily;
}

/**
 * Counts sessions by local day of week, index 0 = Sunday.
 */
export function getWeekdayDistribution(history: PomodoroHistory): number[] {
  const weekdays = new Array(7).fill(0);

  for (const session of HistoryUtils.decodeHistory(history)) {
    const [year, month, day] = sessionDayKey(session.timestamp, session.tzOffset).split('-').map(Number);
    weekdays[new Date(year, month - 1, day).getDay()]++;
  }

  return weekdays;
} 