// The whole login, against the stand-in gateway. The last digit of the number picks what
// goes wrong (see src/telegram/fake.ts). No request here can reach Telegram.

import { expect, type Page } from '@playwright/test';
import { FAKE_ORIGIN } from '../playwright.config.ts';
import {
  NOTHING_STORED,
  card,
  exportFile,
  next,
  openImport,
  saveImage,
  settled,
  stored,
  test,
  upload,
  watchStorage,
  withoutShareSheet,
} from './helpers.ts';

test.use({ baseURL: FAKE_ORIGIN });

/** What the page sent to the totals endpoint. This build has no server behind it. */
let sent: { body: Record<string, unknown>; origin: string | undefined }[] = [];

test.beforeEach(async ({ page }) => {
  sent = [];
  await page.route('**/api/stats', async (route) => {
    const request = route.request();
    sent.push({
      body: request.postDataJSON() as Record<string, unknown>,
      origin: (await request.allHeaders())['origin'],
    });
    await route.fulfill({ status: 204 });
  });
});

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

const LOGIN = 'bestie-recap-login';

const keptLogin = (page: Page) =>
  page.evaluate(
    (name) =>
      JSON.parse(localStorage.getItem(name) ?? 'null') as {
        key: string;
        name: string;
        usedAt: number;
      } | null,
    LOGIN,
  );

/** Changes the kept login as something outside the page would. */
const alterLogin = (page: Page, change: { key?: string; usedAt?: number }) =>
  page.evaluate(
    ([name, with_]) => {
      const kept = JSON.parse(localStorage.getItem(name) ?? '{}') as object;
      localStorage.setItem(name, JSON.stringify({ ...kept, ...with_ }));
    },
    [LOGIN, change] as const,
  );

/** A browser that will not take the login, or anything else. */
const refuseStorage = (page: Page) =>
  page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error('full');
    };
  });

async function walkStory(page: Page) {
  while ((await card(page).count()) > 0) {
    await settled(page);
    await next(page);
  }
}

/** Whether closing the tab now would ask the user to confirm. */
const warnsOnClose = (page: Page) =>
  page.evaluate(() => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  });

test('two chats on one login, from phone number to logged out', async ({ page, context }) => {
  const requests: string[] = [];
  const sockets: string[] = [];
  context.on('request', (request) => requests.push(request.url()));
  page.on('websocket', (socket) => sockets.push(socket.url()));
  await watchStorage(page);
  await withoutShareSheet(page);
  await page.goto('/');

  await expect(page.getByText('This browser stays logged in', { exact: false })).toBeVisible();
  await expect(page.getByText('sends us rounded totals', { exact: false })).toBeVisible();
  await expect(button(page, /My recaps/)).toHaveCount(0);
  await button(page, 'Make my recap').click();
  // Said before anything is typed: the login will outlive the visit.
  await expect(page.getByText('stay logged in until you log out or', { exact: false })).toBeVisible();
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
  await expect(page.getByText('your next recap needs no code', { exact: false })).toBeVisible();
  await expect(page.getByText('Saved on this device', { exact: false })).toBeVisible();
  await expect(page.getByText('for analytics', { exact: false })).toBeVisible();
  expect(await count(page, 'logOut')).toBe(0);
  await fits(page);

  await button(page, 'Show my recap').click();
  await settled(page);
  await expect(page.getByText('made-up chat', { exact: false })).toHaveCount(0);
  expect((await saveImage(page)).name).toBe('bestie-recap-2026-cover.png');
  // A real chat is not called made up anywhere, the name dialog included.
  await button(page, 'Name').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('made-up chat', { exact: false })).toHaveCount(0);
  await button(page, 'Done').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await walkStory(page);
  await expect(heading(page)).toHaveText('That was your year');
  await expect(button(page, 'Watch again')).toBeVisible();
  await fits(page);

  // The second chat needs no second login.
  await button(page, 'Pick another chat').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await page.getByLabel('Search by name').fill('@zarina_k');
  await pick(page, 'Zarina');
  await expect(page.getByText('messages with Zarina were counted', { exact: false })).toBeVisible();
  expect(await count(page, 'sendCode')).toBe(1);
  await expect.poll(() => sent.length).toBe(2);

  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  expect((await calls(page)).slice(-2)).toEqual(['logOut', 'destroy']);
  await expect(button(page, 'My recaps (2)')).toBeVisible();

  const origin = new URL(FAKE_ORIGIN).origin;
  expect(requests.filter((url) => !/^(data|blob):/.test(url) && !url.startsWith(`${origin}/`)))
    .toEqual([]);
  expect(sockets).toEqual([]);
  // Logged out, one thing is kept, and nothing of the login is in it.
  await expect(page.getByText('This browser is logged in', { exact: false })).toHaveCount(0);
  const kept = await stored(page);
  expect({ ...kept, writes: [], local: 0 }).toEqual(NOTHING_STORED);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['bestie-recap']);
  expect(await page.evaluate(() => localStorage.getItem('bestie-recap'))).not.toMatch(/7700000/);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('7700');
});

test('a saved recap opens after a reload without logging in, and can be deleted', async ({
  page,
}) => {
  await toPicker(page);
  await pick(page, 'Dana');
  await expect.poll(() => sent.length).toBe(1);
  await page.reload();

  await button(page, 'My recaps (1)').click();
  await expect(heading(page)).toHaveText('My recaps');
  await fits(page);
  await button(page, /Dana: .* messages, saved/).click();
  await settled(page);
  await walkStory(page);
  await expect(page.getByText('opened from this device', { exact: false })).toBeVisible();
  await button(page, 'My recaps').click();
  // Telegram was not asked anything, and nothing was sent a second time.
  expect(await calls(page)).toEqual([]);
  expect(sent).toHaveLength(1);

  await button(page, /^Delete/).click();
  await expect(page.getByText('Nothing is saved on this device.')).toBeVisible();
  // Deleting recaps is not logging out.
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([LOGIN]);
  await button(page, 'Back').click();
  await expect(button(page, /My recaps/)).toHaveCount(0);
});

test('Back from the story returns to the chats, and once more keeps the login', async ({
  page,
}) => {
  await toPicker(page);
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await settled(page);
  await settled(page);
  await page.goBack();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await expect(page.getByRole('listitem')).toHaveCount(7);
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect(page.getByText('This browser is logged in as Aida.')).toBeVisible();
  await expect.poll(() => calls(page)).toContain('destroy');
  expect(await count(page, 'logOut')).toBe(0);
});

test('a reload, or a later visit, goes to the chats with no code', async ({ page, context }) => {
  await toPicker(page);
  await expect(page.getByText('Logged in as Aida.')).toBeVisible();
  await page.reload();
  await button(page, 'Make my recap').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await expect(page.getByRole('listitem')).toHaveCount(7);
  expect(await count(page, 'sendCode')).toBe(0);
  expect(await count(page, 'checkLogin')).toBe(1);
  await fits(page);
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');

  // The tab is closed and the site opened again.
  await page.close();
  const other = await context.newPage();
  await other.goto('/');
  await button(other, 'Make my recap').click();
  await expect(heading(other)).toHaveText('Who is your bestie?');
  expect(await count(other, 'sendCode')).toBe(0);
  await other.close();
});

test('Log out on the start screen ends the login without opening it', async ({ page }) => {
  await toPicker(page);
  await button(page, 'Back to start').click();
  await expect(page.getByText('This browser is logged in as Aida.')).toBeVisible();
  await fits(page);
  await button(page, 'Log out').click();
  await expect(page.getByText('This browser is logged in', { exact: false })).toHaveCount(0);
  await expect.poll(() => count(page, 'logOut')).toBe(1);
  expect(await keptLogin(page)).toBeNull();
  await button(page, 'Make my recap').click();
  await expect(page.getByLabel('Phone number')).toBeVisible();
});

test('Log out takes the login off the device even when Telegram cannot be told', async ({
  page,
}) => {
  await toPicker(page, 6);
  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect(page.getByText('We could not log out.', { exact: false })).toBeVisible();
  expect(await keptLogin(page)).toBeNull();
});

test('a login ended elsewhere is forgotten, and says so', async ({ page }) => {
  await toPicker(page);
  await alterLogin(page, { key: 'fake-login:ended:1' });
  await page.reload();
  await button(page, 'Make my recap').click();
  await expect(heading(page)).toHaveText('The session ended');
  expect(await keptLogin(page)).toBeNull();
});

test('a login that cannot be checked is kept, and tried again', async ({ page }) => {
  await toPicker(page);
  await alterLogin(page, { key: 'fake-login:offline:1' });
  await page.reload();
  await button(page, 'Make my recap').click();
  await expect(alert(page)).toContainText('Telegram did not answer');
  await expect(page.getByText('Logged in as Aida. No code needed.')).toBeVisible();
  await expect(page.getByLabel('Phone number')).toHaveCount(0);
  await fits(page);
  expect((await keptLogin(page))?.key).toBe('fake-login:offline:1');
  await alterLogin(page, { key: 'fake-login:1' });
  await button(page, 'Try again').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await count(page, 'sendCode')).toBe(0);
});

test('a second tab is told the login is in use, and gets in once the first lets go', async ({
  page,
  context,
}) => {
  await toPicker(page);
  const other = await context.newPage();
  await other.goto('/');
  await button(other, 'Make my recap').click();
  await expect(alert(other)).toContainText('open in another tab');
  expect(await count(other, 'importLogin')).toBe(0);
  await fits(other);

  await button(page, 'Back to start').click();
  await button(other, 'Try again').click();
  await expect(heading(other)).toHaveText('Who is your bestie?');
  await other.close();
});

test('Log out from a tab that is waiting its turn still ends the login', async ({
  page,
  context,
}) => {
  await toPicker(page);
  const other = await context.newPage();
  await other.goto('/');
  await button(other, 'Make my recap').click();
  await expect(alert(other)).toContainText('open in another tab');
  await button(other, 'Log out').click();
  await expect(button(other, 'Make my recap')).toBeVisible();
  await expect.poll(() => count(other, 'logOut')).toBe(1);
  expect(await keptLogin(other)).toBeNull();
  await other.close();
});

test.describe('the library cannot be fetched for a kept login', () => {
  // The browser reports the failed download itself.
  test.use({ allowNoise: true });

  test('keeps the login, and a log out that could not be sent says so', async ({ page }) => {
    await toPicker(page);
    await page.route('**/assets/fake-*.js', (route) => route.abort());
    await page.reload();
    await button(page, 'Make my recap').click();
    await expect(alert(page)).toContainText('Telegram did not answer');
    expect((await keptLogin(page))?.key).toBe('fake-login:1');
    await button(page, 'Log out').click();
    await expect(button(page, 'Make my recap')).toBeVisible();
    await expect(page.getByText('We could not log out.', { exact: false })).toBeVisible();
    expect(await keptLogin(page)).toBeNull();
  });
});

test('with the kept login cleared under an open recap, going to the start logs out', async ({
  page,
}) => {
  await withoutShareSheet(page);
  await toPicker(page);
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await page.evaluate(() => {
    localStorage.clear();
  });
  await walkStory(page);
  await expect(page.getByText('Going back to the start logs you out', { exact: false })).toBeVisible();
  await button(page, 'Back to start').click();
  await expect.poll(() => count(page, 'logOut')).toBe(1);
});

test('the start screen follows a log out made in another tab', async ({ page, context }) => {
  await toPicker(page);
  await button(page, 'Back to start').click();
  await expect(page.getByText('This browser is logged in as Aida.')).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await button(other, 'Log out').click();
  await expect(page.getByText('This browser is logged in', { exact: false })).toHaveCount(0);
  await other.close();
});

test('a tab left on the phone step takes up a login made since, and asks for no code', async ({
  page,
  context,
}) => {
  const waiting = await context.newPage();
  await waiting.goto('/');
  await button(waiting, 'Make my recap').click();
  await expect(waiting.getByLabel('Phone number')).toBeVisible();
  await toPicker(page);
  await button(page, 'Back to start').click();

  await waiting.getByLabel('Phone number').fill('+7 700 000 0001');
  await button(waiting, 'Send code').click();
  await expect(heading(waiting)).toHaveText('Who is your bestie?');
  expect(await count(waiting, 'sendCode')).toBe(0);
  await waiting.close();
});

test('Log out ends the login made since by another tab, and its own', async ({ page, context }) => {
  await toPicker(page);
  const waiting = await context.newPage();
  await waiting.goto('/');
  await button(waiting, 'Make my recap').click();
  await expect(alert(waiting)).toContainText('open in another tab');

  // The first tab logs out, logs in as someone else and leaves.
  await button(page, 'Log out').click();
  await button(page, 'Make my recap').click();
  await page.getByLabel('Phone number').fill('+7 700 000 0000');
  await button(page, 'Send code').click();
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await button(page, 'Back to start').click();

  await button(waiting, 'Log out').click();
  await expect(button(waiting, 'Make my recap')).toBeVisible();
  await expect.poll(() => count(waiting, 'logOut')).toBe(2);
  expect(await keptLogin(waiting)).toBeNull();
  await waiting.close();
});

test('going back and in again while the library still loads is not another tab', async ({
  page,
}) => {
  await toPicker(page);
  // Slower than the patience kept for another tab.
  await page.route('**/assets/fake-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    await route.continue();
  });
  await page.reload();
  await button(page, 'Make my recap').click();
  await button(page, 'Back to start').click();
  await button(page, 'Make my recap').click();
  await expect(heading(page)).toHaveText('Who is your bestie?', { timeout: 15_000 });
  await expect(alert(page)).toHaveCount(0);
});

test('a browser that refuses locks can still log in', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.set(LockManager.prototype, 'request', () =>
      Promise.reject(new DOMException('blocked', 'SecurityError')),
    );
  });
  await toPicker(page);
});

/** The fake's stand-in for the phone that scans. */
const scanned = (page: Page, answer: 'password' | 'signed-in' | 'clock') =>
  page.evaluate((given) => {
    (window as unknown as { __scan: (value: string) => void }).__scan(given);
  }, answer);

const toCode = async (page: Page) => {
  await page.goto('/');
  await button(page, 'Make my recap').click();
  await button(page, 'Scan a QR code: no number, no code').click();
  await expect(page.getByRole('img', { name: 'QR code for logging in' })).toBeVisible();
};

test('a scanned code logs in with nothing typed, and the login is kept', async ({ page }) => {
  await toCode(page);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await scanned(page, 'signed-in');
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await count(page, 'sendCode')).toBe(0);
  expect(await keptLogin(page)).not.toBeNull();

  await page.reload();
  await button(page, 'Make my recap').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await count(page, 'scanIn')).toBe(0);
});

test('an account with a password is asked for it after the scan', async ({ page }) => {
  await toCode(page);
  await scanned(page, 'password');
  await page.getByLabel('Password', { exact: true }).fill('open sesame');
  await button(page, 'Log in').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
});

test('the phone number is still one press away, and the wait for a scan stops', async ({
  page,
}) => {
  await toCode(page);
  await button(page, 'Use a phone number instead').click();
  await expect(page.getByLabel('Phone number')).toBeVisible();
  await expect.poll(() => count(page, 'scanStopped')).toBe(1);
  await page.getByLabel('Phone number').fill('+7 700 000 0000');
  await button(page, 'Send code').click();
  await enterCode(page);
  await expect(heading(page)).toHaveText('Who is your bestie?');
});

/** The rows of the message store, with any bytes read as text, as someone at the disk would. */
const storedMessages = (page: Page) =>
  page.evaluate(async () => {
    const present = (await indexedDB.databases()).some(
      ({ name }) => name === 'bestie-recap-messages',
    );
    if (!present) return null;
    const database = await new Promise<IDBDatabase>((resolve) => {
      const asked = indexedDB.open('bestie-recap-messages');
      asked.onsuccess = () => {
        resolve(asked.result);
      };
    });
    const rows = await new Promise<Record<string, unknown>[]>((resolve) => {
      const asked = database.transaction('chats').objectStore('chats').getAll();
      asked.onsuccess = () => {
        resolve(asked.result as Record<string, unknown>[]);
      };
    });
    database.close();
    return rows.map(({ data, iv, ...plain }): Record<string, unknown> => ({
      ...plain,
      iv: (iv as Uint8Array).length,
      bytes: (data as ArrayBuffer).byteLength,
      text: new TextDecoder().decode(data as ArrayBuffer),
    }));
  });

const countDana = async (page: Page) => {
  await pick(page, 'Dana');
  const said = page.getByText('messages with Dana were counted', { exact: false });
  await expect(said).toBeVisible();
  return said.innerText();
};

test('a first visit makes no database', async ({ page }) => {
  await page.goto('/');
  await expect(button(page, 'Make my recap')).toBeVisible();
  expect(await storedMessages(page)).toBeNull();
});

test('counting a chat again asks only for what is new, from messages kept locked', async ({
  page,
}) => {
  await toPicker(page);
  const first = await countDana(page);
  const pages = await count(page, 'history');
  expect(pages).toBeGreaterThan(1);
  await expect(page.getByText('The messages read are kept too', { exact: false })).toBeVisible();
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  const [row] = (await storedMessages(page)) ?? [];
  expect(row).toMatchObject({ name: 'Dana', year: 2026, iv: 12 });
  expect(Object.keys(row ?? {}).sort()).toEqual(
    ['account', 'bytes', 'first', 'friend', 'iv', 'name', 'text', 'timeZone', 'year'],
  );
  // Neither the words of the chat nor the shape they were packed from.
  expect(row?.['text']).not.toMatch(/did you eat|"sender"|"timestamp"/);

  await button(page, 'Pick another chat').click();
  expect(await countDana(page)).toBe(first);
  expect(await count(page, 'history')).toBe(pages + 1);
});

/** Rewrites a plain field of every row, as another account or another zone would have. */
const spoil = (page: Page, field: 'account' | 'timeZone') =>
  page.evaluate(async (name) => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const asked = indexedDB.open('bestie-recap-messages');
      asked.onsuccess = () => {
        resolve(asked.result);
      };
    });
    const store = database.transaction('chats', 'readwrite').objectStore('chats');
    await new Promise<void>((resolve) => {
      const asked = store.getAll();
      asked.onsuccess = () => {
        for (const row of asked.result as Record<string, unknown>[]) {
          store.delete([row['account'], row['friend']] as number[]);
          store.put({ ...row, [name]: name === 'account' ? 999 : 'Pacific/Apia' });
        }
        store.transaction.oncomplete = () => {
          resolve();
        };
      };
    });
    database.close();
  }, field);

for (const [field, why] of [
  ['account', 'another account read'],
  ['timeZone', 'read in another time zone'],
] as const) {
  test(`messages ${why} are not counted in`, async ({ page }) => {
    await toPicker(page);
    await countDana(page);
    const pages = await count(page, 'history');
    await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
    await spoil(page, field);
    await button(page, 'Pick another chat').click();
    await countDana(page);
    expect(await count(page, 'history')).toBe(pages * 2);
  });
}

test('a chat that deletes its own messages is not kept', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { __temporary: true });
  });
  await toPicker(page);
  await countDana(page);
  const usual = page.getByText('so you will not have to read this chat again', { exact: false });
  await expect(usual).toBeVisible();
  await expect(page.getByText('The messages read are kept too', { exact: false })).toHaveCount(0);
  expect((await storedMessages(page)) ?? []).toEqual([]);
});

test('a chat that starts deleting its messages loses its copy', async ({ page }) => {
  await toPicker(page);
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  await page.evaluate(() => {
    Object.assign(window, { __temporary: true });
  });
  await button(page, 'Pick another chat').click();
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(0);
});

test('the kept messages go with the login', async ({ page }) => {
  await toPicker(page);
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  await button(page, 'Log out').click();
  await expect.poll(() => storedMessages(page)).toBeNull();
});

test('a saved recap from before a figure existed is counted again from kept messages', async ({
  page,
}) => {
  await toPicker(page);
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  const questions = () =>
    page.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? 'null') as {
        recaps: { stats: { questions?: unknown } }[];
      } | null;
      return kept?.recaps[0]?.stats.questions ?? null;
    });
  const before = await questions();
  expect(before).not.toBeNull();
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? '') as {
      recaps: { stats: Record<string, unknown> }[];
    };
    delete kept.recaps[0]?.stats['questions'];
    localStorage.setItem('bestie-recap', JSON.stringify(kept));
  });
  await page.reload();
  await expect(button(page, /My recaps/)).toBeVisible();
  expect(await questions()).toEqual(before);
});

test('after a week away the login ends, and the recaps are still counted again', async ({
  page,
}) => {
  await toPicker(page);
  await countDana(page);
  await button(page, 'Pick another chat').click();
  await page.getByLabel('Search by name').fill('@zarina_k');
  await pick(page, 'Zarina');
  await expect(page.getByText('messages with Zarina were counted', { exact: false })).toBeVisible();
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(2);
  // Both as an earlier build, with one figure fewer, would have left them.
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? '') as {
      recaps: { stats: Record<string, unknown> }[];
    };
    for (const { stats } of kept.recaps) delete stats['questions'];
    localStorage.setItem('bestie-recap', JSON.stringify(kept));
  });
  await alterLogin(page, { usedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 });
  await page.reload();
  const counted = () =>
    page.evaluate(() => {
      const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? 'null') as {
        recaps: { stats: { questions?: unknown } }[];
      } | null;
      return kept?.recaps.filter(({ stats }) => stats.questions !== undefined).length ?? 0;
    });
  await expect.poll(counted).toBe(2);
  await expect.poll(async () => await keptLogin(page)).toBeNull();
  // The login alone ends: the messages stay with their recaps.
  expect(await storedMessages(page)).toHaveLength(2);
});

test('logging in again after the week reads only what is new', async ({ page }) => {
  await toPicker(page);
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  await alterLogin(page, { usedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 });
  await page.reload();
  await expect.poll(async () => await keptLogin(page)).toBeNull();
  await toPicker(page);
  await countDana(page);
  // The page was loaded afresh, so these are this visit's alone.
  expect(await count(page, 'history')).toBe(1);
});

test('deleting a saved recap deletes its messages', async ({ page }) => {
  await toPicker(page);
  await countDana(page);
  await expect.poll(async () => (await storedMessages(page))?.length).toBe(1);
  await page.goto('/');
  await button(page, /My recaps/).click();
  await button(page, /^Delete/).click();
  await expect.poll(async () => (await storedMessages(page))?.length ?? 0).toBe(0);
});

test('going to the phone form while the QR step is still loading leaves it usable', async ({
  page,
}) => {
  await page.route('**/assets/fake-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    await route.continue();
  });
  await page.goto('/');
  await button(page, 'Make my recap').click();
  await button(page, 'Scan a QR code: no number, no code').click();
  await button(page, 'Use a phone number instead').click();
  await page.getByLabel('Phone number').fill('+7 700 000 0000');
  await expect(button(page, 'Send code')).toBeEnabled();
});

test('leaving the QR code stops the wait and says nothing about logging out', async ({ page }) => {
  await toCode(page);
  await button(page, 'Cancel').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => count(page, 'scanStopped')).toBe(1);
  // In case a phone had said yes unheard. Nothing on screen waits for it or reports it.
  await expect.poll(() => count(page, 'logOut')).toBe(1);
  await expect(page.getByText('could not log out', { exact: false })).toHaveCount(0);
});

test('a phone login left unanswered is logged out before a scan gives its connection up', async ({
  page,
}) => {
  await page.goto('/');
  await button(page, 'Make my recap').click();
  await page.getByLabel('Phone number').fill('+7 700 000 0000');
  await button(page, 'Send code').click();
  await enterCode(page, '33333');
  await expect(alert(page)).toContainText('did not answer');
  await button(page, 'Change the number').click();
  await button(page, 'Scan a QR code: no number, no code').click();
  await expect(page.getByRole('img', { name: 'QR code for logging in' })).toBeVisible();
  const made = await calls(page);
  expect(made.indexOf('logOut')).toBeGreaterThan(made.indexOf('signIn'));
  expect(made.indexOf('logOut')).toBeLessThan(made.indexOf('scanIn'));
});

test('a failed scan says why and offers a new code', async ({ page }) => {
  await toCode(page);
  await scanned(page, 'clock');
  await expect(alert(page)).toContainText('clock looks wrong');
  await button(page, 'Show a new code').click();
  await expect(page.getByRole('img', { name: 'QR code for logging in' })).toBeVisible();
});

test('a login left unused for a week is ended on the next visit', async ({ page }) => {
  await toPicker(page);
  await alterLogin(page, { usedAt: Date.now() - 8 * 24 * 60 * 60 * 1000 });
  await page.reload();
  await expect.poll(() => count(page, 'logOut')).toBe(1);
  await expect(page.getByText('This browser is logged in', { exact: false })).toHaveCount(0);
  expect(await keptLogin(page)).toBeNull();
});

test('two quick taps on Log out stay on the site', async ({ page }) => {
  // A page behind ours, for a second step back to fall through to.
  await page.goto('/?behind');
  await toPicker(page);
  const home = page.url();
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await settled(page);
  await walkStory(page);
  await button(page, 'Log out').evaluate((element: HTMLButtonElement) => {
    element.click();
    element.click();
  });
  await expect(button(page, 'Make my recap')).toBeVisible();
  // Time for a second move, if one was asked for, to happen.
  await page.waitForTimeout(500);
  await expect(button(page, 'Make my recap')).toBeVisible();
  expect(page.url()).toBe(home);
});

test('still warns after a sign-in that got no answer, on whatever step follows', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 1);
  await enterCode(page, '33333');
  await expect(alert(page)).toBeVisible();
  await button(page, 'Change the number').click();
  await expect(page.getByLabel('Phone number')).toBeVisible();
  expect(await warnsOnClose(page)).toBe(true);
  // Leaving for the file route ends it.
  await button(page, /Use a chat export/).click();
  await expect.poll(() => calls(page)).toContain('logOut');
});

test('Cancel while a step back is under way ends on the intro, not off the site', async ({
  page,
}) => {
  await page.goto('/?behind');
  await toPicker(page);
  const home = page.url();
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await settled(page);
  await page.goBack();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await button(page, 'Log out').click();
  await expect(page.getByText('Logging out.', { exact: false })).toHaveCount(0);
  await page.goForward();
  await expect(page.getByLabel('Phone number')).toBeVisible();
  // Added after the app's own listener: by now the app has asked to step back from the
  // forgotten story, and the browser has not done it yet. With nothing to log out of,
  // Cancel leaves at once.
  await page.evaluate(() => {
    window.addEventListener('popstate', () => {
      if ((history.state as { depth?: number } | null)?.depth !== 2) return;
      const all = Array.from(document.querySelectorAll('button'));
      all.find((each) => each.textContent === 'Cancel')?.click();
    });
  });
  await page.goForward();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await page.waitForTimeout(500);
  expect(page.url()).toBe(home);
});

for (const [figure, says] of [
  ['topEmojis', 'can no longer be opened'],
  ['period', 'could not be loaded or shown'],
] as const) {
  test(`a saved recap with a spoiled ${figure} says so instead of going blank`, async ({ page }) => {
    await toPicker(page);
    await pick(page, 'Dana');
    await expect.poll(() => sent.length).toBe(1);
    await page.evaluate((spoiled) => {
      const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? '') as {
        recaps: { stats: Record<string, unknown> }[];
      };
      for (const each of kept.recaps) each.stats[spoiled] = null;
      localStorage.setItem('bestie-recap', JSON.stringify(kept));
    }, figure);
    await page.reload();
    await button(page, 'My recaps (1)').click();
    await button(page, /Dana: /).click();
    await expect(alert(page)).toContainText(says);
  });
}

const breakCards = (page: Page) =>
  // Stands for any fault in drawing a card.
  page.evaluate(() => {
    window.encodeURIComponent = () => {
      throw new Error('no card');
    };
  });

test('a story that cannot be drawn offers a log out, and a reload that keeps you in', async ({
  page,
}) => {
  await toPicker(page);
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  await breakCards(page);
  await button(page, 'Show my recap').click();
  await expect(alert(page)).toContainText('could not be loaded or shown');
  await expect(button(page, 'Reload')).toBeVisible();
  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => count(page, 'logOut')).toBe(1);
  expect(await keptLogin(page)).toBeNull();
});

test('a story that cannot be drawn with a login not kept offers only a log out', async ({
  page,
}) => {
  await refuseStorage(page);
  await toPicker(page);
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  await breakCards(page);
  await button(page, 'Show my recap').click();
  await expect(alert(page)).toContainText('could not be loaded or shown');
  await expect(button(page, 'Reload')).toHaveCount(0);
  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => calls(page)).toContain('logOut');
});

test.describe('a login screen that cannot be fetched', () => {
  // The browser reports the failed download itself.
  test.use({ allowNoise: true });

  test('offers a reload, not a blank page', async ({ page }) => {
    await page.route('**/assets/Mine-*.js', (route) => route.abort());
    await page.goto('/');
    await button(page, 'Make my recap').click();
    await expect(alert(page)).toContainText('could not be loaded');
    await expect(button(page, 'Reload')).toBeVisible();
  });
});

test('asks for the password only when the account has one', async ({ page }) => {
  await page.goto('/');
  await sendCode(page, 2);
  await enterCode(page);
  await expect(heading(page)).toHaveText('Two-step verification');
  await expect(page.getByText('Hint: name of a pet')).toBeVisible();
  // So that the browser does not offer to save it for every page on the address.
  await expect(page.locator('input[type=password]')).toHaveAttribute('autocomplete', 'one-time-code');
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

test('puts those you message most on top, and says how many chats it checked', async ({
  page,
}) => {
  await toPicker(page);
  await expect(page.getByRole('heading', { name: 'People you message most' })).toBeVisible();
  await expect(page.getByRole('listitem').first()).toHaveText('DDana');
  await expect(page.getByText('Chats checked: 12.')).toBeVisible();
  await expect(page.getByText('only "joined Telegram": 2.', { exact: false })).toBeVisible();
  await fits(page);
});

test('finds someone the list missed by asking Telegram, and reads that chat', async ({ page }) => {
  await toPicker(page);
  const box = page.getByLabel('Search by name');
  await expect(page.getByText('reads your contact list', { exact: false })).toBeVisible();
  await box.fill('z');
  await expect(page.getByText('Type at least two letters', { exact: false })).toBeVisible();
  // One letter is not worth a request.
  expect(await count(page, 'search')).toBe(0);

  await box.fill('@zarina_k');
  await expect(page.getByRole('listitem')).toHaveText(['ZZarina@zarina_k']);
  expect(await count(page, 'search')).toBe(1);
  await fits(page);
  await pick(page, 'Zarina');
  await expect(heading(page)).toHaveText('Your recap is ready');
});

test('says so when a search falls short, and how long to wait', async ({ page }) => {
  await toPicker(page);
  await page.getByLabel('Search by name').fill('broken');
  await expect(page.getByText('search did not go through', { exact: false })).toBeVisible();
  await page.getByLabel('Search by name').fill('flood');
  await expect(page.getByText(/asked to wait (90|89) sec/)).toBeVisible();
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

test('cancelling a read goes back to the chats, still logged in', async ({ page }) => {
  await toPicker(page);
  await pick(page, 'Slow reader');
  await expect(page.getByText('messages so far', { exact: false })).toBeVisible();
  await fits(page);
  await button(page, 'Cancel').click();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await expect(page.getByRole('listitem')).toHaveCount(7);
  // And the next chat can be read straight away.
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  expect(await count(page, 'logOut')).toBe(0);
});

test('the browser Back button leaves the flow and keeps the login', async ({ page }) => {
  await toPicker(page);
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => calls(page)).toContain('destroy');
  expect(await count(page, 'logOut')).toBe(0);
  expect((await keptLogin(page))?.key).toBe('fake-login:1');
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
  // Kept on the device, so closing the page loses nothing.
  expect(await warnsOnClose(page)).toBe(false);
});

test('warns before closing when the browser would not keep the login', async ({ page }) => {
  await refuseStorage(page);
  await toPicker(page);
  expect(await warnsOnClose(page)).toBe(true);
  await pick(page, 'Dana');
  await expect(heading(page)).toHaveText('Your recap is ready');
  await expect(page.getByText('would not keep the login', { exact: false })).toBeVisible();
  expect(await warnsOnClose(page)).toBe(true);
  await button(page, 'Show my recap').click();
  await settled(page);
  expect(await warnsOnClose(page)).toBe(true);
  await button(page, 'Close').click();
  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect.poll(() => warnsOnClose(page)).toBe(false);
});

test('Back during a slow log out keeps saying so until it is done', async ({ page }) => {
  await toPicker(page, 7);
  await button(page, 'Log out').click();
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
  await button(page, 'Log out').click();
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
  expect(await keptLogin(page)).toBeNull();
});

test('a log out that fails is never hidden', async ({ page }) => {
  await withoutShareSheet(page);
  await toPicker(page, 6);
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await walkStory(page);
  await button(page, 'Log out').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await expect(page.getByText('We could not log out.', { exact: false })).toBeVisible();
});

test('going Forward to a forgotten story never hides an open login', async ({ page }) => {
  await toPicker(page);
  await pick(page, 'Dana');
  await button(page, 'Show my recap').click();
  await settled(page);
  await page.goBack();
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await page.goBack();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await page.goForward();
  await expect(heading(page)).toHaveText('Who is your bestie?');

  // The story's entry is still ahead, but the story is gone.
  await page.goForward();
  await page.waitForTimeout(300);
  await expect(heading(page)).toHaveText('Who is your bestie?');
  await expect(button(page, 'Log out')).toBeVisible();
});

test('the end screen does not claim a save the browser refused', async ({ page }) => {
  await refuseStorage(page);
  await toPicker(page);
  await pick(page, 'Dana');
  await expect(page.getByText('would not save the recap', { exact: false })).toBeVisible();
  await button(page, 'Show my recap').click();
  await walkStory(page);
  await expect(page.getByText('would not save the recap', { exact: false })).toBeVisible();
  await expect(page.getByText('saved on this device', { exact: false })).toHaveCount(0);
});

test('a chat export sends its totals once, and nothing if you leave before it is read', async ({
  page,
}) => {
  // As slow as a large file, so that there is time to leave.
  await page.addInitScript(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- re-bound by call
    const read = Blob.prototype.text;
    Blob.prototype.text = async function (this: Blob) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return read.call(this);
    };
  });
  await page.goto('/');
  await openImport(page);
  await page.getByLabel('Choose result.json').setInputFiles(upload(exportFile()));
  await button(page, 'Back').click();
  await expect(button(page, 'Make my recap')).toBeVisible();
  await page.waitForTimeout(1500);
  expect(sent).toEqual([]);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await openImport(page);
  await page.getByLabel('Choose result.json').setInputFiles(upload(exportFile()));
  await expect(button(page, 'Show my recap')).toBeVisible();
  await expect.poll(() => sent.length).toBe(1);
  expect(await count(page, 'sendCode')).toBe(0);
});

test.describe('fifteen quiet minutes, with a login the browser would not keep', () => {
  test.beforeEach(async ({ page }) => {
    await refuseStorage(page);
  });

  test('log out behind an open story without closing it', async ({ page }) => {
    await page.clock.install();
    await toPicker(page);
    await pick(page, 'Dana');
    await button(page, 'Show my recap').click();
    await expect(card(page)).toBeVisible();
    await page.clock.fastForward('16:00');
    await expect.poll(() => count(page, 'logOut')).toBe(1);
    await expect(card(page)).toBeVisible();
    await walkStory(page);
    // Nothing on the end screen may speak of a login that is over.
    await expect(page.getByText('You are logged out.')).toBeVisible();
    await expect(page.getByText('still logged in', { exact: false })).toHaveCount(0);
    await expect(button(page, 'Pick another chat')).toHaveCount(0);
    await expect(button(page, 'Log out')).toHaveCount(0);
    await page.goBack();
    await expect(heading(page)).toHaveText('Stopped after 15 quiet minutes');
  });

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

  test('end a read that has stopped arriving', async ({ page }) => {
    await page.clock.install();
    await toPicker(page);
    // The fake's friend 4 sends one page and then nothing.
    await pick(page, 'Slow');
    await page.clock.fastForward('16:00');
    await expect(heading(page)).toHaveText('Stopped after 15 quiet minutes');
    await expect(page.getByText('You are logged out.')).toBeVisible();
    expect(await count(page, 'logOut')).toBe(1);
  });
});

test('fifteen quiet minutes do not end a kept login', async ({ page }) => {
  await page.clock.install();
  await toPicker(page);
  await page.clock.fastForward('16:00');
  await expect(heading(page)).toHaveText('Who is your bestie?');
  expect(await count(page, 'logOut')).toBe(0);
});

test('rounded totals go once for each count, with no box to tick', async ({ page }) => {
  await toPicker(page);
  expect(sent).toEqual([]);
  await pick(page, 'Dana');
  await expect.poll(() => sent.length).toBe(1);
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await expect(page.getByText('database backups', { exact: false })).toBeVisible();
  // Written out, not taken from the code: this list is what the notice promises.
  expect(Object.keys(sent[0]?.body ?? {})).toEqual([
    'year',
    'messages',
    'activeDays',
    'streakDays',
    'conversations',
    'replySeconds',
    'voiceMessages',
    'voiceSeconds',
    'photos',
    'stickers',
    'busiestDayMessages',
    'longestSilenceHours',
    'nightMessages',
    'laughs',
    'shouts',
    'questions',
    'busiestHour',
    'busiestWeekday',
    'busiestMonth',
  ]);
  expect(JSON.stringify(sent[0]?.body)).not.toMatch(/Dana|Aida|7700/);
  expect(sent[0]?.origin).toBe(new URL(FAKE_ORIGIN).origin);

  await button(page, 'Show my recap').click();
  await walkStory(page);
  await expect(page.getByText('sent to us for analytics', { exact: false })).toBeVisible();
  await fits(page);
  expect(sent).toHaveLength(1);
});
