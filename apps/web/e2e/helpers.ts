import { readFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';

/** The cover plus twenty cards. */
export const CARD_COUNT = 21;

/** Cards embed their prints as base64, where a short word could appear by chance. */
const withoutPictures = (svg: string) =>
  svg.replace(/data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+/g, 'data:inlined');

/**
 * Any console message or page error fails the test. Only tests that trigger browser errors on
 * purpose turn this off.
 */
export const test = base.extend<{ allowNoise: boolean; quiet: undefined }>({
  allowNoise: [false, { option: true }],
  quiet: [
    async ({ page, allowNoise }, use) => {
      const noise: string[] = [];
      page.on('console', (message) => noise.push(`${message.type()}: ${message.text()}`));
      page.on('pageerror', (error) => noise.push(`pageerror: ${error.message}`));
      await use(undefined);
      if (!allowNoise) expect(noise, 'console output and page errors').toEqual([]);
    },
    { auto: true },
  ],
});

export const card = (page: Page) => page.locator('img.card');
export const shareButton = (page: Page) =>
  page.getByRole('button', { name: /^(Share|Save) image$/ });

export async function cardSvg(page: Page): Promise<string> {
  const src = (await card(page).getAttribute('src')) ?? '';
  return withoutPictures(decodeURIComponent(src.slice(src.indexOf(',') + 1)));
}

export async function position(page: Page): Promise<number> {
  return Number(await page.getByRole('progressbar').getAttribute('aria-valuenow'));
}

/** The image has decoded and the share button's PNG is ready. */
export async function settled(page: Page) {
  await expect
    .poll(() =>
      card(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 1080),
    )
    .toBe(true);
  // Encoding a grainy card takes a while, more so with parallel browsers.
  await expect(shareButton(page)).toBeEnabled({ timeout: 15_000 });
}

export async function startDemo(page: Page) {
  await page.getByRole('button', { name: 'Try demo' }).click();
  await settled(page);
}

export async function next(page: Page) {
  await page.getByRole('button', { name: 'Next card' }).click();
}

export async function goTo(page: Page, number: number) {
  while ((await position(page)) < number) await next(page);
  await settled(page);
}

export const wordsButton = (page: Page) =>
  page.getByRole('button', { name: /^(Show|Hide) the words$/ });

/** Find the word card by its toggle, not its position. */
export async function goToTopWord(page: Page) {
  while ((await wordsButton(page).count()) === 0) {
    await next(page);
  }
  await settled(page);
}

export function pngSize(bytes: Buffer) {
  expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

export async function saveImage(page: Page) {
  const started = page.waitForEvent('download');
  await shareButton(page).click();
  const download = await started;
  return {
    name: download.suggestedFilename(),
    bytes: await readFile(await download.path()),
  };
}

/** Force the download path, even if the browser can share. */
export async function withoutShareSheet(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
  });
}

/** Records every write to storage or cookies, including ones undone right away. */
export async function watchStorage(page: Page) {
  await page.addInitScript(() => {
    const writes: string[] = [];
    Object.assign(window, { __writes: writes });
    const watch = (owner: object, method: string) => {
      const original = Reflect.get(owner, method) as (...args: unknown[]) => unknown;
      Reflect.set(owner, method, function (this: unknown, ...args: unknown[]) {
        writes.push(method);
        return Reflect.apply(original, this, args);
      });
    };
    watch(Storage.prototype, 'setItem');
    watch(IDBFactory.prototype, 'open');
    watch(CacheStorage.prototype, 'open');
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
    Object.defineProperty(document, 'cookie', {
      get: () => cookie?.get?.call(document) as string,
      set: (value: string) => {
        writes.push('cookie');
        cookie?.set?.call(document, value);
      },
    });
  });
}

export const stored = (page: Page) =>
  page.evaluate(async () => ({
    writes: (window as unknown as { __writes: string[] }).__writes,
    local: localStorage.length,
    session: sessionStorage.length,
    databases: (await indexedDB.databases()).length,
    caches: (await caches.keys()).length,
    cookie: document.cookie,
    // Past the site's folder, so a query or fragment would show up.
    url: location.href.replace(new URL('.', location.href).href, '/'),
  }));

export const NOTHING_STORED = {
  writes: [],
  local: 0,
  session: 0,
  databases: 0,
  caches: 0,
  cookie: '',
  url: '/',
};

/** Records every image drawn on a canvas, which is what gets exported. */
export async function recordExports(page: Page) {
  await page.addInitScript(() => {
    const drawn: string[] = [];
    Object.assign(window, { __drawn: drawn });
    // eslint-disable-next-line @typescript-eslint/unbound-method -- re-bound by Reflect.apply
    const original = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...args: unknown[]
    ) {
      if (args[0] instanceof HTMLImageElement) drawn.push(args[0].src);
      Reflect.apply(original, this, args);
    };
  });
}

export async function lastExport(page: Page): Promise<string> {
  const src = await page.evaluate(() =>
    (window as unknown as { __drawn: string[] }).__drawn.at(-1),
  );
  return withoutPictures(decodeURIComponent((src ?? '').slice((src ?? '').indexOf(',') + 1)));
}

/** A Telegram Desktop export with three weeks of chat between two people. */
export function exportFile(): Buffer {
  const messages = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    type: 'message',
    date_unixtime: String(Date.UTC(2026, 2, 1 + Math.floor(i / 6), 9, i % 6) / 1000),
    from: i % 3 ? 'Dana K' : 'Aida N',
    from_id: i % 3 ? 'user7' : 'user9',
    text: i % 4 ? 'coffee secretword' : ['wait ', { type: 'bold', text: 'coffee' }],
  }));
  return Buffer.from(
    JSON.stringify({ name: 'Dana K', type: 'personal_chat', id: 7, messages }),
  );
}

export const upload = (content: Buffer) => ({
  name: 'result.json',
  mimeType: 'application/json',
  buffer: content,
});

/** Import is offered on the first login step, before anything is typed. */
export async function openImport(page: Page) {
  await page.getByRole('button', { name: 'Make my recap' }).click();
  await page.getByRole('button', { name: /Use a chat export/ }).click();
}
