// A finished recap opened on another device. It is locked here with a key made here, and only
// the locked copy is sent. The key travels in the link after the '#', which a browser sends
// to no server. Nothing of this happens unless someone asks for a link or opens one. Lint
// allows fetch in this file and in numbers.ts.

import { VERSION } from '../saved.ts';
import { readShared, type Shared } from './check.ts';
import { MAX_SEALED } from './limits.ts';
import { SERVER } from './numbers.ts';

/** What follows the '#': where the copy is, then the key to it. */
const LINK = /^#?r=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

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

export async function seal({ me, friend, stats }: Shared) {
  const key = toText(crypto.getRandomValues(new Uint8Array(32)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify({ v: VERSION, me, friend, stats }));
  const locked = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(key), data);
  return { key, sealed: toText(new Uint8Array([...iv, ...new Uint8Array(locked)])) };
}

/** Null when the key is wrong, the copy was altered, or what is in it is not a recap. */
export async function unseal(key: string, sealed: string): Promise<Shared | null> {
  try {
    const bytes = toBytes(sealed);
    const data = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      await keyOf(key),
      bytes.slice(12),
    );
    const value = JSON.parse(new TextDecoder().decode(data)) as { v?: unknown } | null;
    return value?.v === VERSION ? readShared(value) : null;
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

export type Sent = { ok: true; link: string } | { ok: false; why: 'full' | 'refused' | 'offline' };

/** Locks the recap and leaves the copy with the server. */
export async function putOnline(recap: Shared): Promise<Sent> {
  try {
    const { key, sealed } = await seal(recap);
    // Never upload what the other device would refuse to open.
    if (sealed.length > MAX_SEALED || !readShared(recap)) return { ok: false, why: 'refused' };
    const check = await sha256(await eraserFor(key));
    const answer = await send('', { body: JSON.stringify({ sealed, check }) });
    if (answer.status !== 201) return { ok: false, why: answer.status === 503 ? 'full' : 'offline' };
    const link = `r=${await answer.text()}.${key}`;
    return LINK.test(link) ? { ok: true, link } : { ok: false, why: 'offline' };
  } catch {
    return { ok: false, why: 'offline' };
  }
}

export type Fetched =
  | { ok: true; recap: Shared }
  | { ok: false; why: 'gone' | 'unreadable' | 'offline' };

export async function fetchShared(link: string): Promise<Fetched> {
  const [, id, key] = LINK.exec(link) ?? [];
  if (!id || !key) return { ok: false, why: 'unreadable' };
  try {
    const answer = await send(`/${id}`);
    if (answer.status === 404) return { ok: false, why: 'gone' };
    if (answer.status !== 200) return { ok: false, why: 'offline' };
    const recap = await unseal(key, await answer.text());
    return recap ? { ok: true, recap } : { ok: false, why: 'unreadable' };
  } catch {
    return { ok: false, why: 'offline' };
  }
}

/** True once the server has no copy. */
export async function takeOffline(link: string): Promise<boolean> {
  const [, id, key] = LINK.exec(link) ?? [];
  if (!id || !key) return false;
  try {
    const answer = await send(`/${id}/delete`, { body: await eraserFor(key) });
    return answer.status === 204;
  } catch {
    return false;
  }
}
