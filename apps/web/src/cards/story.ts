// Cards built around one big moment: first message, totals, biggest day, streak, late night.

import { formatters } from '../i18n/format.ts';
import { arrow, bubble, burst, cloud, halftone, moon, mountains, sparkle, stars } from './art.ts';
import { calendar } from './calendar.ts';
import type { CardContext } from './context.ts';
import { POSTER, frame, heroName, line, sideWord, title, yearOf } from './frame.ts';
import { legendRow, need, shares, splitBar, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, round } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE, YELLOW, themes } from './theme.ts';

const RIGHT = POSTER.x + POSTER.width;
const FLOOR = POSTER.y + POSTER.height;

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
    const theme = themes.sky;
    const m = firstMessageModel(ctx);
    const t = ctx.t.card.firstMessage;
    return frame(
      ctx,
      theme,
      'firstMessage',
      [
        cloud(230, 1540, 300, '#8fc2ee', 3),
        mountains(POSTER.x, RIGHT, FLOOR, 360, 5, '#0a3d73', WHITE),
        mountains(POSTER.x, RIGHT, FLOOR, 190, 9, BLACK),
        cloud(870, 1640, 380, WHITE, 8),
        burst(850, 540, 120, YELLOW, -100),
        title(theme, t.kicker(m.year)),
        line(700, m.date, 140, theme.ink, 900),
        line(800, t.at(m.time), 64, theme.soft),
        heroName(1030, m.name, 112, theme.accent),
        line(1120, t.sent(m.year), 56, theme.ink),
        bubble(330, 1180, 420, 150, WHITE, ORANGE, 'left'),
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
    const theme = themes.paper;
    const m = totalsModel(ctx);
    const t = ctx.t.card.totals;
    const { bySender } = ctx.stats;
    return frame(
      ctx,
      theme,
      'totals',
      [
        title(theme, t.kicker),
        burst(880, 520, 120, ORANGE, -80),
        line(760, m.total, 300, theme.accent, 900),
        line(870, m.unit, 84, theme.ink, 900),
        line(940, t.between, 48, theme.soft),
        splitBar(ctx, theme, 1030, bySender.me, bySender.friend),
        legendRow(theme, 1260, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1360, theme.friend, m.friend.name, m.friend.value),
        halftone(600, 1430, 14, 9, 30, BLACK),
        bubble(190, 1440, 290, 120, ORANGE, WHITE, 'left'),
        bubble(560, 1500, 270, 110, BLACK, PAPER, 'right'),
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
    const theme = themes.orange;
    const f = formatters(ctx.t);
    const m = busiestModel(ctx);
    const t = ctx.t.card.busiestDay;
    const day = need(ctx.stats.busiestDay, 'a busiest day');
    return frame(
      ctx,
      theme,
      'busiestDay',
      [
        sideWord(f.monthName(Number(day.date.slice(5, 7)) - 1), '#dc4f05'),
        title(theme, t.kicker),
        burst(170, 760, 120, WHITE, 140),
        burst(900, 760, 130, BLACK, -70),
        line(570, m.weekday, 76, theme.accent, 900),
        line(700, m.date, 130, theme.ink, 900),
        calendar(ctx, day.date, 316, 760),
        line(1310, m.value, 300, theme.accent, 900),
        line(1420, t.inOneDay(m.count), 60, theme.ink, 900),
        // Below one percent the figure rounds to nothing worth saying.
        m.share >= 0.01 ? line(1520, t.shareOfYear(f.percent(m.share)), 52, theme.soft) : '',
        arrow(880, 1560, 60, BLACK),
        halftone(POSTER.x, 1540, 20, 6, 28, BLACK),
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

/** One dot for every day of the streak, so its length can be seen as well as read. */
function tally(days: number): string {
  const count = Math.min(days, 366);
  const box = { top: 940, width: CONTENT_WIDTH, height: 590 };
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
    // Every seventh day in black, so weeks can be counted.
    out += `<circle cx="${x}" cy="${y}" r="${round(cell * 0.34)}" fill="${i % 7 === 6 ? BLACK : ORANGE}"/>`;
  }
  return out;
}

export const streak: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const m = streakModel(ctx);
    const t = ctx.t.card.streak;
    return frame(
      ctx,
      theme,
      'streak',
      [
        title(theme, t.kicker),
        sparkle(880, 560, 56, ORANGE),
        sparkle(190, 640, 34, BLACK),
        line(720, m.value, 300, theme.accent, 900),
        line(830, t.inARow(m.days), 68, theme.ink, 900),
        line(900, t.range(m.from, m.to), 48, theme.soft),
        tally(m.days),
        line(1600, t.lights, 44, theme.soft),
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
    const theme = themes.black;
    const m = nightModel(ctx);
    const t = ctx.t.card.latestNight;
    return frame(
      ctx,
      theme,
      'latestNight',
      [
        stars(53, MARGIN, 480, CONTENT_WIDTH, 420, PAPER),
        moon(540, 660, 180, ORANGE),
        sparkle(250, 600, 40, PAPER),
        sparkle(850, 800, 28, PAPER),
        mountains(POSTER.x, RIGHT, FLOOR, 220, 13, '#2d2823'),
        title(theme, t.kicker),
        line(1100, m.time, 270, theme.ink, 900),
        line(1200, m.date, 60, theme.soft),
        heroName(1350, m.name, 112, theme.accent),
        line(1440, t.stillTyping, 56, theme.ink),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = nightModel(ctx);
    return ctx.t.card.latestNight.alt(m.time, m.date, m.name);
  },
};
