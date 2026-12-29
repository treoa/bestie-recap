import { expect, type Page } from '@playwright/test';
import { createSampleChat } from '@bestie/core/sample';
import {
  CARD_COUNT,
  NOTHING_STORED,
  card,
  goToTopWord,
  wordsButton,
  next,
  pngSize,
  saveImage,
  settled,
  startDemo,
  stored,
  test,
  watchStorage,
  withoutShareSheet,
} from './helpers.ts';

/** The whole demo, with every setting touched and an image saved along the way. */
async function useEverything(page: Page) {
  await startDemo(page);
  await page.getByRole('button', { name: 'Name' }).click();
  await page.getByLabel('Nickname', { exact: true }).fill('Sunshine');
  await page.getByRole('button', { name: 'Done' }).click();
  await goToTopWord(page);
  await wordsButton(page).click();
  await settled(page);
  expect(pngSize((await saveImage(page)).bytes)).toEqual({ width: 1080, height: 1920 });
  while ((await card(page).count()) > 0) {
    await settled(page);
    await next(page);
  }
  await page.getByRole('button', { name: 'Back to start' }).click();
}

test('every request stays on our own origin, and no socket opens', async ({
  page,
  context,
  baseURL,
}) => {
  const requests: string[] = [];
  const sockets: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => sockets.push(socket.url()));
  await withoutShareSheet(page);
  await page.goto('/');
  await useEverything(page);

  const origin = new URL(baseURL ?? '').origin;
  const elsewhere = requests.filter((url) => !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/`));
  expect(requests.length).toBeGreaterThanOrEqual(3);
  expect(elsewhere).toEqual([]);
  expect(sockets).toEqual([]);
  // The demo does not even download the login screens or the Telegram library.
  expect(requests.filter((url) => /Mine-|mtcute|\.wasm/.test(url))).toEqual([]);
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
    .toBe(0);
});

test('nothing is written to storage or cookies, even briefly', async ({ page, context }) => {
  await watchStorage(page);
  await withoutShareSheet(page);
  await page.goto('/');
  await useEverything(page);

  expect(await stored(page)).toEqual(NOTHING_STORED);
  expect(await context.cookies()).toEqual([]);
});

test('no chat text reaches the console', async ({ page }) => {
  const messages: string[] = [];
  page.on('console', (message) => messages.push(message.text()));
  await withoutShareSheet(page);
  await page.goto('/');
  await useEverything(page);

  const lines = createSampleChat().messages.flatMap((m) => (m.text ? [m.text] : []));
  expect(lines.length).toBeGreaterThan(1000);
  expect(messages.filter((said) => lines.some((line) => said.includes(line)))).toEqual([]);
  // The shared fixture also requires the console to be completely empty.
  expect(messages).toEqual([]);
});

test('the policy is in the page and nothing the demo does violates it', async ({
  page,
  request,
}) => {
  const html = (await (await request.get('/')).text()).replaceAll('&#39;', "'");
  const policy = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
  expect(policy?.split('; ')).toEqual([
    "default-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' wss://pluto.web.telegram.org wss://venus.web.telegram.org wss://aurora.web.telegram.org wss://vesta.web.telegram.org wss://flora.web.telegram.org",
    "base-uri 'none'",
    "form-action 'none'",
  ]);
  // Before anything it is meant to restrict.
  expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'));
  expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('rel="stylesheet"'));

  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { __violations: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await withoutShareSheet(page);
  await page.goto('/');
  await useEverything(page);
  expect(
    await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations),
  ).toEqual([]);
});

test.describe('the policy is enforced', () => {
  // The browser logs each refusal, so this test cannot demand a silent console.
  test.use({ allowNoise: true });

  test('inline script and other origins are refused', async ({ page }) => {
    let leaked = 0;
    await page.route(/example\.com/, async (route) => {
      leaked++;
      await route.abort();
    });
    await page.goto('/');
    const result = await page.evaluate(async () => {
      const violated: string[] = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        violated.push(event.violatedDirective);
      });
      const script = document.createElement('script');
      script.textContent = 'window.__inline = true';
      document.body.append(script);
      const image = new Image();
      image.src = 'https://example.com/pixel.png';
      document.body.append(image);
      const fetched = await fetch('https://example.com/').then(
        () => true,
        () => false,
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      return { ran: '__inline' in window, fetched, violated: violated.sort() };
    });
    expect(result.ran).toBe(false);
    expect(result.fetched).toBe(false);
    expect(result.violated).toEqual(['connect-src', 'img-src', 'script-src-elem']);
    expect(leaked).toBe(0);
  });
});

test('refuses to run inside a frame', async ({ page, baseURL }) => {
  await page.setContent(`<iframe src="${baseURL}/" width="360" height="600"></iframe>`);
  const inside = page.frameLocator('iframe');
  await expect(inside.getByText('does not run inside other pages', { exact: false })).toBeVisible();
  await expect(inside.getByRole('button')).toHaveCount(0);
});

test('works with the network off once loaded', async ({ page, context }) => {
  await withoutShareSheet(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Try demo' })).toBeVisible();
  await context.setOffline(true);

  await startDemo(page);
  for (let i = 1; i <= CARD_COUNT; i++) {
    await settled(page);
    expect(pngSize((await saveImage(page)).bytes)).toEqual({ width: 1080, height: 1920 });
    await next(page);
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('That was the demo');
});
