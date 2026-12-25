// Text fitting works from estimated widths, so measure the real glyphs in each engine.
import { expect } from '@playwright/test';
import { build, everything, hugeStats } from '../test/helpers.ts';
import { test } from './helpers.ts';

const cases = {
  'the demo chat': build(),
  'the demo chat with the word shown': build({ showTopWord: true }),
  'huge numbers and long names': build({
    stats: hugeStats,
    me: 'Александра-Виктория Константинопольская',
    friend: 'W'.repeat(128),
    showTopWord: true,
  }),
  'Kazakh names': build({
    stats: hugeStats,
    me: 'Жұлдызайым Әбдіқадырқызы Ғұмарбекова',
    friend: 'Нұрғиса-Өмірзақ Қуанышбайұлы',
    showTopWord: true,
  }),
  'emoji names': build({
    stats: hugeStats,
    me: '👨‍👩‍👧‍👦'.repeat(20),
    friend: '🇰🇿 Dana 👩🏽‍🚀'.repeat(8),
  }),
  'hostile names': build({ me: '<svg/onload=x>&"\u0000\uD800\u202E', friend: 'مرحبا بكم' }),
};

for (const [label, context] of Object.entries(cases)) {
  test(`text stays on the card and apart: ${label}`, async ({ page }) => {
    for (const { id, svg } of everything(context)) {
      const report = await page.evaluate((markup) => {
        const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
        if (parsed.querySelector('parsererror')) return { wellFormed: false, faults: [] };
        const faults: string[] = [];

        document.body.style.margin = '0';
        document.body.innerHTML = markup;
        // Lettering is a group of outlines; ornament is allowed to run off the card.
        const nodes = document.querySelectorAll('svg text, svg g[data-text]');
        const boxes = Array.from(nodes)
          .filter((node) => !node.hasAttribute('data-decor'))
          .map((node) => ({
            value: node.getAttribute('data-text') ?? node.textContent,
            rect: node.getBoundingClientRect(),
          }));
        if (boxes.length < 5) faults.push(`only ${boxes.length} strings found`);
        for (const { value, rect } of boxes) {
          if (rect.left < 40 || rect.right > 1040 || rect.top < 0 || rect.bottom > 1920) {
            faults.push(`outside: "${value}" ${Math.round(rect.left)}..${Math.round(rect.right)}`);
          }
        }
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i + 1)) {
            const width =
              Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
            const height =
              Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
            // Glyph boxes carry spare ascent and descent, so a sliver of overlap is normal.
            if (width > 1 && height > 0.3 * Math.min(a.rect.height, b.rect.height)) {
              faults.push(`overlap: "${a.value}" and "${b.value}"`);
            }
          }
        }
        return { wellFormed: true, faults };
      }, svg);
      // Soft, so one crowded card does not hide the state of those after it.
      expect.soft(report, id).toEqual({ wellFormed: true, faults: [] });
    }
  });
}
