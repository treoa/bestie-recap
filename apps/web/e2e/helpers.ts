import { readFile } from 'node:fs/promises';
import { expect, test as base, type Page } from '@playwright/test';

/** The cover and the thirteen cards. */
export const CARD_COUNT = 14;

/**
 * Every test fails on a console message or page error: the app must be silent. Only a
 * test that provokes the browser's own refusals turns this off.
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
  return decodeURIComponent(src.slice(src.indexOf(',') + 1));
}

export async function position(page: Page): Promise<number> {
  return Number(await page.getByRole('progressbar').getAttribute('aria-valuenow'));
}

/** The picture has decoded and the PNG behind the share button is ready. */
export async function settled(page: Page) {
  await expect
    .poll(() =>
      card(page).evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 1080),
    )
    .toBe(true);
  await expect(shareButton(page)).toBeEnabled();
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

/** The word card is found by its toggle, not by a position that could move. */
export async function goToTopWord(page: Page) {
  while ((await page.getByRole('checkbox').count()) === 0) await next(page);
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

/** Forces the download path, whatever the engine would offer to share. */
export async function withoutShareSheet(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true });
  });
}

/** Notes every attempt to write to storage or cookies, even one undone straight away. */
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
    url: location.href.replace(location.origin, ''),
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

/** Records the source of everything painted onto a canvas, which is what gets exported. */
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
  return decodeURIComponent((src ?? '').slice((src ?? '').indexOf(',') + 1));
}
