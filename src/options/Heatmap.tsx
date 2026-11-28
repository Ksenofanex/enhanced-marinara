import React, { useEffect, useRef, useState } from 'react';
// Granular d3 imports. The umbrella `d3` package re-exports ~30 modules, so
// `import * as d3` dragged in d3-geo and robust-predicates -- spherical
// geometry and adaptive-precision arithmetic for map projections, ~167 KiB of
// it -- for a grid of squares. It was also an undeclared dependency, resolving
// only through a package that is never imported.
import { select } from 'd3-selection';
import { range } from 'd3-array';
import { scaleQuantize } from 'd3-scale';
import { timeDay, timeDays } from 'd3-time';
import { format, startOfWeek, getDay, startOfMonth, addDays } from 'date-fns';
import tippy from 'tippy.js';
import 'tippy.js/dist/tippy.css';
import EmptyState from './EmptyState';
import { DistributionProps } from './interfaces';
import { getDailyGroups } from '../background/core/pomodoro-history';
import { weekColumn } from '../shared/date-utils';

const shortDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const colorCount = 4;
const cellClass = 'day';

/** Width of the left day-of-week label gutter. */
const dx = 40;
/** Space reserved for the mirrored labels on the right. */
const rightGutter = 40;
/**
 * Usable width inside a History card: the page column is `max-w-2xl` (672px)
 * and `.mk-card` adds 16px of padding a side.
 */
const cardWidth = 640;

const MIN_CELL = 8;
const MAX_CELL = 15;

/**
 * Floor for the colour scale, so the ramp means something on a sparse history.
 * Four is a cycle's worth of focus sessions -- the default long-break interval.
 */
const FULL_DAY_SESSIONS = 4;

const RANGE_STORAGE_KEY = 'marinara-heatmap-range';
const RANGE_OPTIONS = [
  { label: '3 MO', days: 91, title: 'the Last 3 Months' },
  { label: '6 MO', days: 183, title: 'the Last 6 Months' },
  { label: '9 MO', days: 274, title: 'the Last 9 Months' },
  { label: '1 YR', days: 365, title: 'the Last Year' }
] as const;

type RangeDays = typeof RANGE_OPTIONS[number]['days'];

const DEFAULT_RANGE: RangeDays = 365;

function readStoredRange(): RangeDays {
  try {
    const stored = Number(localStorage.getItem(RANGE_STORAGE_KEY));
    const match = RANGE_OPTIONS.find(option => option.days === stored);
    return match ? match.days : DEFAULT_RANGE;
  } catch {
    return DEFAULT_RANGE;
  }
}

const formatTooltipDate = (date: Date) => {
  const dayName = format(date, 'EEEE');
  const month = format(date, 'MMMM');
  const day = format(date, 'd');
  const year = format(date, 'yyyy');
  return `${dayName}, ${month} ${day}, ${year}`;
};

// "Pomodoro" is capitalised everywhere else in the UI -- including in this
// function's own zero branch, which read "No Pomodoros" while the others read
// "1 pomodoro".
const formatTooltipValue = (count: number, date: Date) => {
  if (count === 0) {
    return `No Pomodoros on ${formatTooltipDate(date)}`;
  }
  return `${count} ${count === 1 ? 'Pomodoro' : 'Pomodoros'} on ${formatTooltipDate(date)}`;
};

/** Local calendar date, matching the keys `getDailyGroups` produces. */
const getDateKey = (date: Date) => format(date, 'yyyy-MM-dd');

const getFirstSundayOfMonth = (date: Date): Date => {
  const monthStart = startOfMonth(date);
  const dayOfWeek = getDay(monthStart);
  return dayOfWeek === 0 ? monthStart : addDays(monthStart, 7 - dayOfWeek);
};

const Heatmap: React.FC<DistributionProps> = ({ pomodoroHistory, ramp }) => {
  const heatmapRef = useRef<HTMLDivElement>(null);
  const [rangeDays, setRangeDays] = useState<RangeDays>(() => readStoredRange());
  const [shownSessions, setShownSessions] = useState(0);

  const hasHistory = (pomodoroHistory?.completion_timestamps?.length ?? 0) > 0;
  const rangeTitle = RANGE_OPTIONS.find(option => option.days === rangeDays)?.title ?? 'the Last Year';
  const title = hasHistory
    ? `${shownSessions.toLocaleString()} ${shownSessions === 1 ? 'Pomodoro' : 'Pomodoros'} in ${rangeTitle}`
    : `No Pomodoros in ${rangeTitle}`;

  const selectRange = (days: RangeDays) => {
    setRangeDays(days);
    try {
      localStorage.setItem(RANGE_STORAGE_KEY, String(days));
    } catch {
      // Persisting the choice is best-effort.
    }
  };

  useEffect(() => {
    if (!heatmapRef.current || !hasHistory) {
      setShownSessions(0);
      return;
    }

    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const start = startOfWeek(timeDay.offset(end, -rangeDays));
    const dayRange = timeDays(start, end);
    const numColumns = Math.ceil(dayRange.length / 7);

    // Size the cells to the range so a full year fits the same column a
    // quarter does, rather than overflowing it.
    const cellSize = Math.max(
      MIN_CELL,
      Math.min(MAX_CELL, Math.floor((cardWidth - dx - rightGutter) / numColumns))
    );
    const width = numColumns * cellSize + dx + rightGutter;
    const gridHeight = 7 * cellSize + 5;
    const labelFontSize = Math.max(10, Math.min(13, cellSize));

    const dailyGroups = getDailyGroups(pomodoroHistory!, start);

    // `getDailyGroups` keys by the epoch-milliseconds of *local* midnight, so
    // read them back with a local formatter. Using toISOString() here shifted
    // every bucket to the previous day at any timezone east of UTC.
    const data: { [key: string]: number } = {};
    Object.entries(dailyGroups).forEach(([timestamp, count]) => {
      data[getDateKey(new Date(parseInt(timestamp)))] = count;
    });

    // Only what is actually drawn counts toward the title. It previously
    // reported the all-time total under a fixed "9 months" label.
    const total = dayRange.reduce((sum, day) => sum + (data[getDateKey(day)] || 0), 0);
    setShownSessions(total);

    // Scale against at least a solid day's work, not just whatever the busiest
    // day happened to be. Keying purely off the observed maximum meant a single
    // completed session painted itself the deepest shade on the ramp.
    const max = Math.max(FULL_DAY_SESSIONS, ...Object.values(data));
    const formatColor = scaleQuantize<string>()
      .domain([0, max])
      .range(range(colorCount).map(d => `color${d}`));

    select(heatmapRef.current).html('');

    // Determine month label positions
    const months: [number, Date][] = [];
    let active: number | null = null;
    const cursor = new Date(start);

    while (cursor < end) {
      const month = cursor.getMonth();
      if (active !== month) {
        const firstSunday = getFirstSundayOfMonth(cursor);
        if (firstSunday >= start && firstSunday < end) {
          months.push([weekColumn(start, firstSunday), new Date(cursor)]);
        }
        active = month;
      }
      cursor.setDate(cursor.getDate() + 7);
    }

    const monthsSvg = select(heatmapRef.current)
      .append('svg')
      .attr('width', width)
      .attr('height', 17);

    monthsSvg.append('g')
      .attr('transform', 'translate(0,10)')
      .selectAll('.month')
      .data(months)
      .enter()
      .append('text')
      .attr('x', (d) => d[0] * cellSize + dx)
      .attr('class', 'label')
      .style('font-size', `${labelFontSize}px`)
      .style('text-anchor', 'start')
      .text(d => format(d[1], 'MMM'));

    const heatmap = select(heatmapRef.current)
      .append('svg')
      .attr('width', width)
      .attr('height', gridHeight)
      .attr('class', 'color days')
      .append('g')
      .attr('transform', `translate(${dx},0)`);

    // Day-of-week labels, left and right
    ([['left', -7, 'end'], ['right', numColumns * cellSize + 7, 'start']] as const).forEach(
      ([side, offset, anchor]) => {
        heatmap.selectAll(`text.dow-${side}`)
          .data([1, 3, 5].map(d => shortDays[d]))
          .enter()
          .append('text')
          .attr('transform', (d, i) => `translate(${offset},${cellSize * 2 * (i + 1)})`)
          .style('text-anchor', anchor)
          .style('font-size', `${labelFontSize}px`)
          .attr('class', 'label')
          .text(d => d);
      }
    );

    const cellRadius = Math.max(1, Math.round(cellSize / 5));

    heatmap.selectAll('.day')
      .data(dayRange)
      .enter()
      .append('rect')
      .attr('class', d => {
        const count = data[getDateKey(d)] || 0;
        return count > 0 ? `${cellClass} ${formatColor(count)}` : cellClass;
      })
      .attr('width', cellSize)
      .attr('height', cellSize)
      // Days in the same calendar week share a column. Counted in calendar
      // days, not milliseconds: across a DST change a day is not 24 hours, and
      // the old millisecond maths shifted every column between the spring and
      // autumn changes one week left, leaving a blank column in November.
      .attr('x', (d) => weekColumn(start, d) * cellSize)
      .attr('y', (d) => d.getDay() * cellSize)
      .attr('rx', cellRadius)
      .attr('ry', cellRadius)
      .attr('data-tooltip', d => formatTooltipValue(data[getDateKey(d)] || 0, d));

    // Colour legend
    const legend = select(heatmapRef.current)
      .append('svg')
      .attr('width', width)
      // Tall enough for the label descenders as well as the swatches; at the
      // smallest cell size the font floor is larger than the cell.
      .attr('height', Math.max(cellSize, labelFontSize) + 6)
      .append('g');

    legend.selectAll('.legend-grid')
      .data(range(colorCount + 1))
      .enter()
      .append('rect')
      .attr('width', cellSize)
      .attr('height', cellSize)
      .attr('x', d => d * (cellSize + 2) + dx)
      .attr('rx', cellRadius)
      .attr('ry', cellRadius)
      .attr('class', d => `day color${d - 1}`);

    // Without these the legend is five unexplained squares. The ramp runs pale
    // to deep, which is only obvious once it is named.
    const legendBaseline = cellSize / 2 + labelFontSize * 0.35;
    const legendRight = colorCount * (cellSize + 2) + cellSize + dx;

    ([['Less', dx - 6, 'end'], ['More', legendRight + 6, 'start']] as const).forEach(
      ([text, x, anchor]) => {
        legend.append('text')
          .attr('x', x)
          .attr('y', legendBaseline)
          .attr('class', 'label')
          .style('font-size', `${labelFontSize}px`)
          .style('text-anchor', anchor)
          .text(text);
      }
    );

    if (heatmapRef.current) {
      tippy(heatmapRef.current.querySelectorAll('[data-tooltip]'), {
        content: (reference: Element) => reference.getAttribute('data-tooltip') || '',
        allowHTML: true,
        theme: 'custom',
      });
    }

  }, [pomodoroHistory, rangeDays, hasHistory]);

  const rangeButtons = (
    <div className="flex gap-2">
      {RANGE_OPTIONS.map(option => (
        <button
          key={option.days}
          type="button"
          onClick={() => selectRange(option.days)}
          aria-pressed={rangeDays === option.days}
          className="mk-pill"
        >
          {option.label}
        </button>
      ))}
    </div>
  );

  if (!hasHistory) {
    return (
      <div className="w-full">
        <div className="flex justify-between items-center mb-0.5">
          <h2 className="text-sm text-gray-700 dark:text-gray-300 font-normal">{title}</h2>
        </div>
        <div className="w-full border-b border-gray-200 dark:border-gray-800 mb-4" />
        <EmptyState message="Finish a Pomodoro to see your history" />
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="flex justify-between items-center gap-3 mb-0.5">
        {/* min-w-0 is required: a flex item will not shrink below its content
            width without it, so `truncate` alone would let the title push the
            controls out of the card. */}
        <h2 className="text-sm text-gray-700 dark:text-gray-300 font-normal truncate min-w-0">{title}</h2>
        <div className="flex items-center gap-3 flex-none">
          {rangeButtons}
        </div>
      </div>
      <div className="w-full border-b border-gray-200 dark:border-gray-800 mb-4"></div>
      <div className={`heatmap ramp-${ramp}`} ref={heatmapRef} />
      <style>{`
        .heatmap {
          font-size: 13px;
          margin-left: -10px;
        }
        /* Empty cells and labels first. Day rects carry two classes
           (class="day color2"), and in dark mode the .dark .heatmap .day rule
           has the same specificity as .dark .heatmap .color2 -- so the ramp
           must come after this block, or empty-cell grey wins and the whole
           grid renders blank. */
        .heatmap .day {
          fill: #eee;
          stroke: #fff;
          stroke-width: 2px;
          outline: 0 !important;
        }
        .heatmap .label {
          fill: #777;
        }
        .dark .heatmap .day {
          fill: #1f2937;
          stroke: #111827;
        }
        .dark .heatmap .label {
          fill: #9ca3af;
        }
        /* Ramps are custom properties so the palette swaps by changing one
           class, without duplicating four fill rules per theme per colour.

           Both run pale to deep for quiet to busy, in both themes. GitHub
           inverts this in dark mode (dim to bright for low to high), but that
           reads backwards here -- a washed-out square looks like the least
           intense day, not the most. Deep shades stay legible because the empty
           cells are blue-grey, so the two separate by hue, not brightness. */
        .heatmap.ramp-tomato {
          --hm-0: #fecaca;
          --hm-1: #f87171;
          --hm-2: #dc2626;
          --hm-3: #991b1b;
        }
        .heatmap.ramp-green {
          --hm-0: #c6e48b;
          --hm-1: #7bc96f;
          --hm-2: #239a3b;
          --hm-3: #196127;
        }

        .heatmap .color0, .dark .heatmap .color0 { fill: var(--hm-0); }
        .heatmap .color1, .dark .heatmap .color1 { fill: var(--hm-1); }
        .heatmap .color2, .dark .heatmap .color2 { fill: var(--hm-2); }
        .heatmap .color3, .dark .heatmap .color3 { fill: var(--hm-3); }

        .tippy-box[data-theme~='custom'] {
          background-color: #1f2937;
          color: white;
          font-size: 14px;
          padding: 4px 8px;
          border-radius: 4px;
        }
        .tippy-box[data-theme~='custom'] .tippy-arrow {
          color: #1f2937;
        }
      `}</style>
    </div>
  );
};

export default Heatmap;
