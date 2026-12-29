// Pages for the small things: emojis, the word of the year, voice notes, photos and stickers.

import { FACES } from './glyphs.ts';
import { formatters } from '../i18n/format.ts';
import { box, waveform } from './art.ts';
import type { CardContext } from './context.ts';
import { POSTER, RIGHT, frame, head, line } from './frame.ts';
import { liquid } from './lettering.ts';
import { legendRow, need, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDTH, column, covered, estimateWidth, text } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE, themes, type Theme } from './theme.ts';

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
    const theme = themes.paper;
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
      'emojis',
      theme,
      [
        head(theme, { title: t.title, caption: t.subtitle }),
        sticker(WIDTH / 2, 750, 200, ORANGE),
        emoji(WIDTH / 2, 830, 220, m.first.emoji),
        // The emoji is the picture above, and leaving it out keeps the line in our lettering.
        line(1050, m.item(m.first).replace(m.first.emoji, '').trim(), 60, theme.ink, 900),
        ...rest.flatMap((entry, i) => {
          const x = WIDTH / 2 + (i - (rest.length - 1) / 2) * 212;
          return [
            sticker(x, 1190, 82, BLACK),
            emoji(x, 1222, 88, entry.emoji),
            text(x, 1340, f.number(entry.count), {
              size: 44,
              weight: 900,
              anchor: 'middle',
              fill: theme.ink,
            }),
          ];
        }),
        ...m.people.map((person, i) => {
          if (person.emojis.length === 0) return '';
          const y = 1490 + i * 120;
          return (
            text(MARGIN, y, person.name, {
              size: 56,
              weight: 400,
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
  const peak = top.byMonth.indexOf(Math.max(...top.byMonth));
  return {
    // The word itself is left out of the model until it may be shown, so neither the
    // picture nor its description can contain it by accident.
    word: ctx.showWords ? top.word : null,
    said: ctx.t.card.topWord.said(top.count, f.number(top.count)),
    bySender: top.bySender,
    byMonth: top.byMonth,
    peak,
    peakName: f.monthName(peak),
  };
}

/** Longer words are squeezed beyond reading, so they are only printed plainly. */
const LIQUID_LETTERS = 12;
const WORD_TOP = 236;
const WORD_HEIGHT = 564;

/**
 * The word, or a closed black box while it is still a secret. It is always readable once
 * in plain letters: the flowing ones are only a picture of it.
 */
function wordArt(ctx: CardContext, word: string | null, said: Theme): string {
  const t = ctx.t.card.topWord;
  if (word === null) {
    return (
      box(POSTER.x, WORD_TOP, POSTER.width, WORD_HEIGHT, BLACK) +
      line(540, t.secretTitle, 130, WHITE, 900) +
      line(640, t.secretHint, 48, '#cfc8bc', 400)
    );
  }
  const capitals = word.toUpperCase();
  if (Array.from(capitals).length <= LIQUID_LETTERS && covered(capitals, FACES[900])) {
    const flow = { left: POSTER.x, width: POSTER.width, top: WORD_TOP, rowHeight: 132 };
    return liquid(capitals, { ...flow, gap: 12, rows: 4 }, ORANGE) + line(920, word, 120, said.ink, 900);
  }
  return (
    box(POSTER.x, WORD_TOP, POSTER.width, WORD_HEIGHT, BLACK) +
    line(560, word, 170, WHITE, 900, CONTENT_WIDTH, 56)
  );
}

export const topWord: Card = {
  svg: (ctx) => {
    const f = formatters(ctx.t);
    const theme = themes.paper;
    const m = topWordModel(ctx);
    const t = ctx.t.card.topWord;
    const { me, friend } = m.bySender;
    const inner = { left: MARGIN, width: WIDTH - MARGIN * 2 };
    const cut = inner.left + (inner.width * me) / Math.max(1, me + friend);
    // The count is at the outer edge and the name takes what room is left beside it.
    const share = (x: number, anchor: 'start' | 'end', count: number, name: string) => {
      const value = f.number(count);
      const taken = estimateWidth(value, 40, 700) + 16;
      const style = { size: 40, weight: 700, anchor, fill: BLACK } as const;
      return (
        text(x, 1218, value, style) +
        text(anchor === 'start' ? x + taken : x - taken, 1218, name.toLowerCase(), {
          ...style,
          maxWidth: 400 - taken,
        })
      );
    };
    const peakCount = Math.max(1, m.byMonth[m.peak] ?? 1);
    return frame(
      ctx,
      'topWord',
      null,
      [
        text(WIDTH / 2, 196, t.title, {
          size: 40,
          weight: 400,
          spacing: 12,
          anchor: 'middle',
          fill: BLACK,
          maxWidth: 900,
        }),
        wordArt(ctx, m.word, theme),
        line(1000, m.said, 56, theme.ink),
        line(1060, t.mostUsed, 40, theme.soft, 400),
        box(inner.left, 1120, Math.max(0, cut - inner.left - 4), 40, ORANGE),
        box(cut + 4, 1120, Math.max(0, inner.left + inner.width - cut - 4), 40, BLACK),
        share(inner.left, 'start', me, ctx.names.me),
        share(RIGHT - 54, 'end', friend, ctx.names.friend),
        ...m.byMonth.flatMap((count, i) => {
          const x = MARGIN + i * 70 + 7;
          return [
            column(x, 1560, 56, (260 * count) / peakCount, i === m.peak ? ORANGE : BLACK),
            text(x + 28, 1614, f.monthLetter(i), {
              size: 40,
              weight: 400,
              anchor: 'middle',
              fill: BLACK,
            }),
          ];
        }),
        line(1686, t.peak(m.peakName.toLowerCase()), 40, theme.ink),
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
      'voice',
      theme,
      [
        head(theme, { title: t.title }),
        waveform(WIDTH / 2, 660, theme.me),
        line(1050, m.totalLabel, 290, theme.accent, 900),
        line(1160, t.unit(m.total), 68, theme.ink, 900),
        line(1250, m.talking, 52, theme.soft, 400),
        legendRow(theme, 1440, theme.me, m.me.name, m.me.value),
        legendRow(theme, 1540, theme.friend, m.friend.name, m.friend.value),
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
    const theme = themes.orange;
    const m = mediaModel(ctx);
    const panel = (y: number, tilt: number, group: (typeof m)['photos']) => {
      // One row each, so that two full names fit.
      const person = (rowY: number, value: string, name: string) =>
        text(180, rowY, name, {
          size: 48,
          weight: 400,
          fill: BLACK,
          maxWidth: 720 - estimateWidth(value, 56, 900) - 32,
        }) + text(900, rowY, value, { size: 56, weight: 900, anchor: 'end', fill: BLACK });
      return (
        `<g transform="rotate(${tilt} ${WIDTH / 2} ${y + 250})">` +
        box(146, y + 20, 820, 490, BLACK) +
        `<rect x="130" y="${y}" width="820" height="490" fill="${PAPER}" stroke="${BLACK}" stroke-width="8"/>` +
        line(y + 190, group.total, 180, BLACK, 900, 740) +
        line(y + 276, group.label, 60, BLACK, 700, 740) +
        box(200, y + 310, 680, 4, ORANGE) +
        person(y + 384, group.me, ctx.names.me) +
        person(y + 456, group.friend, ctx.names.friend) +
        '</g>'
      );
    };
    return frame(
      ctx,
      'media',
      theme,
      [
        head(theme, { title: ctx.t.card.media.title }),
        panel(500, -2, m.photos),
        panel(1100, 2, m.stickers),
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
