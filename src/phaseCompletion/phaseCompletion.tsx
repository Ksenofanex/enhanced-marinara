import React from 'react';
import { TimerState, TimerType } from '../background/core/pomodoro-settings';
import { usePomodoroContext } from '../context/PomodoroContext';

function formatPhaseText(type: TimerType): string {
  switch (type) {
    case 'focus':
      return 'Focusing';
    case 'short-break':
      return 'Short Break';
    case 'long-break':
      return 'Long Break';
  }
}

function getNextPhaseToShow(timerInfo: { type: TimerType; sessionsToday: number } | null, currentTimer: TimerState | null): TimerType {
  // If there's a timer active (running or paused), use its type
  if (currentTimer && currentTimer.timerStatus !== 'stopped' && currentTimer.timerType) {
    return currentTimer.timerType;
  }

  // Otherwise use the next phase type
  return timerInfo?.type || 'focus';
}

export default function PhaseCompletion() {
  const { settings, currentTimer, timerInfo } = usePomodoroContext();

  // Show loading state if timerInfo is not available yet.
  //
  // A 3xl "Loading..." heading in the exact spot the phase name lands read as a
  // state rather than a wait, and made the swap feel like a jump. Muted and
  // smaller: present if it lingers, unnoticed if it does not.
  if (!timerInfo) {
    return (
      <div
        aria-busy="true"
        className="bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 min-h-screen pt-[15vh] md:pt-[18vh] lg:pt-[20vh]"
      >
        <div className="flex flex-col items-center">
          <p className="text-base text-gray-500 dark:text-gray-400">Loading…</p>
        </div>
      </div>
    );
  }

  const nextPhaseType = getNextPhaseToShow(timerInfo, currentTimer);
  const isTimerRunning = currentTimer && currentTimer.timerStatus === 'running';
  const isTimerPaused = currentTimer && currentTimer.timerStatus === 'paused';

  const getPhaseText = () => {
    const phaseText = formatPhaseText(nextPhaseType);
    const action = isTimerRunning ? 'Pause' : isTimerPaused ? 'Resume' : 'Start';
    return `${action} ${phaseText}`;
  };

  const handleStartOrPause = () => {
    chrome.runtime.sendMessage({ action: 'toggleTimer' }, response => {
      if (response && 'error' in response) {
        console.error('[PhaseCompletion] toggleTimer failed:', response.error);
      }
    });
  };

  const handleViewHistory = () => {
    chrome.runtime.sendMessage({ action: 'openHistory' }, response => {
      if (response && 'error' in response) {
        console.error('[PhaseCompletion] openHistory failed:', response.error);
      }
    });
  };

  /**
   * One tomato per Pomodoro completed today. Deliberately uncapped.
   *
   * This briefly capped at 16 and summarised the remainder as "+N", which the
   * upstream project never did -- its `renderDots` looped over the full count.
   * The cap made the interface pay you *less* the more you did: a 40-session
   * day collapsed into sixteen tomatoes and a grey "+24", flattening the one
   * moment in this extension that is meant to feel good.
   *
   * The row wraps at eleven per line inside `max-w-md`, so the block grows
   * ~40px per row. Measured against a 610px laptop viewport, the page starts
   * scrolling past four rows (34 sessions) -- an amount of focus that would be
   * remarkable, and scrolling to see the rest of it is a fair trade.
   */
  const renderTomatoes = () =>
    Array.from({ length: timerInfo.sessionsToday }, (_, i) => (
      <img key={i} src="/images/128.png" alt="" className="w-7 h-7" />
    ));

  const getPomodorosUntilLongBreak = () => {
    if (!currentTimer) return 0;
    const interval = settings['long-break'].interval;
    if (interval === 0) return 0; // Long breaks are disabled
    // Use the cycle counter, not daily total
    return interval - (currentTimer.sessionsSinceLastLongBreak % interval);
  };

  const untilLongBreak = getPomodorosUntilLongBreak();

  return (
    <div className="bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 min-h-screen pt-[15vh] md:pt-[18vh] lg:pt-[20vh]">
      <div className="flex flex-col items-center gap-16">
        <div className="text-center">
          <h2 className="text-3xl font-medium mb-2">
            {isTimerRunning ? formatPhaseText(nextPhaseType) : getPhaseText()}
          </h2>
          <div className="w-full h-px bg-gray-200 dark:bg-gray-800 my-4" />
          { currentTimer && (
            <div className="text-gray-600 dark:text-gray-400 text-lg">
              {/* Separated by a middle dot rather than a spaced hyphen: these
                  are two independent facts, not a dash-joined clause. */}
              {nextPhaseType === 'focus' && settings['long-break'].interval > 0 && (
                <span>
                  {untilLongBreak} {untilLongBreak === 1 ? 'Pomodoro' : 'Pomodoros'} until long break
                  {' · '}
                </span>
              )}
              {timerInfo.sessionsToday} {timerInfo.sessionsToday === 1 ? 'Pomodoro' : 'Pomodoros'} today
            </div>
          )}
        </div>

        {/*
          Shades match the rest of the extension: red-700 is the header and the
          focus badge, green-700 is the break badge. This was red-600/green-600,
          a near-miss on both.
        */}
        <button
          onClick={handleStartOrPause}
          className={`px-8 py-3 text-white text-base font-medium rounded-full shadow-lg
            transition-colors focus:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2
            dark:focus-visible:ring-offset-gray-950 active:translate-y-px ${
            nextPhaseType === 'focus'
              ? 'bg-red-700 hover:bg-red-800 focus-visible:ring-red-700/40'
              : 'bg-green-700 hover:bg-green-800 focus-visible:ring-green-700/40'
          }`}
        >
          {getPhaseText()}
        </button>

        <div className="text-center">
          {/* Rendered as a unit: the row and its caption used to keep their
              bottom margins on a day with no sessions yet, leaving 32px of
              empty space above the button. */}
          {timerInfo.sessionsToday > 0 && (
            <>
              <div className="flex flex-wrap justify-center items-center gap-3 mb-4 max-w-md mx-auto">
                {renderTomatoes()}
              </div>
              <div className="text-gray-600 dark:text-gray-400 text-sm mb-4">
                Completed Today
              </div>
            </>
          )}
          <button
            onClick={handleViewHistory}
            className="text-gray-600 dark:text-gray-300 hover:text-gray-800 dark:hover:text-white
              border border-gray-400 dark:border-gray-500 hover:border-gray-600 dark:hover:border-gray-300
              rounded-full px-6 py-1.5 text-sm transition-colors
              focus:outline-none focus-visible:ring-[3px] focus-visible:ring-red-700/30"
          >
            View History
          </button>
        </div>
      </div>
    </div>
  );
} 