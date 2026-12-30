// The messages read from a chat, kept on this device so that a recap can be counted again
// without reading it from Telegram again: for a new kind of figure, or the messages since.
// They leave it only inside a locked copy somebody asks for (share/link.ts). They are packed
// and locked with a key the browser will not hand out, so the database holds no readable
// words; whatever can run as this page can still read them. Log out deletes them, and so
// does deleting their recap. Lint allows IndexedDB here alone.

import { computeRecap, type Message, type RecapStats } from '@bestie/core';
import { pack, unpack } from './pack.ts';

/**
 * Only a build that says so keeps them: every page at the site's address could use them
 * (README).
 */
export const keepsMessages: boolean =
  import.meta.env.MODE === 'fake' || import.meta.env.VITE_KEEP_MESSAGES === '1';

const DATABASE = 'bestie-recap-messages';

export interface Chat {
  /** The Telegram ids of whose account read it and of who it is with. */
  account: number;
  friend: number;
  year: number;
  /** The friend's first name and the year's first message, which a saved recap also has. */
  name: string;
  first: number | null;
  timeZone: string;
  /** Came by a link, which anyone can make: never built on by a later reading. */
  brought?: boolean;
}

export interface Kept {
  chat: Chat;
  messages: Message[];
}

interface Row extends Chat {
  iv: Uint8Array<ArrayBuffer>;
  data: ArrayBuffer;
}

/** Longer than any write here takes. A database that never answers must not stop a reading. */
const PATIENCE_MS = 15_000;

/** One thing at a time, so that a log out cannot be overtaken by a save begun before it. */
let last: Promise<unknown> = Promise.resolve();

/** A browser that will not store costs only a second reading, so failures are not reported. */
function inTurn<T>(work: () => Promise<T>, otherwise: T): Promise<T> {
  const next = last.then(
    () =>
      new Promise<T>((resolve) => {
        const late = setTimeout(resolve, PATIENCE_MS, otherwise);
        void work()
          .then(resolve, () => {
            resolve(otherwise);
          })
          .finally(() => {
            clearTimeout(late);
          });
      }),
  );
  last = next;
  return next;
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(new Error('storage'));
    };
  });

async function using<T>(work: (database: IDBDatabase) => Promise<T>): Promise<T> {
  const asked = indexedDB.open(DATABASE, 1);
  asked.onupgradeneeded = () => {
    asked.result.createObjectStore('chats', { keyPath: ['account', 'friend'] });
    asked.result.createObjectStore('lock');
  };
  const database = await done(asked);
  try {
    return await work(database);
  } finally {
    database.close();
  }
}

const chats = (database: IDBDatabase, mode: IDBTransactionMode = 'readonly') =>
  database.transaction('chats', mode).objectStore('chats');

const rows = (database: IDBDatabase) => done(chats(database).getAll() as IDBRequest<Row[]>);

async function lock(database: IDBDatabase): Promise<CryptoKey> {
  const store = () => database.transaction('lock', 'readwrite').objectStore('lock');
  const found = await done(store().get(1) as IDBRequest<CryptoKey | undefined>);
  if (found) return found;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ]);
  await done(store().put(made, 1));
  return made;
}

async function open(database: IDBDatabase, { iv, data }: Row): Promise<Message[] | null> {
  const packed = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    await lock(database),
    data,
  );
  return unpack(packed);
}

/**
 * Keeps what was read from a chat, newest first, in place of what was kept before, unless
 * `wanted` says no by the time it is ready. True when it is on the device.
 */
export function remember(
  chat: Chat,
  messages: readonly Message[],
  wanted: () => boolean = () => true,
): Promise<boolean> {
  if (!keepsMessages) return Promise.resolve(false);
  return inTurn(
    () =>
      using(async (database) => {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          await lock(database),
          await pack(messages),
        );
        const before = await done(
          chats(database).get([chat.account, chat.friend]) as IDBRequest<Row | undefined>,
        );
        // A link's copy stands in for one read here only where it goes further. Otherwise
        // a newer recap saved from it would sit beside older messages, and the next count
        // would take it back.
        if (chat.brought && before && !before.brought) {
          if (before.name !== chat.name) return false;
          const held = await open(database, before);
          if (held && !((messages[0]?.timestamp ?? 0) > (held[0]?.timestamp ?? 0))) return false;
        }
        // Logged out meanwhile, here or in another tab: nothing more is put on the device.
        if (!wanted()) return false;
        const store = chats(database, 'readwrite');
        // Not true until it is committed: a full disk can still undo a request that worked.
        const written = new Promise<boolean>((resolve, reject) => {
          store.transaction.oncomplete = () => {
            resolve(true);
          };
          store.transaction.onabort = () => {
            reject(new Error('storage'));
          };
        });
        store.put({ ...chat, iv, data } satisfies Row);
        return written;
      }),
    false,
  );
}

/**
 * What is kept from this chat, newest first. Empty when there is nothing, or it was read in
 * another time zone, where the year began at another hour.
 */
export function recall(
  account: number,
  friend: number,
  year: number,
  timeZone: string,
): Promise<Message[]> {
  if (!keepsMessages) return Promise.resolve([]);
  return inTurn(
    () =>
      using(async (database) => {
        const row = await done(chats(database).get([account, friend]) as IDBRequest<Row | undefined>);
        if (row?.year !== year || row.timeZone !== timeZone || row.brought) return [];
        return (await open(database, row)) ?? [];
      }),
    [],
  );
}

const find = async (database: IDBDatabase, name: string, first: number | null) =>
  (await rows(database)).find((kept) => kept.name === name && kept.first === first);

/** Whether messages for a saved recap are here already. */
export function holds(name: string, first: number | null): Promise<boolean> {
  if (!keepsMessages) return Promise.resolve(false);
  return inTurn(
    () => using(async (database) => (await find(database, name, first)) !== undefined),
    false,
  );
}

/** What is kept for a saved recap, to go with a copy of it. Null when there is nothing. */
export function keptFor(name: string, first: number | null): Promise<Kept | null> {
  if (!keepsMessages) return Promise.resolve(null);
  return inTurn<Kept | null>(
    () =>
      using(async (database) => {
        const row = await find(database, name, first);
        const messages = row && (await open(database, row));
        if (!row || !messages) return null;
        const { account, friend, year, timeZone } = row;
        return { chat: { account, friend, year, name, first, timeZone }, messages };
      }),
    null,
  );
}

/** The figures of a saved recap counted afresh, 'none' without messages for it. */
export function countAgain(
  name: string,
  first: number | null,
): Promise<RecapStats | 'none' | 'failed'> {
  if (!keepsMessages) return Promise.resolve('none');
  return inTurn<RecapStats | 'none' | 'failed'>(
    () =>
      using(async (database) => {
        const row = await find(database, name, first);
        const messages = row && (await open(database, row));
        if (!row || !messages) return 'none';
        const { year, timeZone } = row;
        return computeRecap(messages, {
          period: { from: `${String(year)}-01-01`, to: `${String(year + 1)}-01-01` },
          timeZone,
        });
      }),
    'failed',
  );
}

export function forgetMessages(gone: (chat: Chat) => boolean): Promise<void> {
  if (!keepsMessages) return Promise.resolve();
  return inTurn(
    () =>
      using(async (database) => {
        for (const row of await rows(database)) {
          if (gone(row)) {
            await done(chats(database, 'readwrite').delete([row.account, row.friend]));
          }
        }
      }),
    undefined,
  );
}

/** In a build that keeps none too: one before it may have. */
export function forgetAllMessages(): Promise<void> {
  return inTurn(async () => {
    await done(indexedDB.deleteDatabase(DATABASE));
  }, undefined);
}
