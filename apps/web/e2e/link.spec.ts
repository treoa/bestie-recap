// A recap on a second device. The server is the real Worker code on SQLite, answering in
// this test process; each browser context stands for a device of its own.

import { expect, type BrowserContext, type Page } from '@playwright/test';
import { FAKE_ORIGIN } from '../playwright.config.ts';
import { pack } from '../src/pack.ts';
import { ORIGIN, SERVER, setUp } from '../test/server.ts';
import worker from '../worker/index.ts';
import { card, next, settled, test } from './helpers.ts';

test.use({ baseURL: FAKE_ORIGIN });

let server = setUp();
/** Every request for a copy, from any device. */
let asked: string[] = [];

/** The test build has no server, so the Worker answers here, as if the site had asked. */
async function serve(context: BrowserContext) {
  await context.route('**/api/recap**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    asked.push(`${request.method()} ${pathname}`);
    const body = request.postData();
    const answer = await worker.fetch(
      new Request(`${SERVER}${pathname}`, {
        method: request.method(),
        ...(body !== null && { body }),
        headers: { origin: ORIGIN },
      }),
      server.env,
    );
    await route.fulfill({ status: answer.status, body: await answer.text() });
  });
  await context.route('**/api/stats', (route) => route.fulfill({ status: 204 }));
}

test.beforeEach(async ({ context }) => {
  server = setUp();
  asked = [];
  await serve(context);
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const linkField = (page: Page) => page.getByLabel('Link to this recap');

/** No sideways scroll, and the button that opens a saved recap keeps most of the line. */
async function listFits(page: Page) {
  const spill = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(spill).toBeLessThanOrEqual(0);
  const entry = await button(page, /messages, saved/).boundingBox();
  expect(entry?.width).toBeGreaterThan((page.viewportSize()?.width ?? 0) / 2);
  expect(entry?.height).toBeLessThan(120);
}

async function walkStory(page: Page) {
  while ((await card(page).count()) > 0) {
    await settled(page);
    await next(page);
  }
}

/** Logs in, counts one chat and watches it to the last screen. */
async function count(page: Page) {
  await page.goto('/');
  await button(page, 'Make my recap').click();
  await page.getByLabel('Phone number').fill('+7 700 000 0001');
  await button(page, 'Send code').click();
  await page.getByLabel('Code', { exact: true }).fill('12345');
  await button(page, 'Log in').click();
  await button(page, /Dana/).click();
  await button(page, 'Show my recap').click();
  await walkStory(page);
  await expect(heading(page)).toHaveText('That was your year');
}

async function makeLink(page: Page): Promise<string> {
  await button(page, 'Open on another device').click();
  await button(page, 'Make the link').click();
  await expect(linkField(page)).toHaveValue(/#r=[\w-]{22}\.[\w-]{43}$/);
  return linkField(page).inputValue();
}

/** Opens a link and takes the offer to save it. */
async function openAndSave(page: Page, link: string) {
  await page.goto(link);
  await button(page, 'Save and watch').click();
  await expect(card(page)).toBeVisible();
}

/** A second device: its own storage, the same server. */
async function otherDevice(page: Page) {
  const browser = page.context().browser();
  if (!browser) throw new Error('no browser');
  const context = await browser.newContext({ viewport: page.viewportSize() });
  await serve(context);
  return context.newPage();
}

const entries = (page: Page) =>
  page.evaluate(
    () =>
      (
        JSON.parse(localStorage.getItem('bestie-recap') ?? '{"recaps":[]}') as {
          recaps: { friend: string; online?: unknown }[];
        }
      ).recaps,
  );

test('nothing goes online until asked, then the link opens the recap elsewhere', async ({
  page,
}) => {
  await count(page);
  await button(page, 'Open on another device').click();
  await expect(page.getByText('We cannot read it', { exact: false })).toBeVisible();
  expect(asked).toEqual([]);

  await button(page, 'Make the link').click();
  await expect(linkField(page)).toHaveValue(/#r=/);
  const link = await linkField(page).inputValue();
  // The folder the site is served from, which is not always the root.
  const home = new URL('.', page.url()).href;
  expect(link.startsWith(`${home}#r=`)).toBe(true);
  expect(server.copies()).toHaveLength(1);
  const id = String(server.copies()[0]?.['id']);
  expect(asked).toEqual(['POST /api/recap', `POST /api/recap/${id}/part/0`]);

  const phone = await otherDevice(page);
  await phone.goto(link);
  await expect(phone.getByText(/Aida & Dana: [\d,]+ messages\./)).toBeVisible();
  // Nothing is written until the tap.
  expect(await entries(phone)).toEqual([]);
  await button(phone, 'Save and watch').click();
  await expect(card(phone)).toBeVisible();
  // The key is gone from the address bar, and was in no request.
  expect(phone.url()).toBe(home);
  expect(asked.join(' ')).not.toContain(link.split('.').at(-1) ?? link);
  await walkStory(phone);
  await expect(phone.getByText('opened from a link', { exact: false })).toBeVisible();
  expect((await entries(phone)).map((entry) => entry.friend)).toEqual(['Dana']);
  expect((await entries(phone))[0]).not.toHaveProperty('online');

  await button(phone, 'My recaps').click();
  await expect(heading(phone)).toHaveText('My recaps');
  await phone.goBack();
  await expect(button(phone, 'Try demo')).toBeVisible();
});

/** How many chats this device keeps the messages of. */
const chatsKept = (page: Page) =>
  page.evaluate(async () => {
    const names = (await indexedDB.databases()).map(({ name }) => name);
    if (!names.includes('bestie-recap-messages')) return 0;
    const database = await new Promise<IDBDatabase>((resolve) => {
      const asked = indexedDB.open('bestie-recap-messages');
      asked.onsuccess = () => {
        resolve(asked.result);
      };
    });
    const found = await new Promise<number>((resolve) => {
      const asked = database.transaction('chats').objectStore('chats').count();
      asked.onsuccess = () => {
        resolve(asked.result);
      };
    });
    database.close();
    return found;
  });

/** How many of the saved recaps have the figure a later build might have added. */
const withQuestions = (page: Page) =>
  page.evaluate(
    () =>
      (
        JSON.parse(localStorage.getItem('bestie-recap') ?? '{"recaps":[]}') as {
          recaps: { stats: { questions?: unknown } }[];
        }
      ).recaps.filter(({ stats }) => stats.questions !== undefined).length,
  );

test('the messages go with the link, and the other device counts from them with no login', async ({
  page,
}) => {
  await count(page);
  await button(page, 'Open on another device').click();
  await expect(page.getByLabel('Include the messages')).toBeChecked();
  await expect(page.getByText('can read the whole chat', { exact: false })).toBeVisible();
  await button(page, 'Make the link').click();
  await expect(linkField(page)).toHaveValue(/#r=/);
  await expect(page.getByText('it opens your whole chat', { exact: false })).toBeVisible();
  const link = await linkField(page).inputValue();

  const laptop = await otherDevice(page);
  await laptop.goto(link);
  await expect(laptop.getByText('Its messages come with it', { exact: false })).toBeVisible();
  // Nothing is written until the tap.
  expect(await chatsKept(laptop)).toBe(0);
  await button(laptop, 'Save and watch').click();
  await expect(card(laptop)).toBeVisible();
  await expect.poll(() => chatsKept(laptop)).toBe(1);

  // A later build adds a figure: this device fills it in by itself, from what it now has.
  await laptop.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? '') as {
      recaps: { stats: Record<string, unknown> }[];
    };
    for (const { stats } of kept.recaps) delete stats['questions'];
    localStorage.setItem('bestie-recap', JSON.stringify(kept));
  });
  await laptop.goto('/');
  await expect.poll(() => withQuestions(laptop)).toBe(1);
  await expect(button(laptop, 'My recaps (1)')).toBeVisible();
});

test('logging out leaves no key to the chat here, and the link still works', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const key = link.split('.').at(-1) ?? link;
  expect(JSON.stringify(await entries(page))).toContain(key);
  await button(page, 'Log out').click();
  await expect.poll(async () => JSON.stringify(await entries(page))).not.toContain(key);
  const laptop = await otherDevice(page);
  await laptop.goto(link);
  await expect(button(laptop, 'Save and watch')).toBeVisible();
});

test('a week away ends the login and keeps the link that opens the chat', async ({ page }) => {
  await count(page);
  await makeLink(page);
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('bestie-recap-login') ?? '{}') as object;
    const usedAt = Date.now() - 8 * 24 * 60 * 60 * 1000;
    localStorage.setItem('bestie-recap-login', JSON.stringify({ ...kept, usedAt }));
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('bestie-recap-login')))
    .toBeNull();
  expect((await entries(page))[0]).toHaveProperty('online.whole', true);
});

test('a recap saved without its messages takes them from a later link', async ({ page }) => {
  await count(page);
  await button(page, 'Open on another device').click();
  await page.getByLabel('Include the messages').uncheck();
  await button(page, 'Make the link').click();
  await expect(linkField(page)).toHaveValue(/#r=/);
  const laptop = await otherDevice(page);
  await openAndSave(laptop, await linkField(page).inputValue());
  expect(await chatsKept(laptop)).toBe(0);

  await button(page, 'Delete the online copy').click();
  await expect(page.getByText('The online copy is deleted.', { exact: false })).toBeVisible();
  await page.goto('/');
  await button(page, 'My recaps (1)').click();
  const link = await makeLink(page);
  await laptop.goto('/');
  // The same recap as before, now with something to keep: asked about, not only shown.
  await openAndSave(laptop, link);
  await expect.poll(() => chatsKept(laptop)).toBe(1);
});

test('the device that opened a link is warned before passing it on', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const laptop = await otherDevice(page);
  await laptop.goto(link);
  await button(laptop, 'Watch without saving').click();
  await walkStory(laptop);
  await button(laptop, 'Open on another device').click();
  await expect(laptop.getByText('it opens your whole chat', { exact: false })).toBeVisible();
  // This device keeps no record of the copy, so nothing here promises to delete it.
  await expect(laptop.getByText('Deleting the recap', { exact: false })).toHaveCount(0);
  expect(await chatsKept(laptop)).toBe(0);
});

/** Whether the one chat kept here arrived by a link. */
const brought = (page: Page) =>
  page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve) => {
      const asked = indexedDB.open('bestie-recap-messages');
      asked.onsuccess = () => {
        resolve(asked.result);
      };
    });
    const rows = await new Promise<{ brought?: boolean }[]>((resolve) => {
      const asked = database.transaction('chats').objectStore('chats').getAll();
      asked.onsuccess = () => {
        resolve(asked.result as { brought?: boolean }[]);
      };
    });
    database.close();
    return rows.map((row) => row.brought === true);
  });

/** Puts one message of that time in place of what is kept, as if it had been read here. */
async function readUpTo(page: Page, timestamp: number) {
  const packed = await pack([{ id: 1, timestamp, sender: 'me', kind: 'text', text: 'salem' }]);
  await page.evaluate(
    async (base64) => {
      const done = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve) => {
          request.onsuccess = () => {
            resolve(request.result);
          };
        });
      const database = await done(indexedDB.open('bestie-recap-messages'));
      const chats = () => database.transaction('chats', 'readwrite').objectStore('chats');
      const lock = database.transaction('lock').objectStore('lock');
      const key = await done(lock.get(1) as IDBRequest<CryptoKey>);
      const [row] = await done(chats().getAll() as IDBRequest<object[]>);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
      await done(chats().put({ ...row, brought: false, iv, data }));
      database.close();
    },
    Buffer.from(packed).toString('base64'),
  );
}

test('messages from a link replace older ones kept here, and never later ones', async ({
  page,
}) => {
  await count(page);
  const link = await makeLink(page);
  expect(await brought(page)).toEqual([false]);
  // With the recap gone from the list, the link asks before it is saved again.
  const saveFromLink = async () => {
    await page.evaluate(() => {
      localStorage.removeItem('bestie-recap');
    });
    await page.goto('/');
    await openAndSave(page, link);
    await walkStory(page);
    // Looks up the messages after whatever saving did with them.
    await button(page, 'Open on another device').click();
    await expect(linkField(page)).toBeVisible();
  };

  await readUpTo(page, Date.UTC(2026, 0, 2));
  await saveFromLink();
  expect(await brought(page)).toEqual([true]);

  await readUpTo(page, Date.UTC(2026, 11, 31, 12));
  await saveFromLink();
  expect(await brought(page)).toEqual([false]);

  // A device that only ever had the link keeps them, marked as brought.
  const laptop = await otherDevice(page);
  await openAndSave(laptop, link);
  await expect.poll(() => brought(laptop)).toEqual([true]);
});

test('a link made without the messages carries the recap only', async ({ page }) => {
  await count(page);
  await button(page, 'Open on another device').click();
  await page.getByLabel('Include the messages').uncheck();
  await expect(page.getByText('No messages.', { exact: false })).toBeVisible();
  await button(page, 'Make the link').click();
  await expect(linkField(page)).toHaveValue(/#r=/);
  await expect(page.getByText('it opens your whole chat', { exact: false })).toHaveCount(0);
  expect(asked).toEqual(['POST /api/recap']);

  const laptop = await otherDevice(page);
  await openAndSave(laptop, await linkField(page).inputValue());
  expect(await chatsKept(laptop)).toBe(0);
  // Nor is this device told that the link opens the chat.
  await walkStory(laptop);
  await button(laptop, 'Open on another device').click();
  await expect(linkField(laptop)).toBeVisible();
  await expect(laptop.getByText('it opens your whole chat', { exact: false })).toHaveCount(0);
});

test('shows the same link again rather than making a second copy', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  await button(page, 'Watch again').click();
  await walkStory(page);
  await button(page, 'Open on another device').click();
  await expect(linkField(page)).toHaveValue(link);
  expect(server.copies()).toHaveLength(1);
});

test.describe('a link that leads nowhere', () => {
  // The browser itself logs a refused request.
  test.use({ allowNoise: true });

  test('once its copy is deleted', async ({ page }) => {
    await count(page);
    const link = await makeLink(page);
    await button(page, 'Delete the online copy').click();
    await expect(page.getByText('The link no longer works', { exact: false })).toBeVisible();
    expect(server.copies()).toEqual([]);
    expect((await entries(page))[0]).not.toHaveProperty('online');

    const phone = await otherDevice(page);
    await phone.goto(link);
    await expect(phone.getByRole('alert')).toContainText('This link no longer works');
    expect(await entries(phone)).toEqual([]);
    await button(phone, 'Back').click();
    await expect(button(phone, 'Try demo')).toBeVisible();
  });

  test('when it is cut short, asking the server nothing', async ({ page }) => {
    await page.goto('/#r=abc');
    await expect(page.getByRole('alert')).toContainText('It may be cut short, damaged');
    expect(asked).toEqual([]);
  });

  test('while the server is out of reach, until it is back', async ({ page }) => {
    await count(page);
    const link = await makeLink(page);
    const phone = await otherDevice(page);
    await phone.route('**/api/recap/**', (route) => route.abort());
    await phone.goto(link);
    await expect(phone.getByRole('alert')).toContainText('Could not reach the server');
    await phone.unroute('**/api/recap/**');
    await button(phone, 'Try again').click();
    await expect(button(phone, 'Save and watch')).toBeVisible();
  });
});

test('a link pasted over an open page is opened', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const phone = await otherDevice(page);
  await phone.goto('/');
  await expect(button(phone, 'Try demo')).toBeVisible();
  await openAndSave(phone, link);
});

test('a recap watched without saving leaves nothing on the device', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const phone = await otherDevice(page);
  await phone.goto(link);
  await button(phone, 'Watch without saving').click();
  await walkStory(phone);
  await expect(phone.getByText('It is not saved on this device', { exact: false })).toBeVisible();
  await expect(button(phone, 'My recaps')).toHaveCount(0);
  expect(await entries(phone)).toEqual([]);

  // The same link again, not a second copy, and it can be deleted from here too.
  await button(phone, 'Open on another device').click();
  await expect(linkField(phone)).toHaveValue(link);
  expect(server.copies()).toHaveLength(1);
  await button(phone, 'Delete the online copy').click();
  await expect(phone.getByText('The link no longer works', { exact: false })).toBeVisible();
  expect(server.copies()).toEqual([]);
});

test('its own link, opened where it was made, changes nothing', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const before = await entries(page);
  await page.goto('/');
  await page.goto(link);
  // Already here, messages and all, so there is nothing to ask.
  await expect(card(page)).toBeVisible();
  expect(await entries(page)).toEqual(before);
  await walkStory(page);
  await button(page, 'Open on another device').click();
  await expect(linkField(page)).toHaveValue(link);
  expect(server.copies()).toHaveLength(1);
});

test('after a log out its own link asks before putting the messages back', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  await button(page, 'Log out').click();
  await expect(button(page, 'My recaps (1)')).toBeVisible();
  const before = await entries(page);
  await page.goto(link);
  await button(page, 'Watch without saving').click();
  await expect(card(page)).toBeVisible();
  expect(await entries(page)).toEqual(before);
  expect(await chatsKept(page)).toBe(0);
  await walkStory(page);
  // The recap is still saved here, whatever was tapped.
  await expect(page.getByText('It is not saved', { exact: false })).toHaveCount(0);
  await button(page, 'Open on another device').click();
  await expect(linkField(page)).toHaveValue(link);
  expect(server.copies()).toHaveLength(1);
});

test('says what saving a link would replace', async ({ page }) => {
  await count(page);
  const link = await makeLink(page);
  const phone = await otherDevice(page);
  await openAndSave(phone, link);
  // The same chat, counted differently: as after a later count on this device.
  await phone.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('bestie-recap') ?? '') as {
      recaps: { stats: { total: number } }[];
    };
    const [entry] = kept.recaps;
    if (entry) entry.stats.total = 7;
    localStorage.setItem('bestie-recap', JSON.stringify(kept));
  });
  await phone.goto('/');
  await phone.goto(link);
  await expect(phone.getByText('replaces the recap of this chat', { exact: false })).toContainText(
    '(7 messages)',
  );
  await button(phone, 'Back').click();
  await expect(button(phone, 'Try demo')).toBeVisible();
});

test('deleting a saved recap deletes its online copy too', async ({ page }) => {
  await count(page);
  await makeLink(page);
  await button(page, 'Log out').click();
  await button(page, 'My recaps (1)').click();
  await expect(page.getByText('also deletes its online copy', { exact: false })).toBeVisible();
  await listFits(page);
  // The log out left no key, so there is no link to show: only the right to delete.
  await button(page, 'Open on another device').click();
  await expect(button(page, 'Make the link')).toBeVisible();
  await expect(linkField(page)).toHaveCount(0);
  await listFits(page);
  await button(page, /^Delete Aida/).click();
  await expect(page.getByText('Nothing is saved on this device.')).toBeVisible();
  expect(server.copies()).toEqual([]);
});

test.describe('a server that refuses', () => {
  test.use({ allowNoise: true });

  test('keeps a recap whose online copy could not be deleted', async ({ page }) => {
    await count(page);
    // Without the messages: a link that opens the chat is forgotten at log out.
    await button(page, 'Open on another device').click();
    await page.getByLabel('Include the messages').uncheck();
    await button(page, 'Make the link').click();
    await expect(linkField(page)).toHaveValue(/#r=/);
    await button(page, 'Log out').click();
    await button(page, 'My recaps (1)').click();
    await page.context().route('**/api/recap/**', (route) => route.fulfill({ status: 403 }));
    await button(page, /^Delete Aida/).click();
    await expect(page.getByRole('alert')).toContainText('the recap was kept');
    expect(await entries(page)).toHaveLength(1);

    // Asked a second time, it goes from this device whatever the server says.
    await button(page, /^Delete Aida/).click();
    await expect(page.getByText('Nothing is saved on this device.')).toBeVisible();
    expect(await entries(page)).toEqual([]);
  });
});
