import { expect } from '@playwright/test';
import {
  CARD_COUNT,
  card,
  cardSvg,
  goToTopWord,
  wordsButton,
  next,
  position,
  settled,
  shareButton,
  startDemo,
  test,
} from './helpers.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('the intro states what this is and offers both ways in', async ({ page }) => {
  await expect(
    page.getByText('Unofficial. Uses the Telegram API. Not affiliated with Telegram.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bestie Recap');
  await expect(page.getByRole('button', { name: 'Try demo' })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Make my recap' })).toBeInViewport();
  // This build has no server, so it shouldn't offer to save anything.
  await expect(page.getByText('No server of ours, no analytics, no ads.')).toBeVisible();
});

test('"Make my recap" connects to nothing until a code is asked for', async ({ page }) => {
  const requests: string[] = [];
  const sockets: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => sockets.push(socket.url()));

  await page.getByRole('button', { name: 'Make my recap' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in to Telegram');
  await expect(page.getByRole('button', { name: 'Send code' })).toBeDisabled();
  // The Telegram library shouldn't have been downloaded.
  expect(requests.filter((url) => /mtcute|\.wasm/.test(url))).toEqual([]);
  expect(sockets).toEqual([]);

  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Make my recap' })).toBeVisible();
});

test('the demo walks every card, labelled as a demo, to the end screen', async ({ page }) => {
  await startDemo(page);
  const bar = page.getByRole('progressbar');
  await expect(bar).toHaveAttribute('aria-valuemax', String(CARD_COUNT));

  const seen = new Set<string>();
  for (let i = 1; i <= CARD_COUNT; i++) {
    await settled(page);
    expect(await position(page)).toBe(i);
    await expect(page.getByText('Demo · made-up chat')).toBeVisible();
    const alt = (await card(page).getAttribute('alt')) ?? '';
    expect(alt.length).toBeGreaterThan(20);
    const svg = await cardSvg(page);
    expect(svg).toContain('data-text="Demo with a made-up chat"');
    expect(
      await card(page).evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]),
    ).toEqual([1080, 1920]);
    seen.add(svg);
    await next(page);
  }
  expect(seen.size).toBe(CARD_COUNT);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('That was the demo');
  await expect(page.getByText('Demo · made-up chat')).toBeVisible();
  await expect(page.getByText('The demo connected no account', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Watch again' }).click();
  await settled(page);
  expect(await position(page)).toBe(1);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('button', { name: 'Try demo' })).toBeVisible();
});

test('nothing advances on its own', async ({ page }) => {
  await page.clock.install();
  await startDemo(page);
  await page.clock.fastForward(120_000);
  expect(await position(page)).toBe(1);
});

test('arrow keys move one card and Escape closes', async ({ page }) => {
  await startDemo(page);
  await page.keyboard.press('ArrowLeft');
  expect(await position(page)).toBe(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await position(page)).toBe(3);
  await page.keyboard.press('ArrowLeft');
  expect(await position(page)).toBe(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Try demo' })).toBeVisible();
});

test('a tap moves one card: right side on, left third back', async ({ page }) => {
  await startDemo(page);
  const box = await card(page).boundingBox();
  if (!box) throw new Error('no card');
  const right = { x: box.x + box.width * 0.8, y: box.y + box.height / 2 };
  const left = { x: box.x + box.width * 0.1, y: box.y + box.height / 2 };

  await page.touchscreen.tap(right.x, right.y);
  await expect.poll(() => position(page)).toBe(2);
  await page.touchscreen.tap(right.x, right.y);
  await expect.poll(() => position(page)).toBe(3);
  await page.touchscreen.tap(left.x, left.y);
  await expect.poll(() => position(page)).toBe(2);
});

test('a swipe moves one card and does not also count as a tap', async ({ page }) => {
  await startDemo(page);
  const box = await card(page).boundingBox();
  if (!box) throw new Error('no card');
  const y = box.y + box.height / 2;
  const swipe = async (from: number, to: number) => {
    await page.mouse.move(box.x + box.width * from, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * to, y, { steps: 6 });
    await page.mouse.up();
  };

  await swipe(0.8, 0.2);
  expect(await position(page)).toBe(2);
  await swipe(0.8, 0.2);
  expect(await position(page)).toBe(3);
  await swipe(0.2, 0.8);
  expect(await position(page)).toBe(2);
});

// On touchscreens a drag can be taken over by scrolling and cancelled; a mouse never does this.
test('a finger swipe moves one card', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Playwright can only drag a finger through Chromium');
  await startDemo(page);
  const box = await card(page).boundingBox();
  if (!box) throw new Error('no card');
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  const swipe = async (from: number, to: number) => {
    await touch('touchStart', box.x + box.width * from);
    for (let step = 1; step <= 6; step++) {
      await touch('touchMove', box.x + box.width * (from + ((to - from) * step) / 6));
    }
    await touch('touchEnd');
  };

  await swipe(0.8, 0.2);
  await expect.poll(() => position(page)).toBe(2);
  await swipe(0.2, 0.8);
  await expect.poll(() => position(page)).toBe(1);
});

test('arrow keys leave the name dialog alone', async ({ page }) => {
  await startDemo(page);
  await page.getByRole('button', { name: 'Name' }).click();
  await page.getByLabel('Nickname', { exact: true }).fill('Sunshine');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  expect(await position(page)).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await position(page)).toBe(1);
});

test('everything fits the screen without the bars covering the card', async ({ page }) => {
  const fits = () =>
    page.evaluate(() => ({
      x: document.documentElement.scrollWidth - innerWidth,
      y: document.documentElement.scrollHeight - innerHeight,
    }));
  expect((await fits()).x).toBeLessThanOrEqual(0);
  await startDemo(page);
  await goToTopWord(page);
  await expect(wordsButton(page)).toBeInViewport({ ratio: 1 });

  const { x, y } = await fits();
  expect(x).toBeLessThanOrEqual(0);
  expect(y).toBeLessThanOrEqual(0);
  for (const control of [
    shareButton(page),
    page.getByRole('button', { name: 'Close' }),
    page.getByRole('button', { name: 'Previous card' }),
    page.getByRole('button', { name: 'Next card' }),
  ]) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const size = await control.boundingBox();
    expect(size?.width).toBeGreaterThanOrEqual(44);
    expect(size?.height).toBeGreaterThanOrEqual(44);
  }

  const shown = await card(page).boundingBox();
  const top = await page.locator('.story-top').boundingBox();
  const bottom = await page.locator('.story-bottom').boundingBox();
  if (!shown || !top || !bottom) throw new Error('story layout missing');
  expect(shown.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
  expect(shown.y + shown.height).toBeLessThanOrEqual(bottom.y + 1);
  expect(shown.width / shown.height).toBeCloseTo(9 / 16, 2);
  // Small enough to fit, but larger than a thumbnail.
  expect(shown.width).toBeGreaterThan(300);
});

test('reduced motion switches the card animation off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await startDemo(page);
  const animation = () => card(page).evaluate((img) => getComputedStyle(img).animationName);
  expect(await animation()).toBe('card-in');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await animation()).toBe('none');
});
