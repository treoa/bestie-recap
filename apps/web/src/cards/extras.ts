// Cards for the small things: emojis, the word of the year, voice notes, photos and stickers.

import { formatters } from '../i18n/format.ts';
import { bauble, gift, mandarin, sparkle, waveform } from './art.ts';
import type { CardContext } from './context.ts';
import { frame, kicker, line } from './frame.ts';
import { legendRow, need, type Card } from './parts.ts';
import { MARGIN, WIDTH, text } from './svg.ts';
import { themes } from './theme.ts';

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
    const theme = themes.berry;
    const f = formatters(ctx.t);
    const m = emojiModel(ctx);
    const t = ctx.t.card.emojis;
    const rest = m.overall.slice(1, 5);
    const emoji = (x: number, y: number, size: number, value: string) =>
      text(x, y, value, { size, fill: theme.ink, anchor: 'middle', family: 'emoji' });
    const fills = ['#fff5e6', '#ffd9a8', '#c9f0e2', '#e6dbff'];

    return frame(
      ctx,
      theme,
      101,
      [
        kicker(theme, t.kicker),
        line(480, t.title, 52, theme.soft),
        bauble(WIDTH / 2, 800, 220, 510, '#fff5e6', theme.soft),
        emoji(WIDTH / 2, 884, 240, m.first.emoji),
        line(1105, m.item(m.first), 64, theme.ink, 700),
        ...rest.flatMap((entry, i) => {
          const x = WIDTH / 2 + (i - (rest.length - 1) / 2) * 228;
          return [
            bauble(x, 1280, 90, 1135, fills[i] ?? '#fff5e6', theme.soft),
            emoji(x, 1314, 96, entry.emoji),
            text(x, 1436, f.number(entry.count), {
              size: 48,
              weight: 700,
              anchor: 'middle',
              fill: theme.ink,
            }),
          ];
        }),
        ...m.people.map((person, i) => {
          if (person.emojis.length === 0) return '';
          const y = 1554 + i * 106;
          return (
            text(MARGIN, y, person.name, {
              size: 56,
              weight: 700,
              fill: theme.ink,
              maxWidth: 560,
              minSize: 52,
            }) +
            text(WIDTH - MARGIN, y + 4, person.emojis.join(' '), {
              size: 68,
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
    const theme = themes.pine;
    const m = topWordModel(ctx);
    const t = ctx.t.card.topWord;
    return frame(
      ctx,
      theme,
      113,
      [
        kicker(theme, t.kicker),
        gift(WIDTH / 2, 530, m.word !== null),
        ...(m.word === null
          ? [
              sparkle(190, 640, 30, theme.accent),
              sparkle(900, 760, 22, theme.ink),
              line(1250, t.secretTitle, 130, theme.accent, 800),
              line(1350, t.secretHint, 56, theme.soft),
            ]
          : [
              sparkle(170, 600, 46, theme.accent),
              sparkle(900, 540, 34, theme.ink),
              sparkle(880, 900, 44, theme.accent),
              sparkle(200, 930, 24, theme.ink),
              line(1290, m.word, 210, theme.accent, 800),
            ]),
        line(1500, m.said, 64, theme.ink, 700),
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
    const theme = themes.plum;
    const m = voiceModel(ctx);
    const t = ctx.t.card.voice;
    return frame(
      ctx,
      theme,
      127,
      [
        kicker(theme, t.kicker),
        waveform(WIDTH / 2, 650, theme.me),
        line(1070, m.totalLabel, 290, theme.accent, 800),
        line(1180, t.unit(m.total), 72, theme.ink, 700),
        line(1300, m.talking, 60, theme.soft),
        legendRow(theme, 1490, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1600, theme.friend, m.friend.name, m.friend.value),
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
    const theme = themes.tangerine;
    const m = mediaModel(ctx);
    const paper = '#fff8ee';
    const panel = (y: number, tilt: number, group: (typeof m)['photos']) => {
      const person = (x: number, value: string, name: string) =>
        text(x, y + 424, value, { size: 72, weight: 800, anchor: 'middle', fill: theme.ink }) +
        text(x, y + 490, name, {
          size: 44,
          anchor: 'middle',
          fill: theme.soft,
          maxWidth: 370,
        });
      return (
        `<g transform="rotate(${tilt} ${WIDTH / 2} ${y + 270})">` +
        `<rect x="112" y="${y + 14}" width="872" height="530" rx="40" fill="#b9501a" opacity="0.35"/>` +
        `<rect x="104" y="${y}" width="872" height="530" rx="40" fill="${paper}"/>` +
        line(y + 204, group.total, 210, '#a5380a', 800, 780) +
        line(y + 306, group.label, 64, theme.ink, 700, 780) +
        `<path d="M200 ${y + 340}H880" stroke="#e7c3a6" stroke-width="4"/>` +
        person(340, group.me, ctx.names.me) +
        person(740, group.friend, ctx.names.friend) +
        '</g>'
      );
    };
    return frame(
      ctx,
      theme,
      131,
      [
        kicker(theme, ctx.t.card.media.kicker),
        panel(500, -2.5, m.photos),
        panel(1120, 2.5, m.stickers),
        mandarin(930, 530, 66, 18),
        mandarin(150, 1150, 56, -20),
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
