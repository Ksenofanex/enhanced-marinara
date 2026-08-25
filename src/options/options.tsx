import React, { useEffect, useState, Suspense } from "react";
import { Routes, Route, Navigate } from 'react-router';
import { PomodoroHistory, PomodoroStats, getHistoricalStats } from "../background/core/pomodoro-history";
import Header from "./Header";
import Settings from "./Settings";
import { PomodoroProvider } from '../context/PomodoroContext';

/**
 * The charts are loaded only when the history route is.
 *
 * recharts, tippy, date-fns, lodash and d3 are reachable from nowhere but this
 * subtree, yet `/` redirects to settings -- so opening the options page from
 * the context menu used to parse and execute all of them to render a column of
 * duration inputs. Splitting here moves roughly four fifths of the page's
 * JavaScript behind the click that actually needs it.
 *
 * The chunk is fetched from the extension's own origin, which the default
 * Manifest V3 page CSP (`script-src 'self'`) permits without a manifest change.
 */
const History = React.lazy(() => import(/* webpackChunkName: "history" */ './History'));

const Options = () => {
  const [pomodoroHistory, setPomodoroHistory] = useState<PomodoroHistory | null>(null);
  const [historicalStats, setHistoricalStats] = useState<PomodoroStats | null>(null);

  const refreshHistoryData = async () => {
    // Get pomodoro history
    chrome.storage.local.get('pomodoroHistory', (result: Record<string, any>) => {
      if (result.pomodoroHistory) {
        setPomodoroHistory(result.pomodoroHistory);
      }
    });

    // Get historical stats
    const stats = await getHistoricalStats();
    setHistoricalStats(stats);
  };

  useEffect(() => {
    // Initial load
    refreshHistoryData();

    // Listen for storage changes (when history is updated)
    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (changes.pomodoroHistory) {
        refreshHistoryData();
      }
    };

    // Add storage listener
    chrome.storage.onChanged.addListener(handleStorageChange);

    // Cleanup
    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, []);

  return (
    <PomodoroProvider>
      <div>
        <Header />
        <div className="p-8">
          {/* The fallback is deliberately empty rather than a spinner: the chunk
              comes off local disk in a couple of milliseconds, and a spinner
              that flashes for one frame reads as a glitch, not as progress. */}
          <Suspense fallback={<div className="max-w-2xl mx-auto" />}>
            <Routes>
              {/* `Settings` is the component's name; the route and the tab are
                  "options", matching the popup and the browser's own menu. */}
              <Route path="options" element={<Settings />} />
              <Route
                path="history"
                element={<History pomodoroHistory={pomodoroHistory} historicalStats={historicalStats} />}
              />
              <Route path="/" element={<Navigate to="options" replace />} />
              {/* Anything else (including the removed feedback/debug routes) */}
              <Route path="*" element={<Navigate to="options" replace />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </PomodoroProvider>
  );
};

export default Options;