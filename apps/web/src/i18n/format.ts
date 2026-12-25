import type { Dictionary } from './dictionary.ts';

/** 2026-01-05 is a Monday, which matches the Monday-first order of byWeekday. */
const A_MONDAY = Date.UTC(2026, 0, 5);
const DAY_MS = 86_400_000;

export function formatters(t: Dictionary) {
  const { locale } = t;
  const integer = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  // A YYYY-MM-DD value is already local to the recap: reading and printing it as UTC
  // keeps the reader's own time zone from shifting it by a day.
  const inUtc = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
  const calendar = (date: string) => new Date(`${date}T00:00:00Z`);

  return {
    number: (value: number) => integer.format(value),
    /** `ratio` is 0 to 1. */
    percent: (ratio: number) => percent.format(ratio),
    dayMonth: (date: string) => inUtc({ day: 'numeric', month: 'long' }).format(calendar(date)),
    weekday: (date: string) => inUtc({ weekday: 'long' }).format(calendar(date)),
    monthName: (index: number) => inUtc({ month: 'long' }).format(Date.UTC(2026, index, 1)),
    monthLetter: (index: number) => inUtc({ month: 'narrow' }).format(Date.UTC(2026, index, 1)),
    weekdayName: (index: number) => inUtc({ weekday: 'long' }).format(A_MONDAY + index * DAY_MS),
    weekdayShort: (index: number) => inUtc({ weekday: 'short' }).format(A_MONDAY + index * DAY_MS),
    clock: (timestamp: number, timeZone: string) =>
      new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone,
      }).format(timestamp),
    hour: (hour: number) => `${String(hour).padStart(2, '0')}:00`,
    duration: (seconds: number) => {
      const total = Math.max(0, Math.round(seconds));
      if (total < 60) return t.duration.seconds(integer.format(total));
      if (total < 600) {
        const rest = total % 60;
        const minutes = t.duration.minutes(integer.format(Math.floor(total / 60)));
        return rest === 0 ? minutes : `${minutes} ${t.duration.seconds(integer.format(rest))}`;
      }
      const allMinutes = Math.round(total / 60);
      if (allMinutes < 60) return t.duration.minutes(integer.format(allMinutes));
      const hours = t.duration.hours(integer.format(Math.floor(allMinutes / 60)));
      const rest = allMinutes % 60;
      return rest === 0 ? hours : `${hours} ${t.duration.minutes(integer.format(rest))}`;
    },
  };
}
