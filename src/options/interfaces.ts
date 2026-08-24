import { PomodoroHistory, PomodoroStats } from "../background/core/pomodoro-history";
import { RampName } from "./stats-ramp";

export interface HistoryProps {
  pomodoroHistory: PomodoroHistory | null;
  historicalStats: PomodoroStats | null;
}

export interface DistributionProps {
  pomodoroHistory: PomodoroHistory | null;
  /** Accent for this view, chosen once at page level. */
  ramp: RampName;
}

export interface ChartDataPoint {
    id: string;
    time: string;
    value: {
      count: number;
      id: string;
    };
  }
  