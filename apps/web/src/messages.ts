// Messages read from a chat, stored on this device so the recap can be recounted without reading
// from Telegram again (for new statistics or newer messages).
//
// They only leave the device inside an encrypted copy the user asks for (share/link.ts). They're
// stored compressed and encrypted with a non-extractable key, so the database has no readable text,
// but any script running on this origin can still read them. Logging out deletes them, as does
// deleting the recap. Lint only allows IndexedDB in this file.

import { computeRecap, type Message, type RecapStats } from '@bestie/core';
import { pack, unpack } from './pack.ts';

/**
 * Only builds that opt in keep messages, because every page on the same origin could use them (see
 * README).
 */
export const keepsMessages: boolean =
  import.meta.env.MODE === 'fake' || import.meta.env.VITE_KEEP_MESSAGES === '1';

const DATABASE = 'bestie-recap-messages';

export interface Chat {
  /** Telegram ids of the account that read the chat and of the friend. */
  account: number;
  friend: number;
  year: number;
  /** The friend's first name and the year's first message, matching the saved recap. */
  name: string;
  first: number | null;
  timeZone: string;
  /**
   * Arrived by a link, which anyone could make, so it's never used as the base for a later read.
   */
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

/** Longer than any write should take, so a stuck database can't block a read. */
const PATIENCE_MS = 15_000;

/** Run operations one at a time, so a logout can't be overtaken by an earlier save. */
let last: Promise<unknown> = Promise.resolve();

/** If storage fails the user just has to read the chat again, so errors aren't reported. */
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
 * Stores a chat's messages (newest first), replacing what was there, unless `wanted` returns false
 * by the time they're ready. Returns true once saved.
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
        // Messages from a link only replace ones read here if they're newer. Otherwise a newer
        // recap saved from the link would sit next to older messages, and the next recount would
        // undo it.
        if (chat.brought && before && !before.brought) {
          if (before.name !== chat.name) return false;
          const held = await open(database, before);
          if (held && !((messages[0]?.timestamp ?? 0) > (held[0]?.timestamp ?? 0))) return false;
        }
        // Logged out in the meantime (here or in another tab), so don't write anything.
        if (!wanted()) return false;
        const store = chats(database, 'readwrite');
        // Only report success after the commit: a full disk can still fail the transaction.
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
 * Returns the stored messages for a chat, newest first. Empty if there are none, or they were read
 * in a different time zone (where the year starts at another hour).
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

/** Whether messages for a saved recap are already stored. */
export function holds(name: string, first: number | null): Promise<boolean> {
  if (!keepsMessages) return Promise.resolve(false);
  return inTurn(
    () => using(async (database) => (await find(database, name, first)) !== undefined),
    false,
  );
}

/** The stored messages for a saved recap, to include in a link. Null if there are none. */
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

/** Recounts a saved recap from stored messages. Returns 'none' if there aren't any. */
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

/** Also runs in builds that don't keep messages, since an earlier build may have. */
export function forgetAllMessages(): Promise<void> {
  return inTurn(async () => {
    await done(indexedDB.deleteDatabase(DATABASE));
  }, undefined);
}
