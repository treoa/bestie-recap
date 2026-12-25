import type { LocalClock } from './types.ts';

/** Throws RangeError for an unknown time zone. */
export function createLocalClock(timeZone: string): LocalClock {
  // The locale, calendar and digits are pinned so the parts parse the same on every device.
  // h23 rather than hour12: false, which renders midnight as "24" in some engines.
  const format = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (timestamp) => {
    const parts: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
    for (const { type, value } of format.formatToParts(timestamp)) parts[type] = Number(value);
    const { year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0 } = parts;

    return {
      date: `${String(year).padStart(4, '0')}-${twoDigits(month)}-${twoDigits(day)}`,
      year,
      month,
      day,
      // The local date read as a UTC date has the same weekday, with no locale names to parse.
      weekday: (new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7,
      hour,
      minute,
      second,
    };
  };
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}
