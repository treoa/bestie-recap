import { availableCards, computeRecap, type RecapStats } from '@bestie/core';
import { describe, expect, it } from 'vitest';
import { describeCard, renderCard } from '../src/cards/index.ts';
import { COVER_LOOK } from '../src/cards/cover.ts';
import { FOOTER_WIDTH } from '../src/cards/frame.ts';
import { CONTENT_WIDTH, cleanText, estimateWidth, fitText } from '../src/cards/svg.ts';
import { LARGE_TEXT, themes } from '../src/cards/theme.ts';
import { en } from '../src/i18n/en.ts';
import { PRINTS } from '../src/cards/prints.ts';
import { contrast } from './contrast.ts';
import {
  STAND_IN,
  allCards,
  allPages,
  build,
  everything,
  hugeStats,
  said,
  sample,
  shows,
} from './helpers.ts';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (value: string) =>
  value.replace(/&(\w+);/g, (match, name: string) => ENTITIES[name] ?? match);

/** Every drawn string that carries meaning, outlined or not. Ornament is left out. */
function textElements(svg: string) {
  const pattern = /<g data-text="([^"]*)" ([^>]*)>|<text ([^>]*)>([^<]*)<\/text>/g;
  return Array.from(svg.matchAll(pattern))
    .map(([, outlined, groupAttributes, textAttributes, textContent]) => {
      const attributes = groupAttributes ?? textAttributes ?? '';
      const attribute = (name: string) => new RegExp(`${name}="([^"]*)"`).exec(attributes)?.[1];
      const size = Number(attribute('data-size') ?? attribute('font-size'));
      const content = decode(outlined ?? textContent ?? '');
      const drawn = attribute('data-width');
      return {
        content,
        size,
        fill: attribute('fill') ?? '',
        decor: attributes.includes('data-decor'),
        width: drawn
          ? Number(drawn)
          : estimateWidth(
              content,
              size,
              Number(attribute('font-weight')),
              Number(attribute('letter-spacing') ?? 0),
            ),
      };
    })
    .filter((element) => !element.decor);
}

describe('card renderers', () => {
  it('cover all twenty cards with the demo chat, after a cover page', () => {
    expect(allCards).toHaveLength(20);
    expect(allPages).toEqual(['cover', ...allCards]);
  });

  it('draw a self-contained 1080x1920 SVG with nothing the CSP or a canvas would reject', () => {
    for (const { id, svg, alt } of everything(build())) {
      expect(svg, id).toMatch(
        /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1080" height="1920" viewBox="0 0 1080 1920">/,
      );
      expect(svg, id).toMatch(/<\/svg>$/);
      expect(svg, id).not.toMatch(/<style|\sstyle=|<script|<foreignObject|xlink:|@import/i);
      // Pictures travel inside the card: nothing points anywhere else.
      const links = Array.from(svg.matchAll(/href="([^"]*)"/g), ([, href]) => href);
      expect(links.length, id).toBeGreaterThan(0);
      expect(new Set(links), id).toEqual(new Set([STAND_IN]));
      // Every url() points inside the same document.
      for (const url of svg.match(/url\([^)]*\)/g) ?? []) expect(url, id).toMatch(/^url\(#[a-z]+\)$/);
      expect(svg, id).not.toMatch(/undefined|NaN|\[object|Infinity/);
      expect(alt.length, id).toBeGreaterThan(20);
      expect(alt, id).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('carry only the pictures made by the build script', () => {
    const ours = new Set(Object.values(PRINTS).map((print) => print.href));
    for (const id of allPages) {
      for (const [, href] of renderCard(id, build()).matchAll(/href="([^"]*)"/g)) {
        expect(ours.has(href ?? ''), id).toBe(true);
      }
    }
    for (const href of ours) expect(href).toMatch(/^data:image\/(png|jpeg);base64,[\w+/=]+$/);
  });

  it('give the same picture every time', () => {
    for (const id of allPages) expect(renderCard(id, build())).toBe(renderCard(id, build()));
  });

  it('name the app once at the top, and say when a chat is made up', () => {
    for (const { id, svg } of everything(build({ demo: true }))) {
      expect(svg.split(`data-text="${en.card.brand}"`).length, id).toBe(2);
      expect(shows(svg, en.card.demoFooter), id).toBe(true);
    }
    for (const { id, svg } of everything(build({ demo: false }))) {
      expect(shows(svg, en.card.brand), id).toBe(true);
      expect(svg, id).not.toContain(en.card.demoFooter);
    }
  });

  it('never quote a message', () => {
    // Single words may legitimately appear (the top word, emoji), whole lines never.
    const lines = new Set(
      sample.messages.flatMap((m) =>
        m.text && m.text.length > 9 && m.text.includes(' ') ? [m.text] : [],
      ),
    );
    expect(lines.size).toBeGreaterThan(10);
    const output = everything(build({ showWords: true }))
      .map((card) => card.svg + card.alt)
      .join('\n');
    for (const line of lines) expect(output).not.toContain(line);
  });
});

describe('thin and lopsided data', () => {
  // Thirty days of one person talking to themselves at 01:00: no replies, no emoji, no media.
  const monologue = computeRecap(
    Array.from({ length: 30 }, (_, i) => ({
      id: i + 1,
      timestamp: Date.UTC(2026, 0, i + 1, 20),
      sender: 'me' as const,
      kind: 'text' as const,
      text: 'hello',
    })),
    { period: sample.period, timeZone: sample.timeZone },
  );

  it('draws every card core offers for a one-sided chat', () => {
    const cards = availableCards(monologue);
    expect(cards).toContain('starters');
    expect(cards).not.toContain('replyTime');
    for (const { id, svg, alt } of everything(build({ stats: monologue }), cards)) {
      expect(svg + alt, id).not.toMatch(/undefined|NaN|\[object|Infinity/);
    }
    expect(shows(renderCard('starters', build({ stats: monologue })), '100%')).toBe(true);
  });

  it('counts a single message in the singular, in pictures and descriptions', () => {
    const one = { ...hugeStats, total: 1, bySender: { me: 1, friend: 0 } };
    expect(shows(renderCard('totals', build({ stats: one })), 'message')).toBe(true);
    expect(describeCard('totals', build({ stats: one }))).toMatch(/^1 message in 2026\./);
  });

  it('calls a draw a draw', () => {
    const even = {
      ...hugeStats,
      conversations: { total: 8, startedBy: { me: 4, friend: 4 } },
      replyTime: {
        me: { medianSeconds: 90, samples: 5 },
        // Differs by less than the printed precision.
        friend: { medianSeconds: 90.4, samples: 5 },
      },
    };
    expect(renderCard('starters', build({ stats: even }))).toContain(en.card.starters.tieTitle);
    expect(renderCard('replyTime', build({ stats: even }))).toContain(en.card.replyTime.tieTitle);
  });
});

describe('escaping', () => {
  const nasty = `<b>&"'\u0000\u0008\u000B\uD800x\uDC00\uFFFE\uFFFF\u202Eevil`;

  it('turns markup in either name into text', () => {
    const context = build({ me: '<script>alert(1)</script>', friend: nasty });
    for (const { id, svg } of everything(context)) {
      expect(svg, id).not.toContain('<script');
      expect(svg, id).not.toContain('<b>');
      // Every ampersand left in the markup starts one of the five entities.
      expect(svg.replace(/&(amp|lt|gt|quot|apos);/g, ''), id).not.toContain('&');
    }
    expect(renderCard('totals', context)).toContain('&lt;b&gt;&amp;&quot;&apos;xevil');
  });

  it('drops code points that would make the image unreadable', () => {
    for (const { id, svg } of everything(build({ friend: nasty, showWords: true }))) {
      // eslint-disable-next-line no-control-regex -- proving their absence is the point
      expect(svg, id).not.toMatch(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF\u202E]/);
      // Throws on a lone surrogate, which is also what the data URL would do.
      expect(() => encodeURIComponent(svg), id).not.toThrow();
    }
  });

  it('keeps emoji built from surrogate pairs and joiners', () => {
    expect(cleanText('Dana 👨‍👩‍👧 🇰🇿 👍🏽')).toBe('Dana 👨‍👩‍👧 🇰🇿 👍🏽');
  });

  it('escapes the top word too', () => {
    const stats = { ...hugeStats, topWord: said('<svg onload=x>&', 9) };
    const svg = renderCard('topWord', build({ stats, showWords: true }));
    expect(svg).toContain('&lt;svg onload=x&gt;&amp;');
    expect(svg).not.toContain('<svg onload');
  });
});

describe('long names and large numbers', () => {
  const names = [
    { me: 'Александра-Виктория Константинопольская', friend: 'W'.repeat(128) },
    { me: 'Жұлдызайым Әбдіқадырқызы', friend: '👨‍👩‍👧‍👦'.repeat(40) },
    { me: 'm'.repeat(200), friend: '漢'.repeat(64) },
  ];

  it.each(names)('keep every line within the card width ($me)', ({ me, friend }) => {
    for (const { id, svg } of everything(
      build({ me, friend, stats: hugeStats, showWords: true }),
    )) {
      for (const element of textElements(svg)) {
        // The pair of names is below the poster and may run wider than its contents.
        const room = element.content.includes(' & ') ? FOOTER_WIDTH : CONTENT_WIDTH;
        expect(element.width, `${id}: ${element.content}`).toBeLessThanOrEqual(room);
        expect(element.size, `${id}: ${element.content}`).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('keeps two ordinary full names whole, below the poster and beside their figures', () => {
    const me = 'Aigerim Nurlanova';
    const friend = 'Daniyar Akhmetov';
    // Below the poster the names are set in lower case.
    for (const { id, svg } of everything(build({ me, friend }))) {
      expect(shows(svg, `${me} &amp; ${friend}`.toLowerCase()), id).toBe(true);
    }
    for (const id of ['totals', 'starters', 'voice', 'emojis', 'media'] as const) {
      const svg = renderCard(id, build({ me, friend }));
      expect(shows(svg, me), id).toBe(true);
      expect(shows(svg, friend), id).toBe(true);
    }
  });

  it('cut with an ellipsis on a grapheme boundary', () => {
    const fitted = fitText('👨‍👩‍👧‍👦'.repeat(30), 500, 100, 60);
    expect(fitted.size).toBe(60);
    expect(fitted.value).toMatch(/^(👨‍👩‍👧‍👦)+…$/u);
  });

  it('shrink before cutting, and leave short text alone', () => {
    expect(fitText('Dana', 900, 112, 72)).toEqual({ value: 'Dana', size: 112 });
    const shrunk = fitText('Konstantinopolsky', 900, 112, 72);
    expect(shrunk.value).toBe('Konstantinopolsky');
    expect(shrunk.size).toBeLessThan(112);
  });
});

describe('accent colours', () => {
  // Where one has less than 4.5:1 against its ground, WCAG accepts it for large text only.
  const weak = Object.values(themes).filter((theme) => contrast(theme.accent, theme.field) < 4.5);

  it('include at least the two orange pairs', () => {
    expect(weak.map((theme) => theme.name).sort()).toEqual(['orange', 'paper']);
  });

  it.each(weak)('$name: are never used for small text', (theme) => {
    let checked = 0;
    for (const { id, svg } of everything(build({ stats: hugeStats, showWords: true }))) {
      // Every poster says which theme it is printed in.
      if (!svg.includes(`data-theme="${theme.name}"`)) continue;
      for (const element of textElements(svg)) {
        if (element.fill !== theme.accent) continue;
        checked++;
        expect(element.size, `${id}: ${element.content}`).toBeGreaterThanOrEqual(LARGE_TEXT);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe('the friend name', () => {
  // A name that appears nowhere else, so any hit is a leak. Below the poster it is set in
  // lower case, so the search ignores case.
  const real = 'Zhanserik';
  const has = (value: string, name: string) => value.toLowerCase().includes(name.toLowerCase());

  it('is shown when nothing is chosen', () => {
    const cards = everything(build({ friend: real }));
    for (const { id, svg } of cards) expect(has(svg, real), id).toBe(true);
  });

  // The pair below the poster is on every card, so it shows what stands in for the name.
  const pair = (svg: string, friend: string) =>
    shows(svg, `${sample.me} &amp; ${friend}`.toLowerCase());

  it('never appears once hidden, in pictures or descriptions', () => {
    for (const { id, svg, alt } of everything(build({ friend: real, mode: 'hidden' }))) {
      expect(has(svg + alt, real), id).toBe(false);
      expect(pair(svg, en.hiddenName), id).toBe(true);
    }
  });

  it('is replaced by the nickname everywhere', () => {
    const context = build({ friend: real, mode: 'nickname', nickname: 'Partner' });
    for (const { id, svg, alt } of everything(context)) {
      expect(has(svg + alt, real), id).toBe(false);
      expect(pair(svg, 'Partner'), id).toBe(true);
    }
  });

  it('stays hidden when the nickname is left blank', () => {
    for (const { id, svg, alt } of everything(
      build({ friend: real, mode: 'nickname', nickname: '   ' }),
    )) {
      expect(has(svg + alt, real), id).toBe(false);
      expect(pair(svg, en.hiddenName), id).toBe(true);
    }
  });
});

describe('the top word', () => {
  const stats = { ...hugeStats, topWord: said('zharaysyn', 77) };

  it('is absent from every picture and description until switched on', () => {
    for (const { id, svg, alt } of everything(build({ stats }))) {
      expect((svg + alt).toLowerCase(), id).not.toContain('zharaysyn');
    }
    expect(renderCard('topWord', build({ stats }))).toContain(en.card.topWord.secretTitle);
  });

  it('leaves no trace in the lettering while hidden', () => {
    // Letters are outlines, so a name search cannot find them: the page must instead be
    // the very same whatever the word is.
    const other = { ...hugeStats, topWord: said('coffee', 77) };
    expect(renderCard('topWord', build({ stats }))).toBe(
      renderCard('topWord', build({ stats: other })),
    );
  });

  it('appears on its own card only, once switched on', () => {
    for (const { id, svg, alt } of everything(build({ stats, showWords: true }))) {
      expect(svg.includes('zharaysyn'), id).toBe(id === 'topWord');
      expect(alt.includes('zharaysyn'), id).toBe(id === 'topWord');
    }
  });

  it.each(['coffee', 'достопримечательность', '漢字漢字'])(
    'is printed plainly as well as in flowing letters (%s)',
    (word) => {
      const svg = renderCard(
        'topWord',
        build({ stats: { ...hugeStats, topWord: said(word, 9) }, showWords: true }),
      );
      const plain = textElements(svg).filter((element) => element.content.startsWith(word.slice(0, 3)));
      expect(plain.length).toBeGreaterThan(0);
    },
  );
});

describe('the top word while the name is hidden', () => {
  // Any word could be the name in another spelling or a pet form, so none is shown.
  const stats = { ...hugeStats, topWord: said('zharaysyn', 77) };

  it.each(['nickname', 'hidden'] as const)('stays covered when the name is %s', (mode) => {
    const context = build({ stats, showWords: true, mode, nickname: 'Partner' });
    expect(context.wordHeld).toBe(true);
    for (const { id, svg, alt } of everything(context)) {
      expect(svg.includes('zharaysyn') || alt.includes('zharaysyn'), id).toBe(false);
    }
  });

  it('is shown under the real name', () => {
    const context = build({ stats, showWords: true });
    expect(context.wordHeld).toBe(false);
    expect(renderCard('topWord', context)).toContain('zharaysyn');
  });
});

describe('words of each, on their own pages', () => {
  const listed = (word: string) =>
    Array.from({ length: 5 }, (_, i) => ({ word: `${word}${'x'.repeat(i)}`, count: 9 }));
  const of = (word: string): RecapStats => ({
    ...hugeStats,
    words: { me: listed(word), friend: listed(word) },
    ownWord: { me: { word, count: 9 }, friend: { word, count: 9 } },
    laughWord: { me: { word, count: 9 }, friend: { word, count: 9 } },
    stretches: { me: { count: 9, longest: word }, friend: { count: 9, longest: word } },
  });
  const secret = 'zharaysyn';
  const has = (card: { svg: string; alt: string }) =>
    (card.svg + card.alt).toLowerCase().includes(secret);

  it('are nowhere until switched on, and then on those two pages only', () => {
    for (const card of everything(build({ stats: of(secret) }))) {
      expect(has(card), card.id).toBe(false);
    }
    for (const card of everything(build({ stats: of(secret), showWords: true }))) {
      expect(has(card), card.id).toBe(card.id === 'words' || card.id === 'stretch');
    }
  });

  it.each(['words', 'stretch'] as const)('leave no trace in the %s lettering while covered', (id) => {
    expect(renderCard(id, build({ stats: of(secret) }))).toBe(
      renderCard(id, build({ stats: of('coffee') })),
    );
  });

  it.each(['nickname', 'hidden'] as const)('stay covered when the name is %s', (mode) => {
    const context = build({ stats: of(secret), showWords: true, mode, nickname: 'Partner' });
    for (const card of everything(context)) expect(has(card), card.id).toBe(false);
  });
});

describe('the guessing page', () => {
  const page = (showAnswers: boolean) => {
    const context = build({ showAnswers });
    return renderCard('quiz', context) + describeCard('quiz', context);
  };

  it('gives nothing away until asked', () => {
    // The pair below the poster is set in lower case, so a capital means an answer.
    for (const name of [sample.me, sample.friend]) expect(page(false)).not.toContain(name);
    expect(page(false)).toContain('data-text="?"');
    expect([sample.me, sample.friend].some((name) => page(true).includes(name))).toBe(true);
    expect(page(true)).not.toContain('data-text="?"');
  });

  it('asks three questions', () => {
    const asked = Object.values(en.card.quiz.questions).filter((q) => shows(page(false), q));
    expect(asked).toHaveLength(3);
  });
});

describe('the word on the cover', () => {
  const quiet: RecapStats = {
    ...hugeStats,
    total: 1000,
    laughs: { me: 0, friend: 0 },
    longestStreak: { days: 4, from: '2026-01-01', to: '2026-01-04' },
    voice: { count: { me: 0, friend: 0 }, seconds: 0 },
    byHour: hugeStats.byHour.map((_, hour) => (hour === 12 ? 1000 : 0)),
    // Spread evenly over the year and the week, with no photos, big day or long silence.
    byMonth: [84, 84, 84, 83, 83, 83, 83, 83, 84, 83, 83, 83],
    byWeekday: [143, 143, 143, 143, 143, 143, 142],
    photos: { me: 0, friend: 0 },
    busiestDay: { date: '2026-09-30', count: 20 },
    silence: null,
  };
  const cover = (stats: RecapStats) => renderCard('cover', build({ stats }));

  it('follows the pair’s own numbers', () => {
    expect(shows(cover(quiet), 'tomo') && shows(cover(quiet), 'friend')).toBe(true);
    const laughing = { ...quiet, laughs: { me: 60, friend: 40 } };
    expect(shows(cover(laughing), 'warai') && shows(cover(laughing), 'laughter')).toBe(true);
    expect(shows(cover(laughing), '100 messages')).toBe(true);
    expect(describeCard('cover', build({ stats: laughing }))).toContain('warai, laughter');
  });

  it('has a print of its own for every word', () => {
    const prints = Object.values(COVER_LOOK).map((look) => look.print);
    expect(new Set(prints).size).toBe(prints.length);
  });
});

describe('the two new cards', () => {
  it('draw a square for every day of the year so far, and ring the streak', () => {
    const svg = renderCard('days', build());
    const squares = svg.match(/<rect [^>]*width="3[35]" height="3[35]" rx="6"/g) ?? [];
    expect(squares).toHaveLength(365);
  });

  it('give each of the two a word of their own', () => {
    const stats = {
      ...hugeStats,
      conversations: { total: 100, startedBy: { me: 20, friend: 80 } },
    };
    const svg = renderCard('habits', build({ stats }));
    expect(shows(svg, 'iidashippe')).toBe(true);
    expect(shows(svg, 'oshaberi')).toBe(true);
    expect(describeCard('habits', build({ stats }))).toContain('Dana is iidashippe');
  });
});
