// The whole login, against the stand-in gateway. The last digit of the number picks what
// goes wrong (see src/telegram/fake.ts). No request here can reach Telegram.

import { expect, type Page } from '@playwright/test';
import { FAKE_ORIGIN } from '../playwright.config.ts';
import {
  NOTHING_STORED,
  card,
  next,
  saveImage,
  settled,
  stored,
  test,
  watchStorage,
  withoutShareSheet,
} from './helpers.ts';

test.use({ baseURL: FAKE_ORIGIN });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const alert = (page: Page) => page.getByRole('alert');

const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fake?: { log: string[] } }).__fake?.log ?? []);
const count = async (page: Page, call: string) =>
  (await calls(page)).filter((made) => made === call).length;

/** No screen of the flow may scroll sideways on the small phones we test. */
async function fits(page: Page) {
  const spill = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(spill).toBeLessThanOrEqual(0);
}

async function sendCode(page: Page, lastDigit: number) {
  await button(page, 'Make my recap').click();
  await page.getByLabel('Phone number').fill(`+7 700 000 000${lastDigit}`);
  await button(page, 'Send code').click();
}

async function enterCode(page: Page, code = '12345') {
  await page.getByLabel('Code', { exact: true }).fill(code);
  await button(page, 'Log in').click();
}

async function toPicker(page: Page, lastDigit = 1) {
  await page.goto('/');
  await sendCode(page, lastDigit);
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
}

const pick = (page: Page, name: string) => button(page, new RegExp(name)).click();

/** Whether closing the tab now would ask the user to confirm. */
const warnsOnClose = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

test('a recap of your own chat, from phone number to logged out', async ({ page, context }) => {
  const requests: string[] = [];
  const sockets: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => sockets.push(socket.url()));
  await watchStorage(page);
  await withoutShareSheet(page);
  await page.goto('/');

  await button(page, 'Make my recap').click();
  await expect(page.getByText('under observation', { exact: false })).toBeVisible();
  // Said before there is anything to lose: a closed tab cannot log itself out.
  await expect(page.getByText('end the session yourself', { exact: false })).toBeVisible();
  await expect(page.getByText('Not affiliated with Telegram', { exact: false })).toBeVisible();
  await expect(button(page, 'Send code')).toBeDisabled();
  await page.getByLabel('Phone number').fill('+7 700 000 0001');
  await expect(page.getByText('The code will be for +77000000001')).toBeVisible();
  await fits(page);
  await button(page, 'Send code').click();

  await expect(page.getByText('in your Telegram app', { exact: false })).toBeVisible();
  await fits(page);
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await fits(page);

  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  await expect(page.getByText('messages with Dana were counted', { exact: false })).toBeVisible();
  await expect(page.getByText('You are logged out.', { exact: false })).toBeVisible();
  // Logged out before the first card is shown.
  expect((await calls(page)).slice(-2)).toEqual(['logOut', 'destroy']);

  await button(page, 'Show my recap').click();
  await settled(page);
  await expect(page.getByText('made-up chat', { exact: false })).toHaveCount(0);
  expect((await saveImage(page)).name).toBe('bestie-recap-2026-cover.png');
  while ((await card(page).count()) > 0) {
    await settled(page);
    await next(page);
  }
  await expect(heading(page)).toHaveText('That was your year');
  await expect(button(page, 'Watch again')).toHaveCount(0);
  await fits(page);
  await button(page, 'Back to start').click();
  await expect(button(page, 'Make my recap')).toBeVisible();

  const origin = new URL(FAKE_ORIGIN).origin;
  expect(requests.filter((url) => !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/`)))
    .toEqual([]);
  expect(sockets).toEqual([]);
  expect(await stored(page)).toEqual(NOTHING_STORED);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('7700');
});

test('asks for the password only when the account has one', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 2);
  await enterCode(page);
  await expect(heading(page)).toHaveText('Two-step verification');
  await expect(page.getByText('Hint: name of a pet')).toBeVisible();
  await fits(page);

  await page.getByLabel('Password', { exact: true }).fill('wrong');
  await button(page, 'Log in').click();
  await expect(alert(page)).toHaveText('That password is not right.');

  await page.getByLabel('Password', { exact: true }).fill('open sesame');
  await button(page, 'Log in').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
});

test('a wrong code can be retyped, an expired one replaced', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 1);
  await enterCode(page, '11111');
  await expect(alert(page)).toHaveText('That code is not right.');

  await enterCode(page, '22222');
  await expect(alert(page)).toHaveText('That code has expired.');
  expect(await count(page, 'sendCode')).toBe(1);
  await button(page, 'Send a new code').click();
  await expect.poll(() => count(page, 'sendCode')).toBe(2);
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
});

test('a second way of sending the code opens after a wait, and only on a tap', async ({
  page,
}) => {
  await page.goto('/');
  await sendCode(page, 1);
  await expect(button(page, /Another way opens in/)).toBeDisabled();
  await button(page, 'Send it by text message instead').click();
  await expect(page.getByText('Telegram sent the code by text message.')).toBeVisible();
  expect(await count(page, 'resendCode')).toBe(1);
});

test('stops for a number with no account, without signing up', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 3);
  await enterCode(page);
  await expect(heading(page)).toHaveText('No account for this number');
  // The attempt is cleared at Telegram, without claiming we had ever been logged in.
  expect(await count(page, 'logOut')).toBe(1);
  await expect(page.getByText('You are logged out.')).toHaveCount(0);
  expect(await count(page, 'destroy')).toBe(1);
  await button(page, 'Back to start').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
});

test('sends a login email setup to the official app', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 4);
  await expect(heading(page)).toHaveText('Finish this in Telegram');
});

test('holds the button for as long as Telegram asks', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 5);
  await expect(alert(page)).toContainText(/asks you to wait (90|89) sec/);
  await expect(button(page, 'Send code')).toBeDisabled();
});

test('says a bad number is bad', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 9);
  await expect(alert(page)).toContainText('does not accept that number');
});

test('searches names in any alphabet and copes with long ones', async ({ page }) => {
  await toPicker(page);
  await expect(page.getByRole('listitem')).toHaveCount(7);
  await page.getByLabel('Search by name').fill('қАЙРАТ');
  await expect(page.getByRole('listitem')).toHaveText(['ӘӘлия Қайратқызы']);
  await page.getByLabel('Search by name').fill('nobody');
  await expect(page.getByText('No one by that name', { exact: false })).toBeVisible();
  await page.getByLabel('Search by name').fill('');
  await fits(page);
});

test('a chat with nothing from the year goes back to the list, still logged in', async ({
  page,
}) => {
  await toPicker(page);
  await pick(page, 'Quiet since 2025');
  await expect(alert(page)).toContainText('no messages with Quiet since 2025');
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await count(page, 'logOut')).toBe(0);
});

test('shows a pause Telegram asks for, then carries on', async ({ page }) => {
  await toPicker(page);
  await pick(page, 'Paused reader');
  await expect(page.getByText('Telegram asked for a pause', { exact: false })).toBeVisible();
  await expect(heading(page)).toHaveText('Your recap is ready');
});

test('cancelling while reading logs out', async ({ page }) => {
  await toPicker(page);
  await pick(page, 'Slow reader');
  await expect(page.getByText('messages so far', { exact: false })).toBeVisible();
  await fits(page);
  await button(page, 'Cancel').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  expect((await calls(page)).slice(-2)).toEqual(['logOut', 'destroy']);
});

test('the browser Back button leaves the flow and logs out', async ({ page }) => {
  await toPicker(page);
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => calls(page)).toContain('logOut');
});

test('a chat list that breaks off keeps what it found and can be tried again', async ({
  page,
}) => {
  await toPicker(page, 8);
  await expect(alert(page)).toContainText('Telegram did not answer');
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByText('No private chat', { exact: false })).toHaveCount(0);
  await fits(page);

  await button(page, 'Try again').click();
  await expect(page.getByText('Loading goes on in', { exact: false })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(7);
  await expect(alert(page)).toHaveCount(0);
  expect(await count(page, 'sendCode')).toBe(1);
});

test('warns before closing only while a login could be left behind', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Make my recap').click();
  expect(await warnsOnClose(page)).toBe(false);
  await page.getByLabel('Phone number').fill('+7 700 000 0001');
  await button(page, 'Send code').click();
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await warnsOnClose(page)).toBe(true);
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  expect(await warnsOnClose(page)).toBe(false);
});

test('Back during a slow log out keeps saying so until it is done', async ({ page }) => {
  await toPicker(page, 7);
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  const note = page.getByText('Logging out. Keep this page open.');
  await expect(note).toBeVisible();
  expect(await warnsOnClose(page)).toBe(true);
  await expect(note).toHaveCount(0);
  expect(await warnsOnClose(page)).toBe(false);
});

test('a log out that finishes late does not move you off the next screen', async ({ page }) => {
  await toPicker(page, 7);
  await button(page, 'Cancel').click();
  await expect(heading(page)).toHaveText('Logging out');
  await page.goBack();
  await button(page, 'Make my recap').click();
  await expect(heading(page)).toHaveText('Log in to Telegram');
  await expect.poll(() => calls(page)).toContain('destroy');
  await page.waitForTimeout(500);
  await expect(heading(page)).toHaveText('Log in to Telegram');
});

test('says so when the session is ended from another device', async ({ page }) => {
  await toPicker(page);
  await pick(page, 'Gone session');
  await expect(heading(page)).toHaveText('The session ended');
});

test('a log out that fails is never hidden', async ({ page }) => {
  await withoutShareSheet(page);
  await toPicker(page, 6);
  await pick(page, 'Dana');
  const warning = page.getByText('We could not log out.', { exact: false });
  await expect(warning).toBeVisible();
  await button(page, 'Show my recap').click();
  while ((await card(page).count()) > 0) {
    await settled(page);
    await next(page);
  }
  await expect(warning).toBeVisible();
  await expect(page.getByText('The login was ended', { exact: false })).toHaveCount(0);
  await button(page, 'Back to start').click();
  await expect(warning).toBeVisible();
});

test.describe('fifteen quiet minutes', () => {
  test('end a login left waiting', async ({ page }) => {
    await page.clock.install();
    await toPicker(page);
    await page.clock.fastForward('14:00');
    await expect(heading(page)).toHaveText('Who is your bestie?');
    await page.clock.fastForward('02:00');
    await expect(heading(page)).toHaveText('Stopped after 15 quiet minutes');
    await expect(page.getByText('You are logged out.')).toBeVisible();
    expect(await count(page, 'logOut')).toBe(1);
  });
});
