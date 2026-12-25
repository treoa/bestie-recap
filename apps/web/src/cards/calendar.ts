// A small month grid with one day ringed. It repeats the date printed above it.

import { formatters } from '../i18n/format.ts';
import type { CardContext } from './context.ts';
import { text } from './svg.ts';
import { BLACK, WHITE } from './theme.ts';

const CELL = { width: 64, height: 48 };

/** `date` is YYYY-MM-DD. Weeks start on Monday, like the weekday chart. */
export function calendar(ctx: CardContext, date: string, left: number, top: number): string {
  const f = formatters(ctx.t);
  const [year = 0, month = 1, chosen = 1] = date.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let out = '';
  for (let day = 1; day <= days; day++) {
    const slot = offset + day - 1;
    const x = left + (slot % 7) * CELL.width + CELL.width / 2;
    const y = top + Math.floor(slot / 7) * CELL.height + CELL.height / 2;
    if (day === chosen) out += `<circle cx="${x}" cy="${y}" r="27" fill="${BLACK}"/>`;
    out += text(x, y + 11, f.number(day), {
      size: 30,
      anchor: 'middle',
      fill: day === chosen ? WHITE : BLACK,
      decor: true,
    });
  }
  return out;
}
