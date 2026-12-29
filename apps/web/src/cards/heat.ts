// How loud a day was, as one of five colours: the same scale on every page that shows days.

import type { DayCount } from '@bestie/core';
import { ORANGE } from './theme.ts';

/** No messages, then the four quarters of the days that had some. */
export const HEAT = ['#2e2a26', '#6b3013', '#a8440f', ORANGE, '#ffc79e'] as const;

const DAY_MS = 86_400_000;

export const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Monday is 0, as on every week drawn here. */
export const weekdayOf = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

export const addDays = (date: string, days: number) =>
  isoDate(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);

export function heatScale(days: DayCount[]): (date: string) => string {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const sorted = days.map((day) => day.count).sort((a, b) => a - b);
  const edges = [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(q * (sorted.length - 1))] ?? 0);
  return (date) => {
    const count = counts.get(date) ?? 0;
    const level = count === 0 ? 0 : 1 + edges.filter((edge) => count > edge).length;
    return HEAT[level] ?? HEAT[0];
  };
}
