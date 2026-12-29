// The real Telegram library in the real build, with dummy app keys and every socket to
// Telegram caught by the test. Nothing leaves the machine: it shows how the library behaves
// under our policy up to the first byte it would send.

import { expect } from '@playwright/test';
import { NOTHING_STORED, stored, test, watchStorage } from './helpers.ts';

const ALLOWED = /^wss:\/\/(pluto|venus|aurora|vesta|flora)\.web\.telegram\.org\/apiws$/;

/** A login for no real account, on data centre 4: every byte of its key is 7. */
const MADE_UP_KEY =
  'AwUAAAAXAgQADjE0OS4xNTQuMTY3LjkxALsBAAAXAgQCDjE0OS4xNTQuMTY3LjkxALsBAAA5MAAAAAAA' +
  'ADeXebz-AAEABwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH' +
  'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH' +
  'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH' +
  'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH' +
  'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBw';

test('runs under the policy, keeps to Telegram hosts and stores nothing', async ({
  page,
  context,
  baseURL,
}) => {
  const requests: string[] = [];
  const sockets: string[] = [];
  let bytes = 0;
  context.on('request', (request) => requests.push(request.url()));
  await page.routeWebSocket(/.*/, (socket) => {
    sockets.push(socket.url());
    // Not connected to any server: what the page sends stops here.
    socket.onMessage((message) => {
      bytes += message.length;
    });
  });
  await watchStorage(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { __violations: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await page.goto('/');

  await page.getByRole('button', { name: 'Make my recap' }).click();
  await page.getByLabel('Phone number').fill('+7 700 000 0001');
  await page.getByRole('button', { name: 'Send code' }).click();
  // A first packet means the WebAssembly loaded and the socket opened.
  await expect.poll(() => bytes).toBeGreaterThan(0);

  expect(sockets.filter((url) => !ALLOWED.test(url))).toEqual([]);
  const origin = new URL(baseURL ?? '').origin;
  expect(requests.filter((url) => !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/`)))
    .toEqual([]);
  expect(requests.some((url) => url.endsWith('.wasm'))).toBe(true);

  // Cancel does not wait for the request that will never be answered.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Make my recap' })).toBeVisible({ timeout: 5000 });

  expect(
    await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations),
  ).toEqual([]);
  expect(await stored(page)).toEqual(NOTHING_STORED);
  expect(await context.cookies()).toEqual([]);
});

test('asks for a QR login token in the real build, under the policy', async ({ page }) => {
  const sockets: string[] = [];
  let bytes = 0;
  await page.routeWebSocket(/.*/, (socket) => {
    sockets.push(socket.url());
    socket.onMessage((message) => {
      bytes += message.length;
    });
  });
  await watchStorage(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { __violations: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Make my recap' }).click();
  await page.getByRole('button', { name: /Scan a QR code/ }).click();
  await expect.poll(() => bytes).toBeGreaterThan(0);
  expect(sockets.filter((url) => !ALLOWED.test(url))).toEqual([]);

  // The request will never be answered, and Cancel does not wait for it.
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'Make my recap' })).toBeVisible({ timeout: 5000 });
  expect(
    await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations),
  ).toEqual([]);
  expect(await stored(page)).toEqual(NOTHING_STORED);
});

test('takes up a kept login in the real build, without a code or a database', async ({ page }) => {
  const sockets: string[] = [];
  let bytes = 0;
  await page.routeWebSocket(/.*/, (socket) => {
    sockets.push(socket.url());
    socket.onMessage((message) => {
      bytes += message.length;
    });
  });
  await watchStorage(page);
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { __violations: violations });
    document.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  await page.goto('/');
  await page.evaluate((key) => {
    localStorage.setItem(
      'bestie-recap-login',
      JSON.stringify({ key, name: 'Aida', usedAt: Date.now() }),
    );
  }, MADE_UP_KEY);
  await page.reload();

  await page.getByRole('button', { name: 'Make my recap' }).click();
  await expect(page.getByText('Logged in as Aida. No code needed.')).toBeVisible();
  await expect.poll(() => bytes).toBeGreaterThan(0);
  // The data centre named in the key, not the library's default.
  expect(sockets[0]).toBe('wss://vesta.web.telegram.org/apiws');
  expect(sockets.filter((url) => !ALLOWED.test(url))).toEqual([]);
  await expect(page.getByLabel('Phone number')).toHaveCount(0);
  expect((await stored(page)).databases).toBe(0);

  await page.getByRole('button', { name: 'Back to start' }).click();
  await expect(page.getByText('This browser is logged in as Aida.')).toBeVisible();

  // Off the device at once. Telegram never answers here, and the page says it could not.
  await page.getByRole('button', { name: 'Log out' }).click();
  expect(await page.evaluate(() => localStorage.getItem('bestie-recap-login'))).toBeNull();
  await expect(page.getByText('We could not log out.', { exact: false })).toBeVisible({
    timeout: 20_000,
  });
  expect(
    await page.evaluate(() => (window as unknown as { __violations: string[] }).__violations),
  ).toEqual([]);
  expect((await stored(page)).databases).toBe(0);
});
