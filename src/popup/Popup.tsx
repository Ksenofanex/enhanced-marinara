import React, { useState } from 'react';
import { TimerType, TIMER_TYPES } from '../background/core/pomodoro-settings';
import { usePomodoroContext } from '../context/PomodoroContext';
import { pomodorosUntilLongBreak } from '../shared/pomodoro-cycle-info';
import { useCountdown } from './use-countdown';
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

const PHASE_LABELS: Record<TimerType, string> = {
  focus: 'Focus',
  'short-break': 'Short break',
  'long-break': 'Long break'
};

function send(message: object): void {
  chrome.runtime.sendMessage(message, () => {
    if (chrome.runtime.lastError) {
      console.error('[Popup] message failed:', chrome.runtime.lastError.message);
    }
  });
}

export default function Popup() {
  const { settings, currentTimer, timerInfo } = usePomodoroContext();

  useCountdown(currentTimer?.timerStatus);

  const status = currentTimer?.timerStatus ?? 'stopped';
  const isStopped = status === 'stopped';

  /*
   * Which phase the tabs are showing.
   *
   * `null` means "follow the timer" -- the phase running now, or the one the
   * cycle owes next when stopped. Picking a tab pins it, and pinning is the
   * *only* thing a tab does: selecting never starts, stops or discards
   * anything. The button below is the sole control that acts.
   */
  const [pinned, setPinned] = useState<TimerType | null>(null);
  const followedPhase = displayPhase(currentTimer, timerInfo?.type ?? 'focus');
  const phase = pinned ?? followedPhase;
  const isBreak = phase !== 'focus';

  /*
   * Live only when the tab you are looking at is the phase actually running.
   * Select a different one and the ring shows that phase sitting at its full
   * duration while the real timer carries on untouched -- the running phase
   * keeps a dot on its tab so it is still findable.
   */
  const isLive = isLivePhase(currentTimer, phase);
  const liveTimer = isLive ? currentTimer : null;

  const totalSeconds = settings[phase].duration * 60;
  const remaining = isLive
    ? remainingSeconds(currentTimer, phase, settings)
    : totalSeconds;
  const sessionsToday = timerInfo?.sessionsToday ?? 0;
  const clock = formatClock(remaining);

  const untilLongBreak = currentTimer
    ? pomodorosUntilLongBreak(
        currentTimer.sessionsSinceLastLongBreak,
        settings['long-break'].interval
      )
    : 0;

  // Anything not live draws a full ring at the phase duration, so it reads as a
  // phase waiting to start rather than one already spent.
  const dashArray = isLive
    ? arcDashArray(remaining, totalSeconds)
    : `${RING_CIRCUMFERENCE.toFixed(2)} ${RING_CIRCUMFERENCE.toFixed(2)}`;

  const arcColor = !isLive
    ? isBreak
      ? 'var(--arc-idle-break)'
      : 'var(--arc-idle)'
    : status === 'paused'
      ? 'var(--arc-pause)'
      : isBreak
        ? 'var(--arc-break)'
        : 'var(--arc)';

  const arcGlow =
    isLive && status === 'running'
      ? isBreak
        ? 'var(--arc-glow-break)'
        : 'var(--arc-glow)'
      : 'none';

  const pip = pipSize(sessionsToday);

  return (
    <div className="popup-root">
      <div className="popup-phases" role="tablist" aria-label="Timer phase">
        {TIMER_TYPES.map(type => (
          <button
            key={type}
            role="tab"
            className="popup-phase"
            aria-selected={type === phase}
            // Never disabled, and never starts anything. Selecting a tab only
            // changes what you are looking at.
            onClick={() => setPinned(type)}
          >
            {PHASE_LABELS[type]}
            {/* Marks the phase actually running, so a session stays findable
                while you look at another tab. */}
            {!isStopped && currentTimer?.timerType === type && (
              <span
                className={`popup-phase-dot${type !== 'focus' ? ' popup-phase-dot--break' : ''}`}
                aria-label="running"
              />
            )}
          </button>
        ))}
      </div>

      <div className="popup-ring">
        <svg width="168" height="168" viewBox="0 0 168 168" aria-hidden="true">
          <circle
            cx="84" cy="84" r="70" fill="none"
            stroke="var(--ring-track)" strokeWidth="9"
          />
          <circle
            cx="84" cy="84" r="70" fill="none"
            stroke={arcColor} strokeWidth="9" strokeLinecap="round"
            strokeDasharray={dashArray}
            transform="rotate(-90 84 84)"
            style={{ filter: arcGlow }}
          />
          {/*
            Digits shrink past five characters. Settings permit a phase up to
            1440 minutes, which renders "1440:00" -- seven characters that
            overflow the ring at the normal size.
          */}
          <text
            className="popup-clock" x="84" y="82" textAnchor="middle"
            fontSize={clock.length > 5 ? 30 : 38} fontWeight="700"
            fill={isLive && status === 'paused' ? 'var(--ink-mute)' : 'var(--ink)'}
          >
            {clock}
          </text>
          <text
            x="84" y="105" textAnchor="middle" fontSize="11.5"
            fill={isLive && status === 'running' ? 'var(--ink-mute)' : 'var(--ink-dim)'}
            letterSpacing="1.4"
          >
            {ringLabel(liveTimer, phase)}
          </text>
        </svg>
      </div>

      {/* The ring is aria-hidden, so the countdown is exposed as text here. */}
      <p className="sr-only" role="status">
        {clock} remaining, {ringLabel(liveTimer, phase).toLowerCase()}
      </p>

      <div className="popup-rule" />
      <p className="popup-sub">{subtitle(phase, untilLongBreak, sessionsToday)}</p>

      {/*
        The only control that acts. On the live phase it pauses or resumes; on
        any other tab it starts that phase by name, rather than `toggleTimer`,
        which would start whatever the cycle owes and ignore your selection.
      */}
      <button
        className={`popup-cta${isBreak ? ' popup-cta--break' : ''}`}
        onClick={() =>
          send(isLive ? { action: 'toggleTimer' } : { action: 'startPhase', type: phase })
        }
      >
        {ctaLabel(liveTimer, phase)}
      </button>

      {/*
        Dropped entirely at zero rather than reserved.

        Holding the space keeps the height constant, but it leaves ~87px of
        nothing under the button before your first Pomodoro of the day -- which
        reads as a broken layout far more often than the one-time growth on
        completing a session reads as a glitch. The popup is short on a fresh
        day and returns to its full height once there is something to show.
      */}
      {sessionsToday > 0 && (
        <>
          <div className="popup-pips">
            {Array.from({ length: sessionsToday }, (_, i) => (
              <img
                key={i}
                src="/images/128.png"
                alt=""
                style={{ width: pip, height: pip }}
              />
            ))}
          </div>
          <p className="popup-caption">Completed Today</p>
        </>
      )}

      {/* Without the pip block above, the footer would sit 15px under the
          button; this restores a comparable gap without adding any when the
          pips are present. */}
      <div className={`popup-foot${sessionsToday === 0 ? ' popup-foot--bare' : ''}`}>
        {!isStopped && (
          <button className="popup-link" onClick={() => send({ action: 'stopTimer' })}>
            {/* Filled, not outlined. An empty square reads as a checkbox; the
                stop control on every media transport is a solid block. */}
            <svg className="popup-icon popup-icon--filled" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="6" y="6" width="12" height="12" rx="2.5" />
            </svg>
            Stop
          </button>
        )}
        {/*
          "Options" to match the entry the browser adds to this extension's
          context menu, which cannot be renamed. The page's own nav still says
          "Settings" -- that is a tab inside this page, not the page itself.

          Goes through `openOptions` rather than the browser's equivalent
          because that one only focuses an open options tab without navigating
          it, so it looks dead when the History route is showing.
        */}
        <button className="popup-link" onClick={() => send({ action: 'openOptions' })}>
          <svg className="popup-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="3.2" />
            <path d="M12 2.5v2.6M12 18.9v2.6M21.5 12h-2.6M5.1 12H2.5M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8M18.7 18.7l-1.8-1.8M7.1 7.1L5.3 5.3" />
          </svg>
          Options
        </button>
        <button className="popup-link" onClick={() => send({ action: 'openHistory' })}>
          <svg className="popup-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
          </svg>
          History
        </button>
      </div>
    </div>
  );
}
