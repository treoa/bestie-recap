// Cards that compare: months, daily rhythm, who starts, who answers faster.

import { formatters } from '../i18n/format.ts';
import { sparkle } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, heroName, kicker, line } from './frame.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, column, round, text } from './svg.ts';
import { themes, type Theme } from './theme.ts';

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
    const theme = themes.cream;
    const f = formatters(ctx.t);
    const m = monthsModel(ctx);
    const t = ctx.t.card.months;
    const baseline = 1450;
    // Keep the peak's figure inside the margins when the peak is January or December.
    const labelX = Math.min(Math.max(slotCentre(m.peak, 12), MARGIN + 90), WIDTH - MARGIN - 90);
    return frame(
      ctx,
      theme,
      61,
      [
        kicker(theme, t.kicker),
        line(590, m.peakName, 160, theme.accent, 800),
        line(690, t.loudest, 60, theme.ink, 600),
        columns(theme, { values: m.values, baseline, height: 570, fill: 0.7, peak: m.peak }),
        text(labelX, baseline - 570 - 28, m.peakValue, {
          size: 52,
          weight: 800,
          anchor: 'middle',
          fill: theme.ink,
        }),
        ...m.values.map((_, i) =>
          text(slotCentre(i, 12), baseline + 70, f.monthLetter(i), {
            size: 44,
            weight: i === m.peak ? 800 : 500,
            anchor: 'middle',
            fill: theme.ink,
          }),
        ),
        line(1630, t.caption, 44, theme.soft),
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
    const theme = themes.plum;
    const f = formatters(ctx.t);
    const m = rhythmModel(ctx);
    const t = ctx.t.card.rhythm;
    return frame(
      ctx,
      theme,
      71,
      [
        kicker(theme, t.kicker),
        line(500, t.peakHour, 52, theme.soft),
        line(630, m.hourLabel, 130, theme.accent, 800),
        columns(theme, {
          values: ctx.stats.byHour,
          baseline: 960,
          height: 250,
          fill: 0.72,
          peak: m.hour,
        }),
        ...[0, 6, 12, 18].map((hour) =>
          // Set from the left edge of its column so "00" does not hang outside the margin.
          text(round(MARGIN + (CONTENT_WIDTH / 24) * hour), 1024, f.hour(hour), {
            size: 40,
            fill: theme.soft,
          }),
        ),
        line(1170, t.favouriteDay, 52, theme.soft),
        line(1300, m.weekdayName, 130, theme.accent, 800),
        columns(theme, {
          values: ctx.stats.byWeekday,
          baseline: 1600,
          height: 220,
          fill: 0.62,
          peak: m.weekday,
        }),
        ...ctx.stats.byWeekday.map((_, i) =>
          text(slotCentre(i, 7), 1666, f.weekdayShort(i), {
            size: 44,
            weight: i === m.weekday ? 800 : 500,
            anchor: 'middle',
            fill: theme.ink,
            maxWidth: 124,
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
    const theme = themes.cream;
    const m = startersModel(ctx);
    const t = ctx.t.card.starters;
    const { startedBy } = ctx.stats.conversations;
    return frame(
      ctx,
      theme,
      83,
      [
        kicker(theme, t.kicker),
        m.leaderName === null
          ? line(620, t.tieTitle, 120, theme.accent, 800) + line(720, t.tie, 60, theme.ink, 600)
          : heroName(620, m.leaderName, 140, theme.accent) +
            line(720, t.leads, 64, theme.ink, 600),
        line(1060, m.leaderPercent, 300, theme.ink, 800),
        line(1160, t.ofAll(m.total, m.totalLabel), 56, theme.soft),
        splitBar(ctx, theme, 1250, startedBy.me, startedBy.friend),
        legendRow(theme, 1490, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1590, theme.friend, m.friend.name, m.friend.value),
        line(1682, t.rule, 40, theme.soft),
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
    const theme = themes.tangerine;
    const m = replyModel(ctx);
    const t = ctx.t.card.replyTime;
    const panel = (y: number, name: string, time: string, winner: boolean) => {
      const fill = winner ? theme.ink : '#fff5e6';
      const ink = winner ? '#fff5e6' : theme.ink;
      return (
        `<rect x="${MARGIN}" y="${y}" width="${CONTENT_WIDTH}" height="340" rx="56" fill="${fill}"/>` +
        line(y + 100, name, 60, ink, 700, CONTENT_WIDTH - 240) +
        line(y + 266, time, 156, ink, 800, CONTENT_WIDTH - 100) +
        (winner ? sparkle(MARGIN + 74, y + 74, 30, '#ffc65c') : '')
      );
    };
    return frame(
      ctx,
      theme,
      97,
      [
        kicker(theme, t.kicker),
        m.fasterName === null
          ? line(580, t.tieTitle, 120, theme.ink, 800) + line(680, t.tie, 60, theme.ink, 600)
          : heroName(580, m.fasterName, 140, theme.ink) + line(680, t.faster, 64, theme.ink, 600),
        panel(780, m.me.name, m.me.time, m.faster === 'me'),
        panel(1150, m.friend.name, m.friend.time, m.faster === 'friend'),
        line(1600, t.caption, 56, theme.ink, 700),
        line(1668, t.footnote, 44, theme.soft),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = replyModel(ctx);
    return ctx.t.card.replyTime.alt(m.me.name, m.me.time, m.friend.name, m.friend.time);
  },
};
