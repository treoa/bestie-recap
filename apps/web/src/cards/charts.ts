// Cards that compare: months, daily rhythm, who starts, who answers faster.

import { formatters } from '../i18n/format.ts';
import { arrow, burst, halftone, sparkle } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, heroName, line, sideWord, title } from './frame.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, column, round, text } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE, YELLOW, themes, type Theme } from './theme.ts';

/** Index of the largest value; the earliest wins a tie, like core's busiest day. */
const peakOf = (values: number[]) => values.indexOf(Math.max(...values));

interface Columns {
  values: number[];
  baseline: number;
  height: number;
  /** Fraction of each slot the column fills. */
  fill: number;
  peak: number;
}

/** Columns across the full width, with the peak picked out. */
function columns(theme: Theme, chart: Columns): string {
  const { values, baseline, height, fill, peak } = chart;
  const max = Math.max(...values, 1);
  const slot = CONTENT_WIDTH / values.length;
  const bars = values.map((value, i) => {
    // A month or hour with anything in it stays visible next to a huge peak.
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

function monthsModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const values = ctx.stats.byMonth;
  const peak = peakOf(values);
  return { values, peak, peakName: f.monthName(peak), peakValue: f.number(values[peak] ?? 0) };
}

export const months: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const f = formatters(ctx.t);
    const m = monthsModel(ctx);
    const t = ctx.t.card.months;
    const baseline = 1480;
    const height = 600;
    // Keep the peak's figure inside the margins when the peak is January or December.
    const labelX = Math.min(Math.max(slotCentre(m.peak, 12), MARGIN + 90), WIDTH - MARGIN - 90);
    return frame(
      ctx,
      theme,
      'months',
      [
        sideWord(m.peakName, '#2e2823'),
        burst(900, 500, 110, ORANGE, -85),
        title(theme, t.kicker),
        line(640, m.peakName, 150, theme.accent, 900),
        line(730, t.loudest, 56, theme.ink),
        columns(theme, { values: m.values, baseline, height, fill: 0.74, peak: m.peak }),
        text(labelX, baseline - height - 28, m.peakValue, {
          size: 52,
          weight: 900,
          anchor: 'middle',
          fill: theme.ink,
        }),
        ...m.values.map((_, i) =>
          text(slotCentre(i, 12), baseline + 68, f.monthLetter(i), {
            size: 44,
            weight: i === m.peak ? 900 : 700,
            anchor: 'middle',
            fill: i === m.peak ? theme.ink : theme.soft,
          }),
        ),
        line(1620, t.caption, 44, theme.soft),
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
    const theme = themes.sky;
    const f = formatters(ctx.t);
    const m = rhythmModel(ctx);
    const t = ctx.t.card.rhythm;
    return frame(
      ctx,
      theme,
      'rhythm',
      [
        title(theme, t.kicker),
        line(520, t.peakHour, 48, theme.soft),
        line(650, m.hourLabel, 130, theme.accent, 900),
        columns(theme, {
          values: ctx.stats.byHour,
          baseline: 950,
          height: 230,
          fill: 0.72,
          peak: m.hour,
        }),
        ...[0, 6, 12, 18].map((hour) =>
          // Set from the left edge of its column so "00" does not hang outside the margin.
          text(round(MARGIN + (CONTENT_WIDTH / 24) * hour), 1012, f.hour(hour), {
            size: 40,
            fill: theme.soft,
          }),
        ),
        line(1150, t.favouriteDay, 48, theme.soft),
        line(1280, m.weekdayName, 120, theme.accent, 900),
        columns(theme, {
          values: ctx.stats.byWeekday,
          baseline: 1540,
          height: 190,
          fill: 0.62,
          peak: m.weekday,
        }),
        ...ctx.stats.byWeekday.map((_, i) =>
          text(slotCentre(i, 7), 1606, f.weekdayShort(i), {
            size: 40,
            weight: i === m.weekday ? 900 : 700,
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
      theme,
      'starters',
      [
        burst(180, 900, 110, WHITE, 150),
        burst(900, 900, 110, BLACK, -60),
        title(theme, t.kicker),
        m.leaderName === null
          ? line(640, t.tieTitle, 120, theme.accent, 900) + line(730, t.tie, 56, theme.ink)
          : heroName(640, m.leaderName, 130, theme.accent) + line(730, t.leads, 56, theme.ink),
        line(1040, m.leaderPercent, 280, theme.ink, 900),
        line(1130, t.ofAll(m.total, m.totalLabel), 52, theme.soft),
        splitBar(ctx, theme, 1200, startedBy.me, startedBy.friend),
        legendRow(theme, 1430, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1520, theme.friend, m.friend.name, m.friend.value),
        line(1610, t.rule, 40, theme.soft),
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
  // Compare what is printed: two equal figures must not produce a "winner".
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
    const theme = themes.paper;
    const m = replyModel(ctx);
    const t = ctx.t.card.replyTime;
    const panel = (y: number, name: string, time: string, winner: boolean) => {
      const ink = winner ? PAPER : BLACK;
      return (
        `<rect x="${MARGIN}" y="${y}" width="${CONTENT_WIDTH}" height="290" fill="${winner ? BLACK : WHITE}" stroke="${BLACK}" stroke-width="6"/>` +
        line(y + 90, name, 56, ink, 700, CONTENT_WIDTH - 220) +
        line(y + 236, time, 130, winner ? ORANGE : BLACK, 900, CONTENT_WIDTH - 100) +
        (winner ? sparkle(MARGIN + 70, y + 70, 34, YELLOW) : '')
      );
    };
    return frame(
      ctx,
      theme,
      'replyTime',
      [
        title(theme, t.kicker),
        arrow(870, 450, 70, ORANGE),
        m.fasterName === null
          ? line(600, t.tieTitle, 110, theme.accent, 900) + line(690, t.tie, 56, theme.ink)
          : heroName(600, m.fasterName, 120, theme.accent) + line(690, t.faster, 56, theme.ink),
        panel(770, m.me.name, m.me.time, m.faster === 'me'),
        panel(1110, m.friend.name, m.friend.time, m.faster === 'friend'),
        line(1500, t.caption, 56, theme.ink, 900),
        line(1570, t.footnote, 40, theme.soft),
        halftone(610, 1590, 14, 4, 30, ORANGE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = replyModel(ctx);
    return ctx.t.card.replyTime.alt(m.me.name, m.me.time, m.friend.name, m.friend.time);
  },
};
