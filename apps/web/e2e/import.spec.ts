// A recap from a chat export file: no login, and nothing leaves the page.

import { expect } from '@playwright/test';
import {
  card,
  openImport,
  saveImage,
  settled,
  test,
  upload,
  exportFile,
  withoutShareSheet,
} from './helpers.ts';

test('counts the file on the device, offline, and keeps no message', async ({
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
  await openImport(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Use a chat export');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await context.setOffline(true);

  await page.getByLabel('Choose result.json').setInputFiles(upload(exportFile()));
  await expect(page.getByText('120 messages with Dana were counted', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Show my recap' }).click();
  await settled(page);
  await expect(card(page)).toHaveAttribute('alt', /Aida.*Dana/);
  expect((await saveImage(page)).name).toBe('bestie-recap-2026-cover.png');

  // Telegram's library was not so much as downloaded.
  const origin = new URL(baseURL ?? '').origin;
  expect(requests.filter((url) => /mtcute|\.wasm|\/api\//.test(url))).toEqual([]);
  expect(requests.filter((url) => !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/`)))
    .toEqual([]);
  expect(sockets).toEqual([]);
  const kept = await page.evaluate(() => localStorage.getItem('bestie-recap') ?? '');
  expect(kept).toContain('"friend":"Dana"');
  // A single word may be among the most used; a line of the chat may not be there.
  expect(kept).not.toContain('coffee secretword');

  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Use a chat export');
});

test('says what is wrong with a file and takes another', async ({ page }) => {
  await page.goto('/');
  await openImport(page);
  const field = page.getByLabel('Choose result.json');
  await field.setInputFiles(upload(Buffer.from('<html>not an export</html>')));
  await expect(page.getByRole('alert')).toContainText('not a chat export in JSON');
  await field.setInputFiles(upload(Buffer.from('{"chats":{"list":[]}}')));
  await expect(page.getByRole('alert')).toContainText('your whole account');
  await field.setInputFiles(upload(exportFile()));
  await expect(page.getByRole('button', { name: 'Show my recap' })).toBeVisible();
});
