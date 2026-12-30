// A finished recap opened on another device. It is locked here with a key made here, and only
// the locked copy is sent. The key travels in the link after the '#', which a browser sends
// to no server. The messages can go with it, locked the same way, so that the recap can be
// counted again wherever it is opened. Nothing of this happens unless someone asks for a link
// or opens one. Lint allows fetch in this file and in numbers.ts.

import { computeRecap } from '@bestie/core';
import { keepsMessages, type Kept } from '../messages.ts';
import { pack, unpack } from '../pack.ts';
import { VERSION } from '../saved.ts';
import { readShared, type Shared } from './check.ts';
import { MAX_PARTS, MAX_SEALED, PART } from './limits.ts';
import { SERVER } from './numbers.ts';

/** What follows the '#': where the copy is, then the key to it. */
const LINK = /^#?r=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

/** What a device keeps once it may no longer read a copy: enough to delete it. */
const ERASE_ONLY = /^d=([A-Za-z0-9_-]{22})\.([0-9a-f]{64})$/;

/** Where the copy is, from a link or from what is left of one. */
export const copyOf = (link: string): string | undefined =>
  (LINK.exec(link) ?? ERASE_ONLY.exec(link))?.[1];

/** True for an address that is meant to be a link, whole or not. */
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

/** Whoever holds the link may delete the copy. The server keeps only a hash of this. */
const eraserFor = (key: string) => sha256(`erase:${key}`);

const keyOf = (key: string) =>
  crypto.subtle.importKey('raw', toBytes(key), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function lock(key: string, data: BufferSource): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(key), data);
  return toText(new Uint8Array([...iv, ...new Uint8Array(locked)]));
}

/** Throws when the key is wrong or the text was altered. */
async function unlock(key: string, text: string): Promise<ArrayBuffer> {
  const bytes = toBytes(text);
  return crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(0, 12) },
    await keyOf(key),
    bytes.slice(12),
  );
}

/** What the locked recap says of the messages that went with it. */
interface Carried {
  parts: number;
  account: number;
  friend: number;
  year: number;
  timeZone: string;
}

/** The recap, and in pieces the messages it was counted from when they go too. */
export async function seal({ me, friend, stats }: Shared, kept?: Kept) {
  const key = toText(crypto.getRandomValues(new Uint8Array(32)));
  const parts: string[] = [];
  let carried: Carried | undefined;
  if (kept) {
    const text = await lock(key, await pack(kept.messages));
    for (let at = 0; at < text.length; at += PART) parts.push(text.slice(at, at + PART));
    const { account, friend: id, year, timeZone } = kept.chat;
    // A chat too long for the server goes without them.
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
  /** The copy carries messages, so whoever holds the link can read the chat. */
  whole?: boolean;
  /** The messages that came with it, to be kept if the recap is saved. */
  kept?: Kept;
}

/**
 * Null when the key is wrong, the copy was altered, or what is in it is not a recap. With
 * `part`, the messages that went with it are fetched and the figures counted afresh from
 * them, so that a copy made by an earlier build shows what this one counts. `part` throws
 * when a piece cannot be had.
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

// A plain content type keeps the browser from asking the server's permission first.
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

/** Locks the recap, and the messages when given, and leaves the copy with the server. */
export async function putOnline(recap: Shared, kept?: Kept): Promise<Sent> {
  let link = '';
  try {
    const { key, sealed, parts } = await seal(recap, kept);
    // Never upload what the other device would refuse to open.
    if (sealed.length > MAX_SEALED || !readShared(recap)) return { ok: false, why: 'refused' };
    const eraser = await eraserFor(key);
    const check = await sha256(eraser);
    const answer = await send('', {
      body: JSON.stringify({ sealed, check, parts: parts.length }),
    });
    // No room for messages: the recap can still go without them.
    if (answer.status === 507 && kept) return await putOnline(recap);
    if (answer.status !== 201) return { ok: false, why: answer.status === 503 ? 'full' : 'offline' };
    const id = await answer.text();
    if (!LINK.test(`r=${id}.${key}`)) return { ok: false, why: 'offline' };
    link = `r=${id}.${key}`;
    for (const [n, part] of parts.entries()) {
      if ((await send(`/${id}/part/${String(n)}`, { body: part })).status !== 204) {
        // Half a copy opens nowhere.
        await takeOffline(link);
        return { ok: false, why: 'offline' };
      }
    }
    return { ok: true, link, erase: `d=${id}.${eraser}`, withMessages: parts.length > 0 };
  } catch {
    // The copy may be whole all the same, with nobody to hold its link.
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
    // A build that keeps no messages shows the figures the copy was made with.
    const opened = await unseal(key, await answer.text(), keepsMessages ? part : undefined);
    return opened ? { ok: true, ...opened } : { ok: false, why: 'unreadable' };
  } catch {
    return { ok: false, why: 'offline' };
  }
}

/** Whether the server still has the copy, without fetching what is in it. */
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

/** True once the server has no copy. */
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
