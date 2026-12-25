// Cards for the small things: emojis, the word of the year, voice notes, photos and stickers.

import { formatters } from '../i18n/format.ts';
import { arrow, bubble, burst, cloud, halftone, sparkle, waveform } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, line, title } from './frame.ts';
import { legendRow, need, type Card } from './parts.ts';
import { MARGIN, WIDTH, estimateWidth, text } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE, YELLOW, themes } from './theme.ts';

function emojiModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const { overall, me, friend } = ctx.stats.topEmojis;
  const first = need(overall[0] ?? null, 'an emoji');
  return {
    overall,
    first,
    item: (entry: { emoji: string; count: number }) =>
      ctx.t.card.emojis.item(entry.emoji, entry.count, f.number(entry.count)),
    people: (
      [
        [ctx.names.me, me],
        [ctx.names.friend, friend],
      ] as const
    ).map(([name, list]) => ({ name, emojis: list.slice(0, 3).map((e) => e.emoji) })),
  };
}

export const emojis: Card = {
  svg: (ctx) => {
    const theme = themes.sky;
    const f = formatters(ctx.t);
    const m = emojiModel(ctx);
    const t = ctx.t.card.emojis;
    const rest = m.overall.slice(1, 5);
    const emoji = (x: number, y: number, size: number, value: string) =>
      text(x, y, value, { size, fill: BLACK, anchor: 'middle', family: 'emoji' });
    const sticker = (x: number, y: number, r: number, ring: string) =>
      `<circle cx="${x}" cy="${y}" r="${r}" fill="${WHITE}" stroke="${ring}" stroke-width="12"/>`;

    return frame(
      ctx,
      theme,
      'emojis',
      [
        cloud(170, 960, 260, '#8fc2ee', 4),
        cloud(940, 760, 300, '#8fc2ee', 6),
        burst(850, 560, 120, YELLOW, -90),
        title(theme, t.kicker),
        line(500, t.title, 48, theme.soft),
        sticker(WIDTH / 2, 760, 200, ORANGE),
        emoji(WIDTH / 2, 840, 220, m.first.emoji),
        // The emoji is the picture above, and leaving it out keeps the line in our lettering.
        line(1050, m.item(m.first).replace(m.first.emoji, '').trim(), 60, theme.ink, 900),
        ...rest.flatMap((entry, i) => {
          const x = WIDTH / 2 + (i - (rest.length - 1) / 2) * 212;
          return [
            sticker(x, 1180, 82, BLACK),
            emoji(x, 1212, 88, entry.emoji),
            text(x, 1324, f.number(entry.count), {
              size: 44,
              weight: 900,
              anchor: 'middle',
              fill: theme.ink,
            }),
          ];
        }),
        ...m.people.map((person, i) => {
          if (person.emojis.length === 0) return '';
          const y = 1456 + i * 110;
          return (
            text(MARGIN, y, person.name, {
              size: 56,
              fill: theme.ink,
              // The three emojis on the right take about 300.
              maxWidth: 480,
              minSize: 40,
            }) +
            text(WIDTH - MARGIN, y + 4, person.emojis.join(' '), {
              size: 64,
              fill: theme.ink,
              anchor: 'end',
              family: 'emoji',
            })
          );
        }),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = emojiModel(ctx);
    const people = m.people
      .filter((person) => person.emojis.length > 0)
      .map((person) => ctx.t.card.emojis.personAlt(person.name, person.emojis.join(' ')));
    return [ctx.t.card.emojis.alt(m.overall.map(m.item).join(', ')), ...people].join(' ');
  },
};

function topWordModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const top = need(ctx.stats.topWord, 'a top word');
  return {
    // The word itself is left out of the model until it may be shown, so neither the
    // picture nor its description can contain it by accident.
    word: ctx.showTopWord ? top.word : null,
    said: ctx.t.card.topWord.said(top.count, f.number(top.count)),
  };
}

export const topWord: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = topWordModel(ctx);
    const t = ctx.t.card.topWord;
    return frame(
      ctx,
      theme,
      'topWord',
      [
        title(theme, t.kicker),
        ...(m.word === null
          ? [
              bubble(240, 600, 600, 300, ORANGE, BLACK, 'left'),
              sparkle(880, 560, 40, PAPER),
              sparkle(180, 980, 26, YELLOW),
              line(1190, t.secretTitle, 120, theme.accent, 900),
              line(1290, t.secretHint, 52, theme.soft),
            ]
          : [
              burst(210, 660, 160, ORANGE, 160),
              burst(880, 1140, 160, YELLOW, -20),
              `<path d="M${MARGIN - 24} 790L${WIDTH - MARGIN + 24} 740V1010L${MARGIN - 24} 1060Z" fill="${PAPER}"/>`,
              line(970, m.word, 200, BLACK, 900, 780),
            ]),
        line(1450, m.said, 64, theme.ink, 900),
        halftone(MARGIN, 1520, 29, 5, 30, ORANGE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = topWordModel(ctx);
    const t = ctx.t.card.topWord;
    return m.word === null ? t.altSecret(m.said) : t.alt(m.word, m.said);
  },
};

function voiceModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const { count, seconds } = ctx.stats.voice;
  const total = count.me + count.friend;
  const minutes = seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0;
  return {
    total,
    totalLabel: f.number(total),
    talking: ctx.t.card.voice.talking(minutes, f.number(minutes)),
    me: { name: ctx.names.me, value: f.number(count.me) },
    friend: { name: ctx.names.friend, value: f.number(count.friend) },
  };
}

export const voice: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const m = voiceModel(ctx);
    const t = ctx.t.card.voice;
    return frame(
      ctx,
      theme,
      'voice',
      [
        title(theme, t.kicker),
        arrow(880, 420, 64, PAPER),
        waveform(WIDTH / 2, 660, theme.me),
        line(1050, m.totalLabel, 290, theme.accent, 900),
        line(1160, t.unit(m.total), 68, theme.ink, 900),
        line(1250, m.talking, 52, theme.soft),
        legendRow(theme, 1430, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1530, theme.friend, m.friend.name, m.friend.value),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = voiceModel(ctx);
    const describe = (p: { name: string; value: string }) => `${p.name} ${p.value}`;
    return ctx.t.card.voice.alt(
      `${m.totalLabel} ${ctx.t.card.voice.unit(m.total)}`,
      m.talking,
      describe(m.me),
      describe(m.friend),
    );
  },
};

function mediaModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const group = (counts: { me: number; friend: number }, label: (n: number) => string) => ({
    total: f.number(counts.me + counts.friend),
    label: label(counts.me + counts.friend),
    me: f.number(counts.me),
    friend: f.number(counts.friend),
  });
  return {
    photos: group(ctx.stats.photos, ctx.t.card.media.photos),
    stickers: group(ctx.stats.stickers, ctx.t.card.media.stickers),
  };
}

export const media: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const m = mediaModel(ctx);
    const panel = (y: number, tilt: number, group: (typeof m)['photos']) => {
      // One row each, so that two full names fit.
      const person = (rowY: number, value: string, name: string) =>
        text(180, rowY, name, {
          size: 48,
          fill: theme.soft,
          maxWidth: 720 - estimateWidth(value, 56, 900) - 32,
        }) + text(900, rowY, value, { size: 56, weight: 900, anchor: 'end', fill: BLACK });
      return (
        `<g transform="rotate(${tilt} ${WIDTH / 2} ${y + 250})">` +
        `<rect x="146" y="${y + 20}" width="820" height="490" fill="${ORANGE}"/>` +
        `<rect x="130" y="${y}" width="820" height="490" fill="${WHITE}" stroke="${BLACK}" stroke-width="8"/>` +
        line(y + 190, group.total, 180, theme.accent, 900, 740) +
        line(y + 276, group.label, 60, BLACK, 900, 740) +
        `<path d="M200 ${y + 312}H880" stroke="${BLACK}" stroke-width="3"/>` +
        person(y + 384, group.me, ctx.names.me) +
        person(y + 456, group.friend, ctx.names.friend) +
        '</g>'
      );
    };
    return frame(
      ctx,
      theme,
      'media',
      [
        title(theme, ctx.t.card.media.kicker),
        panel(500, -2, m.photos),
        panel(1070, 2, m.stickers),
        sparkle(930, 500, 44, BLACK),
        sparkle(150, 1590, 36, ORANGE),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = mediaModel(ctx);
    const describe = (group: (typeof m)['photos']) =>
      `${group.total} ${group.label} (${ctx.names.me} ${group.me}, ${ctx.names.friend} ${group.friend})`;
    return ctx.t.card.media.alt(describe(m.photos), describe(m.stickers));
  },
};
