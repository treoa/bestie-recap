// Comparison pages: the daily grid, months, time of day, who starts and who replies faster.

import { formatters } from '../i18n/format.ts';
import { box } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, head, heroName, line, yearOf } from './frame.ts';
import { HEAT, heatScale, isoDate, weekdayOf } from './heat.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, column, round, text } from './svg.ts';
import { BLACK, ORANGE, WHITE, themes, type Theme } from './theme.ts';

/** Index of the largest value. The first one wins a tie, as core does for the busiest day. */
const peakOf = (values: number[]) => values.indexOf(Math.max(...values));

interface Columns {
  values: number[];
  baseline: number;
  height: number;
  /** How much of each slot the column fills. */
  fill: number;
  peak: number;
}

/** Full-width bar chart with the peak highlighted. */
function columns(theme: Theme, chart: Columns): string {
  const { values, baseline, height, fill, peak } = chart;
  const max = Math.max(...values, 1);
  const slot = CONTENT_WIDTH / values.length;
  const bars = values.map((value, i) => {
    // Give any non-zero month or hour a minimum height so it doesn't disappear next to a big peak.
    const size = value > 0 ? Math.max(8, (value / max) * height) : 0;
    return column(
      MARGIN + i * slot + (slot * (1 - fill)) / 2,
      baseline,
      slot * fill,
      size,
      i === peak ? theme.accent : theme.muted,
    );
  });
  const axis = `<path d="M${MARGIN} ${baseline + 2}H${WIDTH - MARGIN}" stroke="${theme.line}" stroke-width="4"/>`;
  return axis + bars.join('');
}

const slotCentre = (index: number, count: number) =>
  round(MARGIN + (CONTENT_WIDTH / count) * (index + 0.5));

function daysModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const day = need(ctx.stats.busiestDay, 'a busiest day');
  const active = ctx.stats.activeDays.length;
  return {
    active,
    activeLabel: f.number(active),
    date: f.dayMonth(day.date),
    count: f.number(day.count),
    messages: `${f.number(day.count)} ${ctx.t.card.totals.unit(day.count)}`,
  };
}

/** Layout of the year grid: three rows of four months, one column per week. */
const GRID = { left: 140, top: 566, pitch: 41, cell: 35, block: 344 };

/** Don't ring a run that's too short to get a streak card. */
function streakToRing(ctx: CardContext) {
  const { longestStreak } = ctx.stats;
  return longestStreak && longestStreak.days >= 3 ? longestStreak : null;
}

/** A contribution-style year grid with the longest streak outlined in white. */
function yearGrid(ctx: CardContext, theme: Theme): string {
  const f = formatters(ctx.t);
  const { activeDays } = ctx.stats;
  const heat = heatScale(activeDays);
  const year = Number(yearOf(ctx));
  const streak = streakToRing(ctx);
  const ringed = (date: string) =>
    streak !== null && date >= streak.from && date <= streak.to;
  let out = '';
  for (let block = 0; block < 3; block++) {
    const top = GRID.top + block * GRID.block;
    const start = Date.UTC(year, block * 4, 1);
    const end = Date.UTC(year, block * 4 + 4, 1);
    const offset = weekdayOf(isoDate(start));
    for (let ms = start; ms < end; ms += 86_400_000) {
      const date = isoDate(ms);
      const slot = (ms - start) / 86_400_000 + offset;
      const x = GRID.left + Math.floor(slot / 7) * GRID.pitch;
      const y = top + (slot % 7) * GRID.pitch;
      const ring = ringed(date) ? ` stroke="${WHITE}" stroke-width="3"` : '';
      out += `<rect x="${x}" y="${y}" width="${GRID.cell}" height="${GRID.cell}" rx="6" fill="${heat(date)}"${ring}/>`;
      if (date.endsWith('-01')) {
        const name = f.monthName(Number(date.slice(5, 7)) - 1).slice(0, 3);
        out += text(x, top - 16, name.toLowerCase(), { size: 40, weight: 400, fill: theme.soft });
      }
    }
  }
  return out;
}

export const days: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = daysModel(ctx);
    const t = ctx.t.card.days;
    const small = (x: number, value: string) =>
      text(x, 1614, value, { size: 40, weight: 400, fill: theme.ink, maxWidth: 220 });
    return frame(
      ctx,
      'days',
      theme,
      [
        head(theme, { title: t.title, figure: m.activeLabel, caption: t.caption(m.active) }),
        yearGrid(ctx, theme),
        small(MARGIN, t.quiet),
        ...HEAT.map((fill, i) => box(246 + i * 38, 1584, 32, 32, fill, 6)),
        small(446, t.loud),
        streakToRing(ctx)
          ? `<rect x="660" y="1584" width="32" height="32" rx="6" fill="none" stroke="${WHITE}" stroke-width="3"/>` +
              small(712, t.streak)
          : '',
        line(1674, t.loudest(m.date.toLowerCase(), m.count), 40, theme.accent),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = daysModel(ctx);
    return ctx.t.card.days.alt(m.activeLabel, m.date, m.messages);
  },
};

function monthsModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const values = ctx.stats.byMonth;
  const peak = peakOf(values);
  return { values, peak, peakName: f.monthName(peak), peakValue: f.number(values[peak] ?? 0) };
}

export const months: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const f = formatters(ctx.t);
    const m = monthsModel(ctx);
    const t = ctx.t.card.months;
    const baseline = 1490;
    const unit = ctx.t.card.totals.unit(m.values[m.peak] ?? 0);
    return frame(
      ctx,
      'months',
      theme,
      [
        head(theme, { title: t.title }),
        line(530, t.caption, 48, theme.soft, 400),
        line(690, m.peakName.toLowerCase(), 170, theme.accent, 900),
        line(770, `${m.peakValue} ${unit}`, 56, theme.ink),
        columns(theme, { values: m.values, baseline, height: 610, fill: 0.74, peak: m.peak }),
        ...m.values.map((_, i) =>
          text(slotCentre(i, 12), baseline + 68, f.monthLetter(i), {
            size: 44,
            weight: i === m.peak ? 900 : 400,
            anchor: 'middle',
            fill: theme.ink,
          }),
        ),
        line(1640, t.axis, 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const f = formatters(ctx.t);
    const m = monthsModel(ctx);
    const list = m.values.map((value, i) => `${f.monthName(i)} ${f.number(value)}`).join(', ');
    return ctx.t.card.months.alt(`${m.peakName}, ${m.peakValue}`, list);
  },
};

function rhythmModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const hour = peakOf(ctx.stats.byHour);
  const weekday = peakOf(ctx.stats.byWeekday);
  return { hour, weekday, hourLabel: f.hour(hour), weekdayName: f.weekdayName(weekday) };
}

export const rhythm: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const f = formatters(ctx.t);
    const m = rhythmModel(ctx);
    const t = ctx.t.card.rhythm;
    return frame(
      ctx,
      'rhythm',
      theme,
      [
        head(theme, { title: t.title }),
        line(500, t.peakHour, 48, theme.soft, 400),
        line(644, m.hourLabel, 150, theme.accent, 900),
        columns(theme, {
          values: ctx.stats.byHour,
          baseline: 950,
          height: 230,
          fill: 0.72,
          peak: m.hour,
        }),
        ...[0, 6, 12, 18].map((hour) =>
          // Aligned to the left of its column so "00" stays inside the margin.
          text(round(MARGIN + (CONTENT_WIDTH / 24) * hour), 1012, f.hour(hour), {
            size: 40,
            weight: 400,
            fill: theme.soft,
          }),
        ),
        line(1150, t.favouriteDay, 48, theme.soft, 400),
        line(1284, m.weekdayName.toLowerCase(), 130, theme.accent, 900),
        columns(theme, {
          values: ctx.stats.byWeekday,
          baseline: 1560,
          height: 200,
          fill: 0.62,
          peak: m.weekday,
        }),
        ...ctx.stats.byWeekday.map((_, i) =>
          text(slotCentre(i, 7), 1630, f.weekdayShort(i), {
            size: 40,
            weight: i === m.weekday ? 900 : 400,
            anchor: 'middle',
            fill: theme.ink,
            maxWidth: 112,
          }),
        ),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = rhythmModel(ctx);
    return ctx.t.card.rhythm.alt(m.hourLabel, m.weekdayName);
  },
};

function startersModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const { total, startedBy } = ctx.stats.conversations;
  const percent = shares(ctx, startedBy.me, startedBy.friend);
  const leader =
    startedBy.me === startedBy.friend ? null : startedBy.me > startedBy.friend ? 'me' : 'friend';
  return {
    total,
    totalLabel: f.number(total),
    leader,
    leaderName: leader ? ctx.names[leader] : null,
    leaderPercent: percent[leader ?? 'me'],
    me: { name: ctx.names.me, value: f.number(startedBy.me), percent: percent.me },
    friend: { name: ctx.names.friend, value: f.number(startedBy.friend), percent: percent.friend },
  };
}

export const starters: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const m = startersModel(ctx);
    const t = ctx.t.card.starters;
    const { startedBy } = ctx.stats.conversations;
    return frame(
      ctx,
      'starters',
      theme,
      [
        head(theme, { title: t.title }),
        m.leaderName === null
          ? line(620, t.tieTitle, 120, theme.accent, 900) + line(720, t.tie, 56, theme.ink)
          : heroName(620, m.leaderName, 130, theme.accent) + line(720, t.leads, 56, theme.ink),
        line(1030, m.leaderPercent, 280, theme.accent, 900),
        line(1120, t.ofAll(m.total, m.totalLabel), 48, theme.soft, 400),
        splitBar(ctx, theme, 1190, startedBy.me, startedBy.friend),
        legendRow(theme, 1440, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1540, theme.friend, m.friend.name, m.friend.value),
        line(1650, t.rule, 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = startersModel(ctx);
    const describe = (p: { name: string; value: string; percent: string }) =>
      ctx.t.card.share(p.name, p.value, p.percent);
    return ctx.t.card.starters.alt(describe(m.me), describe(m.friend), m.totalLabel);
  },
};

function replyModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const me = need(ctx.stats.replyTime.me, "the user's reply time");
  const friend = need(ctx.stats.replyTime.friend, "the friend's reply time");
  // Compare the formatted values, so two numbers that look equal never produce a winner.
  const meTime = f.duration(me.medianSeconds);
  const friendTime = f.duration(friend.medianSeconds);
  const faster =
    meTime === friendTime ? null : me.medianSeconds < friend.medianSeconds ? 'me' : 'friend';
  return {
    faster,
    fasterName: faster ? ctx.names[faster] : null,
    me: { name: ctx.names.me, time: meTime },
    friend: { name: ctx.names.friend, time: friendTime },
  };
}

export const replyTime: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = replyModel(ctx);
    const t = ctx.t.card.replyTime;
    const panel = (y: number, name: string, time: string, winner: boolean) => {
      const ink = winner ? BLACK : WHITE;
      return (
        `<rect x="${MARGIN}" y="${y}" width="${CONTENT_WIDTH}" height="290" fill="${winner ? ORANGE : BLACK}" stroke="${winner ? ORANGE : WHITE}" stroke-width="4"/>` +
        line(y + 90, name, 56, ink, 400, CONTENT_WIDTH - 100) +
        line(y + 232, time, 130, ink, 900, CONTENT_WIDTH - 100)
      );
    };
    return frame(
      ctx,
      'replyTime',
      theme,
      [
        head(theme, { title: t.title }),
        m.fasterName === null
          ? line(600, t.tieTitle, 110, theme.ink, 900) + line(690, t.tie, 56, theme.accent)
          : heroName(600, m.fasterName, 120, theme.ink) + line(690, t.faster, 56, theme.accent),
        panel(760, m.me.name, m.me.time, m.faster === 'me'),
        panel(1100, m.friend.name, m.friend.time, m.faster === 'friend'),
        line(1520, t.caption, 56, theme.ink, 900),
        line(1590, t.footnote, 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = replyModel(ctx);
    return ctx.t.card.replyTime.alt(m.me.name, m.me.time, m.friend.name, m.friend.time);
  },
};
