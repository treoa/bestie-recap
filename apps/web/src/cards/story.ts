// Cards built around one big moment: first message, totals, biggest day, streak, late night.

import { formatters } from '../i18n/format.ts';
import { burst, lightColor, mandarin, moon, sparkle } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, heroName, kicker, line, yearOf } from './frame.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, round } from './svg.ts';
import { themes } from './theme.ts';

function firstMessageModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const first = need(ctx.stats.firstMessage, 'a first message');
  return {
    name: ctx.names[first.sender],
    date: f.dayMonth(first.date),
    time: f.clock(first.timestamp, ctx.stats.timeZone),
    year: yearOf(ctx),
  };
}

export const firstMessage: Card = {
  svg: (ctx) => {
    const theme = themes.pine;
    const m = firstMessageModel(ctx);
    const t = ctx.t.card.firstMessage;
    return frame(
      ctx,
      theme,
      11,
      [
        kicker(theme, t.kicker(m.year)),
        mandarin(540, 740, 190, -6),
        mandarin(270, 870, 105, -22),
        mandarin(815, 868, 120, 14),
        sparkle(230, 600, 46, theme.accent),
        sparkle(880, 560, 34, theme.ink),
        sparkle(830, 700, 20, theme.accent),
        line(1140, m.date, 150, theme.ink, 800),
        line(1230, t.at(m.time), 60, theme.soft),
        heroName(1470, m.name, 112, theme.accent),
        line(1560, t.sent(m.year), 56, theme.ink),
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
    const theme = themes.plum;
    const m = totalsModel(ctx);
    const t = ctx.t.card.totals;
    const { bySender } = ctx.stats;
    return frame(
      ctx,
      theme,
      23,
      [
        kicker(theme, t.kicker),
        sparkle(96, 470, 28, theme.accent),
        sparkle(976, 450, 20, theme.ink),
        line(720, m.total, 290, theme.accent, 800),
        line(840, m.unit, 84, theme.ink, 700),
        line(920, t.between, 52, theme.soft),
        splitBar(ctx, theme, 1050, bySender.me, bySender.friend),
        legendRow(theme, 1300, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1410, theme.friend, m.friend.name, m.friend.value),
        mandarin(430, 1590, 58, -14),
        mandarin(545, 1570, 74, 6),
        mandarin(665, 1596, 52, 18),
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
    count: day.count,
    value: f.number(day.count),
    date: f.dayMonth(day.date),
    weekday: f.weekday(day.date),
    share: ctx.stats.total > 0 ? day.count / ctx.stats.total : 0,
  };
}

export const busiestDay: Card = {
  svg: (ctx) => {
    const theme = themes.berry;
    const f = formatters(ctx.t);
    const m = busiestModel(ctx);
    const t = ctx.t.card.busiestDay;
    return frame(
      ctx,
      theme,
      37,
      [
        kicker(theme, t.kicker),
        burst(180, 540, 100, theme.accent),
        burst(900, 545, 100, '#ff8a3d'),
        burst(150, 1450, 100, '#ff8fab', 0.8),
        burst(945, 1470, 110, '#5fd3b3', 0.8),
        burst(540, 1620, 62, theme.accent, 0.8),
        line(630, m.weekday, 64, theme.soft),
        line(780, m.date, 140, theme.ink, 800),
        line(1180, m.value, 330, theme.accent, 800),
        line(1310, t.inOneDay(m.count), 64, theme.ink, 700),
        // Below one percent the figure rounds to nothing worth saying.
        m.share >= 0.01 ? line(1480, t.shareOfYear(f.percent(m.share)), 52, theme.soft, 500, 560) : '',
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
    days: streak.days,
    value: f.number(streak.days),
    from: f.dayMonth(streak.from),
    to: f.dayMonth(streak.to),
  };
}

/** One bulb for every day of the streak, so its length can be seen as well as read. */
function lights(days: number): string {
  const count = Math.min(days, 366);
  const box = { top: 990, width: CONTENT_WIDTH, height: 620 };
  const columns = Math.min(count, Math.max(7, Math.ceil(Math.sqrt((count * box.width) / box.height))));
  const rows = Math.ceil(count / columns);
  const cell = Math.min(box.width / columns, box.height / rows, 120);
  const left = WIDTH / 2 - (cell * columns) / 2;
  const top = box.top + (box.height - cell * rows) / 2;
  let out = '';
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / columns);
    const x = round(left + (i % columns) * cell + cell / 2);
    const y = round(top + row * cell + cell / 2);
    const color = lightColor(i);
    out +=
      `<circle cx="${x}" cy="${y}" r="${round(cell * 0.46)}" fill="${color}" opacity="0.18"/>` +
      `<circle cx="${x}" cy="${y}" r="${round(cell * 0.3)}" fill="${color}"/>`;
  }
  return out;
}

export const streak: Card = {
  svg: (ctx) => {
    const theme = themes.pine;
    const m = streakModel(ctx);
    const t = ctx.t.card.streak;
    return frame(
      ctx,
      theme,
      41,
      [
        kicker(theme, t.kicker),
        line(690, m.value, 300, theme.accent, 800),
        line(800, t.inARow(m.days), 72, theme.ink, 700),
        line(890, t.range(m.from, m.to), 56, theme.soft),
        lights(m.days),
        line(1680, t.lights, 40, theme.soft),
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
    name: ctx.names[night.sender],
    time: night.time,
    date: formatters(ctx.t).dayMonth(night.date),
  };
}

export const latestNight: Card = {
  svg: (ctx) => {
    const theme = themes.night;
    const m = nightModel(ctx);
    const t = ctx.t.card.latestNight;
    const stars: [number, number, number][] = [
      [MARGIN + 80, 560, 30],
      [870, 500, 42],
      [930, 790, 20],
      [190, 870, 18],
      [780, 900, 26],
      [300, 480, 14],
    ];
    return frame(
      ctx,
      theme,
      53,
      [
        kicker(theme, t.kicker),
        ...stars.map(([x, y, r]) => sparkle(x, y, r, theme.accent)),
        moon(520, 700, 200, theme.accent),
        line(1170, m.time, 280, theme.ink, 800),
        line(1290, m.date, 64, theme.soft),
        heroName(1470, m.name, 112, theme.accent),
        line(1560, t.stillTyping, 56, theme.ink),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = nightModel(ctx);
    return ctx.t.card.latestNight.alt(m.time, m.date, m.name);
  },
};
