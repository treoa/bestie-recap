// The messages read from a chat, kept on this device so that a recap can be counted again
// without reading it from Telegram again: for a new kind of figure, or the messages since.
// They never leave the device. They are packed and locked with a key the browser will not
// hand out, so the database holds no readable words; whatever can run as this page can
// still read them. They go with the login. Lint allows IndexedDB here alone.

import { computeRecap, type Message, type RecapStats } from '@bestie/core';
import { keptLogin } from './telegram/kept-login.ts';

/**
 * Only a copy of the site with an address of its own keeps them: on a shared one every
 * other page could read them (README).
 */
export const keepsMessages: boolean =
  import.meta.env.MODE === 'fake' || import.meta.env.VITE_KEEP_MESSAGES === '1';

const DATABASE = 'bestie-recap-messages';

export interface Chat {
  /** The friend's Telegram id. */
  friend: number;
  year: number;
  /** The friend's first name and the year's first message, which a saved recap also has. */
  name: string;
  first: number | null;
  timeZone: string;
}

interface Row extends Chat {
  /** A digest of the login that read them: another account's are never counted in. */
  login: string;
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
    asked.result.createObjectStore('chats', { keyPath: 'friend' });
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

async function digest(key: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return new Uint8Array(hash).join('.');
}

async function loggedInAs(): Promise<string | null> {
  const key = keptLogin()?.key;
  return key === undefined ? null : digest(key);
}

async function open(database: IDBDatabase, { iv, data }: Row): Promise<Message[]> {
  const packed = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    await lock(database),
    data,
  );
  const unpacked = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
  return (await new Response(unpacked).json()) as Message[];
}

/**
 * Keeps what the login with this key read from a chat, newest first, in place of what was
 * kept before. True when it is on the device.
 */
export function remember(
  chat: Chat,
  key: string,
  messages: readonly Message[],
): Promise<boolean> {
  if (!keepsMessages) return Promise.resolve(false);
  return inTurn(
    () =>
      using(async (database) => {
        const text = new Blob([JSON.stringify(messages)]).stream();
        const packed = await new Response(
          text.pipeThrough(new CompressionStream('gzip')),
        ).arrayBuffer();
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv },
          await lock(database),
          packed,
        );
        const login = await digest(key);
        // Logged out meanwhile, here or in another tab: nothing more is put on the device.
        if (keptLogin()?.key !== key) return false;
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
        store.put({ ...chat, login, iv, data } satisfies Row);
        return written;
      }),
    false,
  );
}

/**
 * What is kept from this chat, newest first. Empty when there is nothing, or it was read by
 * another login or in another time zone, where the year began at another hour.
 */
export function recall(friend: number, year: number, timeZone: string): Promise<Message[]> {
  if (!keepsMessages) return Promise.resolve([]);
  return inTurn(
    () =>
      using(async (database) => {
        const row = await done(chats(database).get(friend) as IDBRequest<Row | undefined>);
        if (row?.year !== year || row.timeZone !== timeZone) return [];
        return row.login === (await loggedInAs()) ? open(database, row) : [];
      }),
    [],
  );
}

/**
 * The figures of a saved recap counted afresh from the messages the login with `key` read,
 * 'none' without any for it.
 */
export function countAgain(
  name: string,
  first: number | null,
  key: string | undefined,
): Promise<RecapStats | 'none' | 'failed'> {
  if (!keepsMessages) return Promise.resolve('none');
  return inTurn<RecapStats | 'none' | 'failed'>(
    () =>
      using(async (database) => {
        const login = key === undefined ? null : await digest(key);
        const row = (await rows(database)).find(
          (kept) => kept.login === login && kept.name === name && kept.first === first,
        );
        if (!row) return 'none';
        const { year, timeZone } = row;
        return computeRecap(await open(database, row), {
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
          if (gone(row)) await done(chats(database, 'readwrite').delete(row.friend));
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
