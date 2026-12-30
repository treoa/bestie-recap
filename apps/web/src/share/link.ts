// Opening a recap on another device. It's encrypted here with a new key and only the ciphertext is
// uploaded. The key is in the link after '#', which browsers never send to a server. The messages
// can be included, encrypted the same way, so the other device can recount the recap. Nothing
// happens unless the user creates or opens a link. Lint only allows fetch here and in numbers.ts.

import { computeRecap } from '@bestie/core';
import { keepsMessages, type Kept } from '../messages.ts';
import { pack, unpack } from '../pack.ts';
import { VERSION } from '../saved.ts';
import { readShared, type Shared } from './check.ts';
import { MAX_PARTS, MAX_SEALED, PART } from './limits.ts';
import { SERVER } from './numbers.ts';

/** The part after '#': the copy's id, then the key. */
const LINK = /^#?r=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

/** What a device keeps once it must not read a copy any more: enough to delete it. */
const ERASE_ONLY = /^d=([A-Za-z0-9_-]{22})\.([0-9a-f]{64})$/;

/** The copy's id, from a full link or a delete-only one. */
export const copyOf = (link: string): string | undefined =>
  (LINK.exec(link) ?? ERASE_ONLY.exec(link))?.[1];

/** True for anything meant to be a link, valid or not. */
export const isLink = (hash: string): boolean => hash.startsWith('#r=');

function toText(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

const toBytes = (text: string) =>
  Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whoever has the link can delete the copy. The server only stores a hash of this. */
const eraserFor = (key: string) => sha256(`erase:${key}`);

const keyOf = (key: string) =>
  crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function lock(key: string, data: BufferSource): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(key), data);
  return toText(new Uint8Array([...iv, ...new Uint8Array(locked)]));
}

/** Throws if the key is wrong or the data was changed. */
async function unlock(key: string, text: string): Promise<ArrayBuffer> {
  const bytes = toBytes(text);
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) },
    await keyOf(key),
    bytes.slice(12),
  );
}

/** What the encrypted recap records about the messages sent with it. */
interface Carried {
  parts: number;
  account: number;
  friend: number;
  year: number;
  timeZone: string;
}

/** Encrypts the recap, plus the messages in chunks if given. */
export async function seal({ me, friend, stats }: Shared, kept?: Kept) {
  const key = toText(crypto.getRandomValues(new Uint8Array(32)));
  const parts: string[] = [];
  let carried: Carried | undefined;
  if (kept) {
    const text = await lock(key, await pack(kept.messages));
    for (let at = 0; at < text.length; at += PART) parts.push(text.slice(at, at + PART));
    const { account, friend: id, year, timeZone } = kept.chat;
    // Chats too large for the server are sent without messages.
    if (parts.length > MAX_PARTS) parts.length = 0;
    else carried = { parts: parts.length, account, friend: id, year, timeZone };
  }
  const data = JSON.stringify({ v: VERSION, me, friend, stats, chat: carried });
  return { key, sealed: await lock(key, new TextEncoder().encode(data)), parts };
}

function readCarried(value: unknown): Carried | null {
  const { parts, account, friend, year, timeZone } = (value ?? {}) as Partial<Carried>;
  const whole = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
  if (!whole(parts) || parts < 1 || parts > MAX_PARTS) return null;
  if (!whole(account) || !whole(friend) || !whole(year) || year < 2000 || year > 2100) return null;
  if (typeof timeZone !== 'string' || timeZone.length > 64) return null;
  return { parts, account, friend, year, timeZone };
}

export interface Opened {
  recap: Shared;
  /** The copy includes messages, so anyone with the link can read the chat. */
  whole?: boolean;
  /** The messages from the link, stored if the user saves the recap. */
  kept?: Kept;
}

/**
 * Returns null if the key is wrong, the copy was modified or it isn't a recap. If `part` is given,
 * the messages are fetched and the stats recounted from them, so an old copy shows the current
 * statistics. `part` throws if a chunk can't be fetched.
 */
export async function unseal(
  key: string,
  sealed: string,
  part?: (n: number) => Promise<string>,
): Promise<Opened | null> {
  type Written = { v?: unknown; me?: unknown; friend?: unknown; chat?: unknown } | null;
  let value: Written;
  try {
    value = JSON.parse(new TextDecoder().decode(await unlock(key, sealed))) as Written;
  } catch {
    return null;
  }
  const carried = readCarried(value?.chat);
  const whole = carried ? { whole: true } : {};
  if (!part || !carried) {
    const recap = value?.v === VERSION ? readShared(value) : null;
    return recap && { recap, ...whole };
  }
  const texts: string[] = [];
  for (let n = 0; n < carried.parts; n++) texts.push(await part(n));
  try {
    const messages = await unpack(await unlock(key, texts.join('')));
    if (!messages) return null;
    const { account, friend, year, timeZone } = carried;
    const stats = computeRecap(messages, {
      period: { from: `${String(year)}-01-01`, to: `${String(year + 1)}-01-01` },
      timeZone,
    });
    const recap = readShared({ me: value?.me, friend: value?.friend, stats });
    if (!recap) return null;
    const first = stats.firstMessage?.timestamp ?? null;
    const chat = { account, friend, year, name: recap.friend, first, timeZone };
    return { recap, ...whole, kept: { chat, messages } };
  } catch {
    return null;
  }
}

// text/plain avoids a CORS preflight request.
const send = (path: string, init?: { body: string }) =>
  fetch(`${SERVER}/api/recap${path}`, {
    ...(init && {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      body: init.body,
    }),
    credentials: 'omit',
    cache: 'no-store',
  });

export type Sent =
  | { ok: true; link: string; erase: string; withMessages: boolean }
  | { ok: false; why: 'full' | 'refused' | 'offline' };

/** Encrypts the recap (and messages, if given) and uploads it. */
export async function putOnline(recap: Shared, kept?: Kept): Promise<Sent> {
  let link = '';
  try {
    const { key, sealed, parts } = await seal(recap, kept);
    // Don't upload anything the other device would reject.
    if (sealed.length > MAX_SEALED || !readShared(recap)) return { ok: false, why: 'refused' };
    const eraser = await eraserFor(key);
    const check = await sha256(eraser);
    const answer = await send('', {
      body: JSON.stringify({ sealed, check, parts: parts.length }),
    });
    // No room for messages, so upload just the recap.
    if (answer.status === 507 && kept) return await putOnline(recap);
    if (answer.status !== 201) return { ok: false, why: answer.status === 503 ? 'full' : 'offline' };
    const id = await answer.text();
    if (!LINK.test(`r=${id}.${key}`)) return { ok: false, why: 'offline' };
    link = `r=${id}.${key}`;
    for (const [n, part] of parts.entries()) {
      if ((await send(`/${id}/part/${String(n)}`, { body: part })).status !== 204) {
        // A partial upload can't be opened, so delete it.
        await takeOffline(link);
        return { ok: false, why: 'offline' };
      }
    }
    return { ok: true, link, erase: `d=${id}.${eraser}`, withMessages: parts.length > 0 };
  } catch {
    // The upload may have succeeded anyway, and nobody would have the link, so delete it.
    if (link) await takeOffline(link);
    return { ok: false, why: 'offline' };
  }
}

export type Fetched =
  | ({ ok: true } & Opened)
  | { ok: false; why: 'gone' | 'unreadable' | 'offline' };

export async function fetchShared(link: string): Promise<Fetched> {
  const [, id, key] = LINK.exec(link) ?? [];
  if (!id || !key) return { ok: false, why: 'unreadable' };
  try {
    const answer = await send(`/${id}`);
    if (answer.status === 404) return { ok: false, why: 'gone' };
    if (answer.status !== 200) return { ok: false, why: 'offline' };
    const part = async (n: number) => {
      const piece = await send(`/${id}/part/${String(n)}`);
      if (piece.status !== 200) throw new Error('no piece');
      return piece.text();
    };
    // Builds that don't keep messages show the figures stored in the copy.
    const opened = await unseal(key, await answer.text(), keepsMessages ? part : undefined);
    return opened ? { ok: true, ...opened } : { ok: false, why: 'unreadable' };
  } catch {
    return { ok: false, why: 'offline' };
  }
}

/** Checks whether the server still has a copy, without downloading it. */
export async function stillOnline(link: string): Promise<'there' | 'gone' | 'offline'> {
  const id = copyOf(link);
  if (!id) return 'gone';
  try {
    const { status } = await send(`/${id}`);
    return status === 200 ? 'there' : status === 404 ? 'gone' : 'offline';
  } catch {
    return 'offline';
  }
}

/** Returns true once the server no longer has the copy. */
export async function takeOffline(link: string): Promise<boolean> {
  const [, id, key] = LINK.exec(link) ?? [];
  const [, left, eraser] = ERASE_ONLY.exec(link) ?? [];
  const where = id ?? left;
  if (!where) return false;
  try {
    const proof = key ? await eraserFor(key) : (eraser ?? '');
    const answer = await send(`/${where}/delete`, { body: proof });
    return answer.status === 204;
  } catch {
    return false;
  }
}
