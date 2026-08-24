import React from 'react';
import { PomodoroHistory } from "../background/core/pomodoro-history";
import DailyDistribution from './DailyDistribution';
import WeeklyDistribution from './WeeklyDistribution';
import Heatmap from './Heatmap';
import { HistoryProps } from './interfaces';
import HistoryExportImport from './HistoryExportImport';
import { RAMPS, RampName, useStatsRamp } from './stats-ramp';

const History: React.FC<HistoryProps> = ({ pomodoroHistory, historicalStats }) => {
  // Owned at page level: the accent applies to the summary numbers, both
  // distributions and the heatmap, so it cannot live inside any one of them.
  const [ramp, selectRamp] = useStatsRamp();

  // Every recorded completion counts. This used to collapse duplicate
  // timestamps, which made Total disagree with the Today/Week/Month counters
  // whenever two sessions finished in the same minute.
  const getTotalSessions = (history: PomodoroHistory | null): number => {
    return history?.completion_timestamps?.length ?? 0;
  };

  // Get current month name
  const getCurrentMonth = (): string => {
    const monthNames = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    return monthNames[new Date().getMonth()];
  };

  const StatBox = ({ number, label, subtext }: { number: number, label: string, subtext?: string }) => (
    <div className="flex flex-col items-center">
      <div className={`${RAMPS[ramp].statText} text-[30px] font-normal mb-2`}>
        {number}
      </div>
      <div className="text-gray-600 dark:text-gray-400 text-sm font-semibold">
        {label}
      </div>
      {subtext && (
        <div className="text-gray-500 dark:text-gray-500 text-sm">
          {subtext}
        </div>
      )}
    </div>
  );

  const rampSwatches = (
    <div className="flex justify-end gap-1.5 items-center" role="group" aria-label="Statistics colour">
      {(Object.keys(RAMPS) as RampName[]).map(name => (
        <button
          key={name}
          type="button"
          onClick={() => selectRamp(name)}
          aria-pressed={ramp === name}
          aria-label={`${RAMPS[name].label} statistics colour`}
          title={`${RAMPS[name].label}`}
          style={{ backgroundColor: RAMPS[name].swatch }}
          className={`h-4 w-4 rounded-full transition-shadow ${
            ramp === name
              ? 'ring-2 ring-offset-1 ring-gray-500 dark:ring-gray-300 dark:ring-offset-gray-950'
              : 'opacity-40 hover:opacity-100'
          }`}
        />
      ))}
    </div>
  );

  return (
    <div className="mt-4 space-y-8 max-w-2xl mx-auto">
      {rampSwatches}

      {/* Stats Grid */}
      <div className="grid grid-cols-4 gap-4 mk-card">
        <StatBox 
          number={historicalStats?.daily || 0} 
          label="Today" 
          subtext={`${historicalStats?.dailyAvg.toFixed(2) || "0.00"} avg`}
        />
        <StatBox 
          number={historicalStats?.weekly || 0} 
          label="This Week" 
          subtext={`${historicalStats?.weeklyAvg.toFixed(2) || "0.00"} avg`}
        />
        <StatBox 
          number={historicalStats?.monthly || 0} 
          label={`In ${getCurrentMonth()}`} 
          subtext={`${historicalStats?.monthlyAvg.toFixed(2) || "0.00"} avg`}
        />
        <StatBox 
          number={getTotalSessions(pomodoroHistory)} 
          label="Total"
        />
      </div>

      {/* Distribution Charts */}
      <div className="space-y-8">
        <div className="mk-card">
          <DailyDistribution pomodoroHistory={pomodoroHistory} ramp={ramp} />
        </div>
        <div className="mk-card">
          <WeeklyDistribution pomodoroHistory={pomodoroHistory} ramp={ramp} />
        </div>
        <div className="mk-card">
          <Heatmap pomodoroHistory={pomodoroHistory} ramp={ramp} />
        </div>
        <div className="mk-card">
          <HistoryExportImport pomodoroHistory={pomodoroHistory} />
        </div>
      </div>
    </div>
  );
};

export default History; 