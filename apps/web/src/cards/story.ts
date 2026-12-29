// Pages built around one big moment: first message, totals, biggest day, streak, late night.

import { formatters } from '../i18n/format.ts';
import { arrow, box, fade, print, rule, wedge } from './art.ts';
import { calendar } from './calendar.ts';
import type { CardContext } from './context.ts';
import { BOTTOM, POSTER, frame, head, heroName, line, sideWord, yearOf } from './frame.ts';
import { addDays, heatScale, weekdayOf } from './heat.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { MARGIN, text } from './svg.ts';
import { BLACK, ORANGE, WHITE, themes } from './theme.ts';

/** Left aligned lines on the flat ground under a print. */
const under = (y: number, value: string, size: number, weight: number, fill: string) =>
  text(MARGIN, y, value, { size, weight, fill, maxWidth: 500 });

/** A flat ground on top and below, with the print melting out of it in between. */
function ground(field: string, art: string, foot: number): string {
  const { x, y, width } = POSTER;
  return (
    art +
    box(x, y, width, 500 - y, field) +
    fade('down', field, x, 499, width, 170) +
    fade('up', field, x, foot - 150, width, 151, true) +
    box(x, foot, width, BOTTOM - foot, field)
  );
}

const monthOf = (ctx: CardContext, date: string) =>
  formatters(ctx.t).monthName(Number(date.slice(5, 7)) - 1);

function firstMessageModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const first = need(ctx.stats.firstMessage, 'a first message');
  return {
    name: ctx.names[first.sender],
    day: f.number(Number(first.date.slice(8))),
    month: monthOf(ctx, first.date),
    date: f.dayMonth(first.date),
    time: f.clock(first.timestamp, ctx.stats.timeZone),
    year: yearOf(ctx),
  };
}

export const firstMessage: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const m = firstMessageModel(ctx);
    const t = ctx.t.card.firstMessage;
    const { date } = need(ctx.stats.firstMessage, 'a first message');
    return frame(
      ctx,
      'firstMessage',
      theme,
      [
        sideWord(m.month, '#e2ded9'),
        head(theme, { title: t.title }),
        wedge(300, 620, 214, 560, 14, ORANGE),
        wedge(282, 690, 190, 690, 14, BLACK),
        wedge(780, 620, 866, 560, 14, BLACK),
        wedge(798, 690, 890, 690, 14, ORANGE),
        line(860, m.day, 420, theme.accent, 900),
        line(990, m.month.toLowerCase(), 110, theme.ink, 700),
        heroName(1190, m.name, 112, theme.ink),
        line(1270, t.sent(m.year), 48, theme.ink, 400),
        line(1350, t.at(m.time), 64, theme.ink),
        arrow(150, 1600, 46, ORANGE),
        arrow(204, 1546, 46, ORANGE, 0.7),
        arrow(258, 1492, 46, ORANGE, 0.4),
        calendar(ctx, date, 640, 1500, BLACK, ORANGE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = firstMessageModel(ctx);
    return ctx.t.card.firstMessage.alt(m.name, m.date, m.time, m.year);
  },
};

function totalsModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const { total, bySender } = ctx.stats;
  const percent = shares(ctx, bySender.me, bySender.friend);
  return {
    total: f.number(total),
    unit: ctx.t.card.totals.unit(total),
    me: { name: ctx.names.me, value: f.number(bySender.me), percent: percent.me },
    friend: { name: ctx.names.friend, value: f.number(bySender.friend), percent: percent.friend },
  };
}

export const totals: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const m = totalsModel(ctx);
    const t = ctx.t.card.totals;
    const { bySender } = ctx.stats;
    return frame(
      ctx,
      'totals',
      theme,
      [
        sideWord(yearOf(ctx), '#d9530a'),
        head(theme, { title: t.title }),
        line(760, m.total, 300, theme.accent, 900),
        line(880, m.unit, 96, theme.ink, 900),
        line(950, t.between, 48, theme.soft, 400),
        splitBar(ctx, theme, 1040, bySender.me, bySender.friend),
        legendRow(theme, 1280, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1380, theme.friend, m.friend.name, m.friend.value),
        // A year of messages, as one wave of them.
        print('wave', POSTER.x, 1430, POSTER.width, BOTTOM - 1430),
        fade('down', theme.field, POSTER.x, 1429, POSTER.width, 80),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = totalsModel(ctx);
    const describe = (p: { name: string; value: string; percent: string }) =>
      ctx.t.card.share(p.name, p.value, p.percent);
    return ctx.t.card.totals.alt(
      `${m.total} ${m.unit}`,
      yearOf(ctx),
      describe(m.me),
      describe(m.friend),
    );
  },
};

function busiestModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const day = need(ctx.stats.busiestDay, 'a busiest day');
  return {
    iso: day.date,
    count: day.count,
    value: f.number(day.count),
    date: f.dayMonth(day.date),
    weekday: f.weekday(day.date),
    share: ctx.stats.total > 0 ? day.count / ctx.stats.total : 0,
  };
}

export const busiestDay: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const f = formatters(ctx.t);
    const m = busiestModel(ctx);
    const t = ctx.t.card.busiestDay;
    return frame(
      ctx,
      'busiestDay',
      theme,
      [
        ground(theme.field, print('flames', 60, 500), 1520),
        head(theme, {
          title: m.weekday,
          figure: m.value,
          caption: t.inOneDay(m.count),
          note: m.date.toLowerCase(),
        }),
        wedge(352, 700, 366, 624, 13, WHITE),
        wedge(378, 724, 434, 670, 15, BLACK),
        wedge(394, 758, 470, 740, 13, WHITE),
        arrow(150, 900, 46, WHITE),
        arrow(204, 846, 46, WHITE, 0.75),
        arrow(258, 792, 46, WHITE, 0.45),
        sideWord(monthOf(ctx, m.iso), WHITE),
        rule(WHITE),
        // Below one percent the figure rounds to nothing worth saying.
        m.share >= 0.01
          ? under(1586, t.shareOfYear(f.percent(m.share)), 48, 700, theme.ink) +
            under(1644, t.fire, 40, 400, theme.ink) +
            box(MARGIN, 1666, 390, 3, BLACK)
          : '',
        calendar(ctx, m.iso, 640, 1500, BLACK, WHITE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = busiestModel(ctx);
    const t = ctx.t.card.busiestDay;
    return t.alt(`${m.weekday} ${m.date}`, `${m.value} ${ctx.t.card.totals.unit(m.count)}`);
  },
};

function streakModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const streak = need(ctx.stats.longestStreak, 'a streak');
  return {
    iso: streak.from,
    days: streak.days,
    value: f.number(streak.days),
    from: f.dayMonth(streak.from),
    to: f.dayMonth(streak.to),
  };
}

/** The streak's own days as a small calendar, a week to a column. */
function miniStreak(ctx: CardContext, from: string, days: number): string {
  const heat = heatScale(ctx.stats.activeDays);
  const offset = weekdayOf(from);
  const weeks = Math.ceil((days + offset) / 7);
  // Past this the squares are too small to see, and the year's grid already shows them.
  if (weeks > 16) return '';
  const pitch = Math.min(24, 320 / weeks);
  const left = 960 - weeks * pitch;
  let out = '';
  for (let i = 0; i < days; i++) {
    const slot = i + offset;
    out += box(
      left + Math.floor(slot / 7) * pitch,
      1510 + (slot % 7) * pitch,
      pitch * 0.82,
      pitch * 0.82,
      heat(addDays(from, i)),
      3,
    );
  }
  return out;
}

export const streak: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = streakModel(ctx);
    const t = ctx.t.card.streak;
    return frame(
      ctx,
      'streak',
      theme,
      [
        print('carp', POSTER.x, 494, POSTER.width, 1002),
        fade('down', theme.field, POSTER.x, 493, POSTER.width, 130),
        fade('up', theme.field, POSTER.x, 1360, POSTER.width, 138, true),
        head(theme, {
          title: t.title,
          figure: m.value,
          caption: t.inARow(m.days),
          note: t.range(m.from, m.to).toLowerCase(),
        }),
        under(1560, t.saying, 48, 700, theme.ink),
        under(1616, t.meaning[0], 40, 400, theme.soft),
        under(1668, t.meaning[1], 40, 400, theme.soft),
        miniStreak(ctx, m.iso, m.days),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = streakModel(ctx);
    const t = ctx.t.card.streak;
    return t.alt(`${m.value} ${t.inARow(m.days)}`, m.from, m.to);
  },
};

function nightModel(ctx: CardContext) {
  const night = need(ctx.stats.latestNight, 'a night message');
  return {
    iso: night.date,
    name: ctx.names[night.sender],
    time: night.time,
    date: formatters(ctx.t).dayMonth(night.date),
  };
}

export const latestNight: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = nightModel(ctx);
    const t = ctx.t.card.latestNight;
    return frame(
      ctx,
      'latestNight',
      theme,
      [
        ground(theme.field, print('night', 60, 230), 1410),
        head(theme, { title: t.title, figure: m.time, caption: m.name, note: t.stillTyping }),
        wedge(424, 774, 376, 732, 13, WHITE),
        wedge(452, 758, 456, 680, 15, ORANGE),
        wedge(482, 774, 538, 734, 13, WHITE),
        sideWord(monthOf(ctx, m.iso), WHITE),
        rule(WHITE),
        under(1548, m.date.toLowerCase(), 64, 700, theme.accent),
        under(1612, t.latest, 40, 700, theme.ink),
        under(1664, t.asleep, 40, 400, theme.soft),
        calendar(ctx, m.iso, 640, 1500, WHITE, ORANGE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = nightModel(ctx);
    return ctx.t.card.latestNight.alt(m.time, m.date, m.name);
  },
};
