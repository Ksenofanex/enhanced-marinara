import {
  TimerType,
  TimerState as TimerStateType, // Rename the imported interface
} from './pomodoro-settings';
import { CompletionHandler } from '../managers/completion-handler';
import { BadgeManager } from '../managers/badge-manager';
import { TimerStateStorage } from '../managers/timer-state-storage';
import { ContextMenuManager } from '../managers/context-menu-manager';
import { settingsManager } from '../managers/settings-manager';
import { timerAudioService } from '../services/timer-audio-service';
import { debugLogger } from '../services/debug-logger';
import { localDateKey } from '../../shared/date-utils';
import {
  PHASE_END_ALARM,
  TICK_ALARM,
  PRECISION_WINDOW_MS,
  schedulePhase,
  clearPhaseAlarms,
} from './timer-alarms';
import { calculateRemainingTime, TimerError, validateTimerState } from './timer-utils';
import { nextPhaseType } from './pomodoro-cycle';

/**
 * How long the badge shows a phase's full length before the clock takes over.
 *
 * Only has to exceed a single millisecond to land on the right number; 300ms is
 * long enough to read as a deliberate beat rather than a flicker. See
 * `openPhaseBadge`.
 */
const OPENING_BADGE_REPAINT_MS = 300;

export class PomodoroTimer {
  private currentTimer: TimerStateType;
  private completionHandler: CompletionHandler;
  private badgeManager: BadgeManager;
  private stateStorage: TimerStateStorage;
  private contextMenuManager: ContextMenuManager;

  /** Millisecond-accurate completion for a phase ending imminently. */
  private precisionTimeout?: ReturnType<typeof setTimeout>;

  /**
   * Resolves once persisted state has been loaded.
   *
   * The service worker is torn down whenever it goes idle, so a toolbar click
   * or an alarm can arrive against a freshly-constructed instance that still
   * holds default state. Acting on that default state used to wipe a running
   * timer. Every entry point must await this first.
   */
  public readonly ready: Promise<void>;

  constructor() {
    this.currentTimer = this.createDefaultState();
    this.completionHandler = new CompletionHandler();
    this.badgeManager = new BadgeManager();
    this.stateStorage = new TimerStateStorage();
    this.contextMenuManager = new ContextMenuManager();
    this.ready = this.initialize();
  }

  private createDefaultState(): TimerStateType {
    return {
      version: 1,
      timerStatus: 'stopped',
      timerType: null,
      lastCompletedPhaseType: null,
      endTime: null,
      remainingTime: null,
      initialDurationMinutes: null,
      sessionsSinceLastLongBreak: 0,
      lastSessionDate: '',
      completionReason: 'none',
    };
  }

  private async initialize(): Promise<void> {
    const today = localDateKey();
    try {
      const storedState = await this.stateStorage.loadState();

      if (storedState) {
        await this.updateState(storedState);
      } else {
        await this.updateState({
          ...this.createDefaultState(),
          lastSessionDate: today,
        });
      }

      // The worker may have been asleep across the whole phase. Reconcile
      // against the wall clock rather than trusting in-memory bookkeeping.
      if (this.currentTimer.timerStatus === 'running') {
        await this.reconcileRunningPhase();
      } else {
        await this.rolloverIfNewDay();
        this.clearPrecisionCompletion();
        await clearPhaseAlarms();
        await timerAudioService.stopTimerSound();
      }
    } catch (error) {
      console.error('Error initializing timer:', error);
      await this.updateState({
        ...this.createDefaultState(),
        lastSessionDate: today,
      });
    }
  }

  /**
   * Brings a running phase back in sync with the wall clock after the service
   * worker restarts, completing it if its `endTime` has already passed.
   */
  private async reconcileRunningPhase(): Promise<void> {
    const remaining = calculateRemainingTime(this.currentTimer.endTime);

    if (remaining === null) {
      await debugLogger.log('PomodoroTimer', 'reconcileRunningPhase', 'running state without endTime - stopping');
      // stopInternal, not stop: this runs inside initialize(), and the public
      // stop() awaits `ready` -- the promise initialize() is still resolving.
      await this.stopInternal('manual');
      return;
    }

    if (remaining === 0) {
      await debugLogger.log('PomodoroTimer', 'reconcileRunningPhase', 'phase expired while worker was asleep', {
        endTime: new Date(this.currentTimer.endTime!).toISOString(),
      });
      await this.handleTimerComplete();
      return;
    }

    await debugLogger.log('PomodoroTimer', 'reconcileRunningPhase', 'phase still running', { remaining });
    await this.updateState({ remainingTime: remaining });
    schedulePhase(this.currentTimer.endTime!);
    this.schedulePrecisionCompletion();
    await this.syncTimerSound();
  }

  private async updateState(timerStateUpdates: Partial<TimerStateType>): Promise<void> {
    try {
      const newTimerState = {
        ...this.currentTimer,
        ...timerStateUpdates,
      };

      // Ensure version is never undefined or null
      if (typeof newTimerState.version !== 'number') {
        newTimerState.version = 1;
      }

      // Ensure lastSessionDate is never empty
      if (!newTimerState.lastSessionDate) {
        newTimerState.lastSessionDate = localDateKey();
      }

      if (!validateTimerState(newTimerState)) {
        throw new TimerError('Invalid timer state update');
      }

      this.currentTimer = newTimerState;

      // Persist before notifying, so a teardown mid-notification can't lose it.
      await this.stateStorage.saveState(this.currentTimer);

      this.badgeManager.handleStateChange(this.currentTimer);
      this.completionHandler.handleStateChange(this.currentTimer);
      await this.contextMenuManager.handleStateChange(this.currentTimer);
    } catch (error) {
      console.error('Error updating timer state:', error);
      throw error;
    }
  }

  public async toggleTimerState(): Promise<void> {
    await this.ready;

    await debugLogger.log('PomodoroTimer', 'toggleTimerState', 'called', {
      currentState: {
        timerStatus: this.currentTimer.timerStatus,
        timerType: this.currentTimer.timerType,
        remainingTime: this.currentTimer.remainingTime,
        endTime: this.currentTimer.endTime ? new Date(this.currentTimer.endTime).toISOString() : null,
        sessionsSinceLastLongBreak: this.currentTimer.sessionsSinceLastLongBreak,
      },
    });

    await settingsManager.waitForInitialization();

    // Applied before branching, so resuming a phase left paused overnight also
    // gets a fresh cycle. Previously this ran only in the `stopped` branch,
    // which meant a paused timer carried yesterday's count into today.
    await this.rolloverIfNewDay();

    if (this.isRunning()) {
      await this.pause();
    } else if (this.isPaused()) {
      await this.resume();
    } else {
      await this.start(this.getNextType());
    }
  }

  /** Whether the local calendar day has rolled over since the last session. */
  private isNewDay(): boolean {
    return this.currentTimer.lastSessionDate !== localDateKey();
  }

  public getNextType(): TimerType {
    return nextPhaseType({
      lastCompletedPhaseType: this.currentTimer.lastCompletedPhaseType,
      sessionsSinceLastLongBreak: this.currentTimer.sessionsSinceLastLongBreak,
      longBreakInterval: settingsManager.getLongBreakInterval(),
      isNewDay: this.isNewDay(),
    });
  }

  /**
   * Clears the cycle when the calendar day has rolled over.
   *
   * Resetting the counter alone was not enough: `lastCompletedPhaseType`
   * survived midnight, so an evening focus session left a break owed and the
   * next morning's first click started that break instead of a new focus
   * session.
   *
   * A *paused* phase no longer blocks this. It used to, which meant a timer
   * left paused overnight carried yesterday's cycle count into today and could
   * offer a long break after a couple of sessions. The paused phase itself is
   * untouched -- only the cycle accounting is cleared, so resuming it simply
   * counts as the new day's first session.
   *
   * A phase genuinely *running* across midnight is still left alone; its own
   * completion sets `lastSessionDate` and carries the cycle forward.
   */
  private async rolloverIfNewDay(): Promise<void> {
    if (!this.isNewDay()) return;
    if (this.isRunning()) return;

    await debugLogger.log('PomodoroTimer', 'rolloverIfNewDay', 'new day - clearing cycle', {
      previousDate: this.currentTimer.lastSessionDate,
    });

    await this.updateState({
      sessionsSinceLastLongBreak: 0,
      lastCompletedPhaseType: null,
      lastSessionDate: localDateKey(),
    });
  }

  /**
   * Shows the phase's length on the badge, then hands over to the clock.
   *
   * Two steps on purpose. `updateState` has already painted a clock-derived
   * value, but which one is a coin toss: `endTime` is computed a few statements
   * earlier, so when the storage write settles inside the same millisecond the
   * badge reads "25m", and otherwise "24m". Painting the configured duration
   * makes the opening number certain, and the repaint below always lands on
   * "24m" because 300ms have definitely passed. Start a 25-minute phase and the
   * badge confirms 25, then settles to 24.
   *
   * The tick alarm was meant to be the thing that settled it, but a packed
   * extension will not fire a `when` less than 30 seconds out -- so in the
   * published build the opening number stuck for half a minute. Waiting on that
   * alarm is what kept the bug alive. A plain timer is dependable here where it
   * is not elsewhere: the worker has just handled the click that started the
   * phase, so it is awake, and a fraction of a second is nowhere near the idle
   * budget.
   */
  private openPhaseBadge(): void {
    this.badgeManager.showOpeningPhase(this.currentTimer);

    setTimeout(() => {
      if (this.isRunning()) this.badgeManager.handleStateChange(this.currentTimer);
    }, OPENING_BADGE_REPAINT_MS);
  }

  public async start(timerType: TimerType): Promise<void> {
    await this.ready;
    await settingsManager.waitForInitialization();

    const durationMinutes = settingsManager.getTimerDurationInMinutes(timerType);
    const durationSeconds = durationMinutes * 60;
    const endTime = Date.now() + durationSeconds * 1000;

    await debugLogger.log('PomodoroTimer', 'start', 'STARTING TIMER', {
      type: timerType,
      durationMinutes,
      endTime: new Date(endTime).toISOString(),
    });

    await this.updateState({
      timerStatus: 'running',
      timerType,
      endTime,
      remainingTime: durationSeconds,
      initialDurationMinutes: durationMinutes,
      completionReason: 'none',
    });

    schedulePhase(endTime);
    this.schedulePrecisionCompletion();
    this.openPhaseBadge();
    await this.syncTimerSound();
  }

  /**
   * Stops the timer.
   *
   * Gated on `ready` like every other entry point: reached from the context
   * menu, this could otherwise act on the default state of a service worker
   * that had not finished loading yet. It cleared the alarms and persisted a
   * stopped state, then `initialize()` restored the running state it had read
   * from storage -- leaving a timer whose badge counted down against an alarm
   * that no longer existed.
   */
  public async stop(reason: 'manual' | 'natural' = 'manual'): Promise<void> {
    await this.ready;
    await this.stopInternal(reason);
  }

  /**
   * Stop without the `ready` gate.
   *
   * `initialize()` itself has to be able to stop an unrecoverable phase, and
   * awaiting `ready` from inside the promise that `ready` refers to would
   * deadlock.
   */
  private async stopInternal(reason: 'manual' | 'natural' = 'manual'): Promise<void> {
    await debugLogger.log('PomodoroTimer', 'stop', `${reason.toUpperCase()} STOP called`, {
      currentState: this.currentTimer.timerStatus,
      timerType: this.currentTimer.timerType,
    });

    this.clearPrecisionCompletion();
    await clearPhaseAlarms();
    await timerAudioService.stopTimerSound();

    await this.updateState({
      timerStatus: 'stopped',
      timerType: null,
      endTime: null,
      remainingTime: null,
      initialDurationMinutes: null,
      completionReason: reason,
    });
  }

  public async pause(): Promise<void> {
    await this.ready;
    if (!this.isRunning()) return;

    const remaining = calculateRemainingTime(this.currentTimer.endTime);
    if (remaining === null) {
      await debugLogger.log('PomodoroTimer', 'pause', 'no endTime to pause against - ignoring');
      return;
    }

    this.clearPrecisionCompletion();
    await clearPhaseAlarms();
    await timerAudioService.stopTimerSound();

    await this.updateState({
      timerStatus: 'paused',
      remainingTime: remaining,
    });
  }

  public async resume(): Promise<void> {
    await this.ready;

    // Bail out rather than stopping. An early or spurious resume used to fall
    // into the error path, which called stop() and wiped a perfectly good
    // paused timer -- the "timer disappears on resume" report.
    if (this.isRunning()) return;

    if (!this.currentTimer.remainingTime || !this.currentTimer.timerType) {
      await debugLogger.log('PomodoroTimer', 'resume', 'nothing to resume - ignoring', {
        remainingTime: this.currentTimer.remainingTime,
        timerType: this.currentTimer.timerType,
      });
      return;
    }

    const endTime = Date.now() + this.currentTimer.remainingTime * 1000;

    await this.updateState({
      timerStatus: 'running',
      endTime,
    });

    schedulePhase(endTime);
    this.schedulePrecisionCompletion();
    this.openPhaseBadge();
    await this.syncTimerSound();
  }

  public isRunning(): boolean {
    return this.currentTimer.timerStatus === 'running';
  }

  public isPaused(): boolean {
    return this.currentTimer.timerStatus === 'paused';
  }

  public getCurrentState(): TimerStateType {
    return { ...this.currentTimer };
  }

  public async resetCycle(): Promise<void> {
    await this.ready;
    await this.updateState({
      sessionsSinceLastLongBreak: 0,
      lastCompletedPhaseType: null,
    });
    await this.start('focus');
  }

  /**
   * Entry point for `chrome.alarms.onAlarm`.
   *
   * Both alarms funnel into the same wall-clock reconciliation: the phase-end
   * alarm is simply the case where `endTime` has passed.
   */
  public async handleAlarm(alarmName: string): Promise<void> {
    if (alarmName !== PHASE_END_ALARM && alarmName !== TICK_ALARM) return;

    await this.ready;

    if (!this.isRunning()) {
      // Nothing should be scheduled while stopped or paused.
      this.clearPrecisionCompletion();
      await clearPhaseAlarms();
      return;
    }

    const remaining = calculateRemainingTime(this.currentTimer.endTime);
    if (remaining === null) return;

    if (remaining === 0) {
      await this.handleTimerComplete();
    } else {
      await this.updateState({ remainingTime: remaining });
      // Re-arm on every tick, so the final stretch is timed precisely even
      // though ticks themselves only land twice a minute.
      this.schedulePrecisionCompletion();
    }
  }

  /**
   * Arms a millisecond-accurate completion for a phase that is about to end.
   *
   * Purely an accuracy improvement over the alarm, never a correctness
   * dependency: if the worker is suspended before it fires, the phase-end alarm
   * still completes the phase on the next wake-up.
   */
  private schedulePrecisionCompletion(): void {
    this.clearPrecisionCompletion();

    if (!this.isRunning() || !this.currentTimer.endTime) return;

    const remainingMs = this.currentTimer.endTime - Date.now();
    if (remainingMs <= 0 || remainingMs > PRECISION_WINDOW_MS) return;

    this.precisionTimeout = setTimeout(() => {
      this.precisionTimeout = undefined;
      this.handleAlarm(PHASE_END_ALARM).catch(error =>
        console.error('[PomodoroTimer] Error completing phase:', error)
      );
    }, remainingMs);
  }

  private clearPrecisionCompletion(): void {
    if (this.precisionTimeout) {
      clearTimeout(this.precisionTimeout);
      this.precisionTimeout = undefined;
    }
  }

  /**
   * Starts, restarts, or stops the ticking sound so it matches current state.
   *
   * Called on every transition and on worker wake-up. The offscreen document
   * outlives the service worker, so after a restart the sound may already be
   * playing; the audio service treats a repeat request for the same sound as a
   * no-op.
   */
  private async syncTimerSound(): Promise<void> {
    if (!this.isRunning() || !this.currentTimer.timerType) {
      await timerAudioService.stopTimerSound();
      return;
    }

    await settingsManager.waitForInitialization();
    const timerSettings = settingsManager.getSettings()[this.currentTimer.timerType];

    if (timerSettings?.timerSound) {
      await timerAudioService.startTimerSound(timerSettings.timerSound);
    } else {
      await timerAudioService.stopTimerSound();
    }
  }

  /**
   * The `endTime` whose completion has already been started *in this worker*.
   *
   * A phase has two completion triggers -- the phase-end alarm and the
   * precision `setTimeout` -- and both can be in flight at once. Claiming the
   * `endTime` synchronously, before the first `await`, means the second one
   * returns immediately instead of completing the same phase twice.
   *
   * This only defends against triggers sharing a worker. The cross-restart case
   * is structural and handled in {@link completeAndStop}: an in-memory flag is
   * worthless when the process holding it is the thing that disappears.
   *
   * Never cleared: each phase has its own `endTime`, and once a phase has
   * completed the status check rejects late duplicates anyway.
   */
  private completionStartedFor: number | null = null;

  private async handleTimerComplete(): Promise<void> {
    // Snapshot before stop() clears endTime and timerType.
    const completedState = { ...this.currentTimer };
    const completedPhaseType = completedState.timerType;

    if (!completedPhaseType) return;

    // Claim this phase synchronously, before the first await.
    if (completedState.endTime !== null) {
      if (this.completionStartedFor === completedState.endTime) return;
      this.completionStartedFor = completedState.endTime;
    }

    // The precision timeout is redundant now; stop it racing this call.
    this.clearPrecisionCompletion();

    await debugLogger.log('PomodoroTimer', 'handleTimerComplete', 'phase completed', {
      type: completedPhaseType,
      initialDurationMinutes: completedState.initialDurationMinutes,
    });

    await this.completeAndStop(completedPhaseType);

    // Awaited so the worker stays alive until the session is durably recorded
    // and the notification has been raised.
    await this.completionHandler.handlePhaseCompletion(completedState);
  }

  /**
   * Counts the finished phase and stops the timer in a single persisted write.
   *
   * This was two writes -- increment the cycle counter, then flip the status to
   * 'stopped' -- and the gap between them was a durable, observable state:
   * counter already advanced, phase still marked 'running' with an `endTime` in
   * the past. MV3 tears the worker down aggressively right after an alarm wake,
   * and both writes carry badge and context-menu side effects, so dying in that
   * gap was entirely reachable.
   *
   * The next wake then found a 'running' phase past its `endTime`, and
   * `reconcileRunningPhase` correctly completed it -- again. The history write
   * deduplicated on `phaseEndTime`, being persisted; the counter did not,
   * because its guard lived in worker memory that had just been discarded. One
   * session recorded, two increments: a long break offered after three
   * Pomodoros.
   *
   * Collapsing both into one `updateState` removes the intermediate state
   * rather than guarding it. Either the phase is counted and stopped together,
   * or neither happened and the next wake completes it cleanly.
   *
   * Ordering note: the counter must land before `handlePhaseCompletion`, since
   * `notifyTimerComplete` reads `sessionsSinceLastLongBreak` to decide between
   * "Take a Short Break" and "Take a Long Break".
   */
  private async completeAndStop(phaseType: TimerType): Promise<void> {
    await debugLogger.log('PomodoroTimer', 'completeAndStop', 'NATURAL STOP', {
      currentState: this.currentTimer.timerStatus,
      timerType: this.currentTimer.timerType,
    });

    this.clearPrecisionCompletion();
    await clearPhaseAlarms();
    await timerAudioService.stopTimerSound();

    const updates: Partial<TimerStateType> = {
      lastCompletedPhaseType: phaseType,
      lastSessionDate: localDateKey(),
      timerStatus: 'stopped',
      timerType: null,
      endTime: null,
      remainingTime: null,
      initialDurationMinutes: null,
      completionReason: 'natural',
    };

    if (phaseType === 'focus') {
      updates.sessionsSinceLastLongBreak = this.currentTimer.sessionsSinceLastLongBreak + 1;
    } else if (phaseType === 'long-break') {
      updates.sessionsSinceLastLongBreak = 0;
    }

    await this.updateState(updates);
  }
}

// Create and export singleton instance
const pomodoroTimer = new PomodoroTimer();
export default pomodoroTimer;
