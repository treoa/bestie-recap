// Pages about the two side by side: guess who, head to head, the longest silence, each
// one's words, and the word each drew out furthest.

import { duels, quiz, type Duel, type Sender, type WordCount } from '@bestie/core';
import { formatters } from '../i18n/format.ts';
import { box, fade, print, wedge } from './art.ts';
import type { CardContext } from './context.ts';
import { BOTTOM, POSTER, frame, head, line } from './frame.ts';
import { need, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, WIDE, WIDTH, estimateWidth, japanese, round, text } from './svg.ts';
import { BLACK, ORANGE, WHITE, themes } from './theme.ts';

const SIDES: readonly Sender[] = ['me', 'friend'];
const RIGHT_EDGE = WIDTH - MARGIN;
/** As many rows as the page holds. */
const ROWS = 7;

const shown = (ctx: CardContext, duel: Duel, who: Sender) => {
  const f = formatters(ctx.t);
  return duel.id === 'replies' ? f.duration(duel[who]) : f.number(duel[who]);
};

function versusModel(ctx: CardContext) {
  return duels(ctx.stats)
    .slice(0, ROWS)
    .map((duel) => ({
      label: ctx.t.card.versus.labels[duel.id],
      me: shown(ctx, duel, 'me'),
      friend: shown(ctx, duel, 'friend'),
      winner: duel.winner,
    }));
}

export const versus: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const t = ctx.t.card.versus;
    const name = (who: Sender) =>
      text(who === 'me' ? MARGIN : RIGHT_EDGE, 528, ctx.names[who], {
        size: 56,
        weight: WIDE,
        anchor: who === 'me' ? 'start' : 'end',
        fill: BLACK,
        maxWidth: 390,
        minSize: 40,
      });
    const rows = versusModel(ctx).map((row, i) => {
      const top = 562 + i * 154;
      const value = (who: Sender) => {
        const won = row.winner === who;
        const size = won ? 64 : 52;
        const weight = won ? WIDE : 700;
        const width = Math.min(360, estimateWidth(row[who], size, weight));
        const x = who === 'me' ? MARGIN : RIGHT_EDGE;
        const left = who === 'me' ? x - 16 : x - width - 16;
        return (
          (won ? box(left, top + 66, width + 32, 80, BLACK, 6) : '') +
          text(x, top + 124, row[who], {
            size,
            weight,
            anchor: who === 'me' ? 'start' : 'end',
            fill: won ? WHITE : BLACK,
            maxWidth: 360,
          })
        );
      };
      return (
        box(MARGIN, top, CONTENT_WIDTH, 3, BLACK) +
        line(top + 48, row.label, 40, theme.ink, 400) +
        value('me') +
        value('friend')
      );
    });
    return frame(
      ctx,
      'versus',
      theme,
      [
        head(theme, { title: t.title }),
        name('me'),
        name('friend'),
        ...rows,
        line(1670, t.footnote, 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const rows = versusModel(ctx).map((row) =>
      ctx.t.card.versus.row(row.label, ctx.names.me, row.me, ctx.names.friend, row.friend),
    );
    return ctx.t.card.versus.alt(rows.join(' '));
  },
};

function quizModel(ctx: CardContext) {
  return quiz(ctx.stats).map((duel) => ({
    question: ctx.t.card.quiz.questions[duel.id] ?? ctx.t.card.versus.labels[duel.id],
    // Left out of the model until asked for, so that nothing can give it away.
    answer: ctx.showAnswers
      ? {
          name: ctx.names[duel.winner],
          score: ctx.t.card.quiz.score(
            shown(ctx, duel, duel.winner),
            shown(ctx, duel, duel.winner === 'me' ? 'friend' : 'me'),
          ),
        }
      : null,
  }));
}

export const quizCard: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const t = ctx.t.card.quiz;
    const blocks = quizModel(ctx).map(({ question, answer }, i) => {
      const top = 540 + i * 370;
      return (
        text(MARGIN, top, `0${i + 1}`, { size: 40, weight: WIDE, fill: ORANGE }) +
        text(MARGIN, top + 62, question, { size: 48, fill: theme.ink, maxWidth: CONTENT_WIDTH }) +
        (answer
          ? box(MARGIN, top + 96, CONTENT_WIDTH, 210, WHITE, 8) +
            line(top + 200, answer.name, 80, BLACK, WIDE, CONTENT_WIDTH - 80) +
            line(top + 268, answer.score, 40, BLACK, 700, CONTENT_WIDTH - 80)
          : box(MARGIN, top + 96, CONTENT_WIDTH, 210, ORANGE, 8) +
            line(top + 250, '?', 160, BLACK, WIDE))
      );
    });
    return frame(
      ctx,
      'quiz',
      theme,
      [
        head(theme, { title: t.title }),
        text(MARGIN, 444, t.caption, {
          size: 40,
          weight: 400,
          fill: theme.soft,
          maxWidth: CONTENT_WIDTH,
        }),
        ...blocks,
        line(1668, ctx.showAnswers ? t.revealed : t.hint, 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const t = ctx.t.card.quiz;
    const lines = quizModel(ctx).map(({ question, answer }) =>
      answer ? `${question} ${answer.name}, ${answer.score}.` : question,
    );
    return ctx.showAnswers ? t.alt(lines.join(' ')) : t.altHidden(lines.join(' '));
  },
};

function silenceModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const silence = need(ctx.stats.silence, 'a silence');
  const days = Math.floor(silence.hours / 24);
  return {
    days,
    daysLabel: f.number(days),
    name: ctx.names[silence.brokenBy],
    date: f.dayMonth(silence.date),
  };
}

export const silence: Card = {
  svg: (ctx) => {
    const theme = themes.black;
    const t = ctx.t.card.silence;
    const m = silenceModel(ctx);
    return frame(
      ctx,
      'silence',
      theme,
      [
        print('snow', POSTER.x, 500, POSTER.width, 880),
        fade('down', theme.field, POSTER.x, 499, POSTER.width, 220),
        fade('up', theme.field, POSTER.x, 1180, POSTER.width, 201, true),
        box(POSTER.x, 1380, POSTER.width, BOTTOM - 1380, theme.field),
        japanese(880, 700, '静', { size: 190, stroke: WHITE, strokeWidth: 5 }),
        head(theme, { title: t.title, figure: m.daysLabel, caption: t.caption(m.days) }),
        line(1480, m.name, 88, ORANGE, WIDE),
        line(1556, t.broke, 48, theme.ink),
        line(1624, t.on(m.date.toLowerCase()), 40, theme.soft, 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = silenceModel(ctx);
    return ctx.t.card.silence.alt(`${m.daysLabel} ${ctx.t.card.silence.caption(m.days)}`, m.name, m.date);
  },
};

function wordsModel(ctx: CardContext) {
  const { words, ownWord, laughWord } = ctx.stats;
  const open = ctx.showWords;
  const person = (who: Sender) => ({
    name: ctx.names[who],
    // A covered word is left out of the model altogether, as on the word of the year.
    list: words[who].map(({ word, count }) => ({ word: open ? word : null, count })),
    own: open ? ownWord[who] : null,
    laugh: open ? (laughWord[who]?.word ?? null) : null,
    hasOwn: ownWord[who] !== null,
  });
  return { me: person('me'), friend: person('friend') };
}

export const wordsCard: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const t = ctx.t.card.words;
    const f = formatters(ctx.t);
    const m = wordsModel(ctx);
    const width = CONTENT_WIDTH / 2 - 24;
    const column = (who: Sender) => {
      const x = who === 'me' ? MARGIN : WIDTH / 2 + 24;
      const colour = who === 'me' ? ORANGE : BLACK;
      const small = (y: number, value: string, weight = 400) =>
        text(x, y, value, { size: 40, weight, fill: theme.ink, maxWidth: width });
      const own: WordCount | null = m[who].own;
      return (
        text(x, 560, m[who].name, {
          size: 48,
          weight: WIDE,
          fill: theme.ink,
          maxWidth: width,
          minSize: 40,
        }) +
        box(x, 584, width, 10, colour) +
        m[who].list
          .map(({ word, count }, i) => {
            const y = 690 + i * 142;
            return (
              (word === null
                ? box(x, y - 54, width - 40 - i * 34, 62, colour, 6)
                : text(x, y, word, {
                    size: i === 0 ? 72 : 60,
                    weight: 900,
                    fill: theme.ink,
                    maxWidth: width,
                  })) + small(y + 50, t.times(f.number(count)))
            );
          })
          .join('') +
        (m[who].hasOwn
          ? box(x, 1394, width, 3, BLACK) +
            small(1448, t.onlyYou) +
            (own
              ? box(x, 1536, width - 60, 10, ORANGE) +
              text(x, 1524, own.word, {
                size: 60,
                weight: 900,
                fill: theme.ink,
                maxWidth: width,
              }) +
              small(1590, t.times(f.number(own.count)))
              : box(x, 1480, width - 60, 56, BLACK, 6))
          : '') +
        (m[who].laugh ? small(1650, t.laughs(m[who].laugh), 700) : '')
      );
    };
    return frame(
      ctx,
      'words',
      theme,
      [
        head(theme, { title: t.title, caption: ctx.showWords ? t.subtitle : t.secret }),
        column('me'),
        column('friend'),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const t = ctx.t.card.words;
    if (!ctx.showWords) return t.altSecret;
    const m = wordsModel(ctx);
    const say = (who: Sender) =>
      t.personAlt(m[who].name, m[who].list.map(({ word }) => word).join(', '));
    return t.alt(say('me'), say('friend'));
  },
};

function stretchModel(ctx: CardContext) {
  const f = formatters(ctx.t);
  const person = (who: Sender) => {
    const { longest, count } = ctx.stats.stretches[who];
    const word = need(longest, 'a drawn out word');
    return {
      name: ctx.names[who],
      word: ctx.showWords ? word.toUpperCase() : null,
      count: ctx.t.card.stretch.count(count, f.number(count)),
    };
  };
  return { me: person('me'), friend: person('friend') };
}

/** Where the black half begins. */
const SPLIT = 1060;

export const stretchCard: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const t = ctx.t.card.stretch;
    const m = stretchModel(ctx);
    const block = (who: Sender, top: number) => {
      const { name, word, count } = m[who];
      const ink = who === 'me' ? BLACK : WHITE;
      const loud = who === 'me' ? WHITE : ORANGE;
      return (
        text(MARGIN, top, name.toLowerCase(), {
          size: 48,
          weight: 400,
          spacing: 6,
          fill: ink,
          maxWidth: CONTENT_WIDTH,
        }) +
        (word === null
          ? box(MARGIN, top + 62, CONTENT_WIDTH, 190, who === 'me' ? BLACK : ORANGE, 8) +
            line(top + 188, t.secret, 80, who === 'me' ? WHITE : BLACK, WIDE, CONTENT_WIDTH - 60)
          : line(top + 220, word, 210, loud, WIDE)) +
        text(MARGIN, top + 340, count, {
          size: 40,
          weight: 400,
          fill: ink,
          maxWidth: CONTENT_WIDTH,
        })
      );
    };
    return frame(
      ctx,
      'stretch',
      theme,
      [
        box(POSTER.x, SPLIT, POSTER.width, BOTTOM - SPLIT, BLACK),
        head(theme, { title: t.title, caption: t.subtitle }),
        wedge(850, 560, 920, 500, 13, BLACK),
        wedge(866, 600, 956, 580, 13, WHITE),
        wedge(230, SPLIT, 130, SPLIT + 50, 16, ORANGE),
        ...SIDES.map((who, i) => block(who, round(600 + i * 620))),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const t = ctx.t.card.stretch;
    const m = stretchModel(ctx);
    const say = (who: Sender) => {
      const { name, word, count } = m[who];
      return word === null ? `${name}: ${count}.` : t.personAlt(name, word, count);
    };
    return t.alt(say('me'), say('friend'));
  },
};
