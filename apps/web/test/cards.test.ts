import { availableCards, computeRecap } from '@bestie/core';
import { describe, expect, it } from 'vitest';
import { describeCard, renderCard } from '../src/cards/index.ts';
import { FOOTER_WIDTH } from '../src/cards/frame.ts';
import { CONTENT_WIDTH, cleanText, estimateWidth, fitText } from '../src/cards/svg.ts';
import { LARGE_TEXT, themes } from '../src/cards/theme.ts';
import { en } from '../src/i18n/en.ts';
import { allCards, allPages, build, everything, hugeStats, sample, shows } from './helpers.ts';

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
  it('cover all thirteen cards with the demo chat, after a cover page', () => {
    expect(allCards).toHaveLength(13);
    expect(allPages).toEqual(['cover', ...allCards]);
  });

  it('draw a self-contained 1080x1920 SVG with nothing the CSP or a canvas would reject', () => {
    for (const { id, svg, alt } of everything(build())) {
      expect(svg, id).toMatch(
        /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1080" height="1920" viewBox="0 0 1080 1920">/,
      );
      expect(svg, id).toMatch(/<\/svg>$/);
      expect(svg, id).not.toMatch(/<style|\sstyle=|<script|<foreignObject|<image|href=|@import/i);
      // Every url() points inside the same document.
      for (const url of svg.match(/url\([^)]*\)/g) ?? []) expect(url, id).toMatch(/^url\(#[a-z]+\)$/);
      expect(svg, id).not.toMatch(/undefined|NaN|\[object|Infinity/);
      expect(alt.length, id).toBeGreaterThan(20);
      expect(alt, id).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('give the same picture every time', () => {
    for (const id of allPages) expect(renderCard(id, build())).toBe(renderCard(id, build()));
  });

  it('stamp every demo card, and only demo cards', () => {
    for (const { id, svg } of everything(build({ demo: true }))) {
      expect(shows(svg, en.card.demoStamp), id).toBe(true);
      expect(shows(svg, en.card.demoFooter), id).toBe(true);
    }
    for (const { id, svg } of everything(build({ demo: false }))) {
      expect(svg, id).not.toContain('DEMO');
      expect(svg, id).not.toContain(en.card.demoFooter);
    }
  });

  it('never quote a message', () => {
    // Single words may legitimately appear (the top word, emoji), whole lines never.
    const lines = new Set(
      sample.messages.flatMap((m) => (m.text && m.text.length > 9 ? [m.text] : [])),
    );
    expect(lines.size).toBeGreaterThan(10);
    const output = everything(build({ showTopWord: true }))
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
    for (const { id, svg } of everything(build({ friend: nasty, showTopWord: true }))) {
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
    const stats = { ...hugeStats, topWord: { word: '<svg onload=x>&', count: 9 } };
    const svg = renderCard('topWord', build({ stats, showTopWord: true }));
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
      build({ me, friend, stats: hugeStats, showTopWord: true }),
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
    for (const { id, svg } of everything(build({ me, friend }))) {
      expect(shows(svg, `${me} &amp; ${friend}`), id).toBe(true);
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
  // They meet 3:1 and no more, which WCAG accepts for large text only.
  it.each(Object.entries(themes))('%s: are never used for small text', (_name, theme) => {
    for (const { id, svg } of everything(build({ stats: hugeStats, showTopWord: true }))) {
      // A card's theme is known by the gradient its poster is painted with.
      if (!svg.includes(`stop-color="${theme.bg[1]}"`) || theme.accent === theme.ink) continue;
      if (!svg.includes(`stop-color="${theme.bg[0]}"`)) continue;
      for (const element of textElements(svg)) {
        // The demo tag sits on its own black shape, checked with the frame colours.
        if (element.fill !== theme.accent || element.content === en.card.demoStamp) continue;
        expect(element.size, `${id}: ${element.content}`).toBeGreaterThanOrEqual(LARGE_TEXT);
      }
    }
  });
});

describe('the friend name', () => {
  // A name that appears nowhere else, so any hit is a leak.
  const real = 'Zhanserik';

  it('is shown when nothing is chosen', () => {
    const cards = everything(build({ friend: real }));
    for (const { id, svg } of cards) expect(svg, id).toContain(real);
  });

  it('never appears once hidden, in pictures or descriptions', () => {
    for (const { id, svg, alt } of everything(build({ friend: real, mode: 'hidden' }))) {
      expect(svg + alt, id).not.toContain(real);
      expect(svg, id).toContain(en.hiddenName);
    }
  });

  it('is replaced by the nickname everywhere', () => {
    const context = build({ friend: real, mode: 'nickname', nickname: 'Partner' });
    for (const { id, svg, alt } of everything(context)) {
      expect(svg + alt, id).not.toContain(real);
      expect(svg, id).toContain('Partner');
    }
  });

  it('stays hidden when the nickname is left blank', () => {
    for (const { id, svg, alt } of everything(
      build({ friend: real, mode: 'nickname', nickname: '   ' }),
    )) {
      expect(svg + alt, id).not.toContain(real);
      expect(svg, id).toContain(en.hiddenName);
    }
  });
});

describe('the top word', () => {
  const stats = { ...hugeStats, topWord: { word: 'zharaysyn', count: 77 } };

  it('is absent from every picture and description until switched on', () => {
    for (const { id, svg, alt } of everything(build({ stats }))) {
      expect(svg + alt, id).not.toContain('zharaysyn');
    }
    expect(renderCard('topWord', build({ stats }))).toContain(en.card.topWord.secretTitle);
  });

  it('appears on its own card only, once switched on', () => {
    for (const { id, svg, alt } of everything(build({ stats, showTopWord: true }))) {
      expect(svg.includes('zharaysyn'), id).toBe(id === 'topWord');
      expect(alt.includes('zharaysyn'), id).toBe(id === 'topWord');
    }
  });
});
