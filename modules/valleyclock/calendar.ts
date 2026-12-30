/** The calendar of docs/design.md, "Rules". */
export const HOURS_A_WATCH = 6;
export const HOURS_A_DAY = 24;
export const DAYS_A_SEASON = 7;
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
const HOURS_A_SEASON = HOURS_A_DAY * DAYS_A_SEASON;
export const HOURS_A_YEAR = HOURS_A_SEASON * SEASONS.length;

/** A moment on the calendar. */
export interface ValleyTime {
  /** Valley hours since the valley began, whole. */
  readonly hours: number;
  /** Hour of the day, 0 to 23. */
  readonly hour: number;
  /** Watch of the day, 1 to 4. */
  readonly watch: number;
  /** Day of the season, 1 to 7. */
  readonly day: number;
  readonly season: Season;
  /** 1 is the first. */
  readonly year: number;
}

export function timeAt(hours: number): ValleyTime {
  const hour = hours % HOURS_A_DAY;
  return {
    hours,
    hour,
    watch: Math.floor(hour / HOURS_A_WATCH) + 1,
    day: Math.floor((hours % HOURS_A_SEASON) / HOURS_A_DAY) + 1,
    season: SEASONS[Math.floor((hours % HOURS_A_YEAR) / HOURS_A_SEASON)] ?? 'spring',
    year: Math.floor(hours / HOURS_A_YEAR) + 1,
  };
}

/** "spring day 3, watch 2, hour 8, year 1". */
export const timeText = (t: ValleyTime): string => `${t.season} day ${t.day}, watch ${t.watch}, hour ${t.hour}, year ${t.year}`;
