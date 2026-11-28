import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as ts from 'typescript';

/**
 * Calendar-grid maths under timezones that observe daylight saving time.
 *
 * The rest of the suite is pinned to Istanbul, which has had no DST since
 * 2016. That is how the heatmap shipped with a gap after the November 2026
 * clock change (issue #1): its column maths divided milliseconds by 24 hours,
 * which is only correct when every day is 24 hours long.
 *
 * The zone can't be switched inside a test. Jest hands each test file a copy
 * of `process.env`, so assigning `TZ` there never reaches the engine. Instead,
 * each zone runs date-utils in a child Node process started with that `TZ`.
 * date-utils has no imports, so a plain transpile is enough to load it there.
 */

const source = readFileSync(join(__dirname, 'date-utils.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

/** Runs `body` (which can see `utils`) in a fresh Node process in `zone`. */
function runInZone<T>(zone: string, body: string): T {
  const script = `
    const module = { exports: {} };
    const exports = module.exports;
    ${compiled}
    const utils = module.exports;
    const result = (() => { ${body} })();
    process.stdout.write(JSON.stringify(result));
  `;
  const output = execFileSync(process.execPath, ['-e', script], {
    env: { ...process.env, TZ: zone },
    encoding: 'utf8',
  });
  return JSON.parse(output);
}

describe.each([
  ['America/Los_Angeles', true], // Northern hemisphere, 1 h shift (the reported case)
  ['Europe/London', true], // Changes on different dates from the US
  ['Australia/Sydney', true], // Southern hemisphere: DST spans the new year
  ['Australia/Lord_Howe', true], // 30-minute shift
  ['Europe/Istanbul', false], // No DST: must be unaffected
])('calendar grid maths in %s', (zone, observesDst) => {
  it('really runs in that zone', () => {
    const offsets = runInZone<number[]>(zone, `
      return [new Date(2026, 0, 15).getTimezoneOffset(), new Date(2026, 6, 15).getTimezoneOffset()];
    `);
    expect(offsets[0] !== offsets[1]).toBe(observesDst);
  });

  it('counts calendar days across clock changes', () => {
    const days = runInZone<number[]>(zone, `
      const start = new Date(2026, 1, 22); // Sunday before the US spring change
      return [
        utils.calendarDaysBetween(start, new Date(2026, 2, 9)),
        utils.calendarDaysBetween(start, new Date(2026, 10, 1)),
        utils.calendarDaysBetween(start, new Date(2026, 10, 2)),
        utils.calendarDaysBetween(start, new Date(2027, 1, 21)),
        utils.calendarDaysBetween(new Date(2026, 10, 2), start),
        utils.calendarDaysBetween(start, new Date(2026, 1, 22, 23, 59)),
      ];
    `);
    expect(days).toEqual([15, 252, 253, 364, -253, 0]);
  });

  it('gives every week of a two-year span its own contiguous column', () => {
    const result = runInZone<{ sundays: number[]; mismatches: string[] }>(zone, `
      const start = new Date(2025, 10, 23); // a Sunday
      const sundays = [];
      const mismatches = [];
      for (let i = 0; i < 2 * 366; i++) {
        const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        const column = utils.weekColumn(start, day);
        if (column !== Math.floor(i / 7)) mismatches.push(day.toDateString() + ' -> ' + column);
        if (day.getDay() === 0) sundays.push(column);
      }
      return { sundays, mismatches };
    `);
    expect(result.mismatches).toEqual([]);
    // One column per Sunday: none skipped, none repeated.
    expect(result.sundays).toEqual(result.sundays.map((_, i) => i));
  });

  it('keeps the week of November 1, 2026 in its own column (issue #1)', () => {
    const columns = runInZone<number[]>(zone, `
      const start = new Date(2026, 1, 22); // the 9-month range's first Sunday
      return [
        utils.weekColumn(start, new Date(2026, 2, 8)),  // Sun, US spring change
        utils.weekColumn(start, new Date(2026, 9, 31)), // Sat
        utils.weekColumn(start, new Date(2026, 10, 1)), // Sun, US autumn change
        utils.weekColumn(start, new Date(2026, 10, 2)), // Mon
      ];
    `);
    expect(columns).toEqual([2, 35, 36, 36]);
  });
});
