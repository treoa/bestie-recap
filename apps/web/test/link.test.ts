// A recap going to another device and back, through the real Worker code and real SQL.

import { computeRecap, type Message, type RecapStats } from '@bestie/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDemoRecap } from '../src/demo.ts';
import { readShared, type Shared } from '../src/share/check.ts';
import { MAX_SEALED } from '../src/share/limits.ts';
import { fetchShared, isLink, putOnline, seal, takeOffline, unseal } from '../src/share/link.ts';
import worker from '../worker/index.ts';
import { ORIGIN, SERVER, setUp } from './server.ts';

const demo = buildDemoRecap();
const shared: Shared = { me: demo.me, friend: demo.friend, stats: demo.stats };
const options = { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'Asia/Almaty' };

let server = setUp();
let asked: string[] = [];

beforeEach(() => {
  server = setUp();
  asked = [];
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    asked.push(`${init.method ?? 'GET'} ${path}`);
    const headers = { ...(init.headers as Record<string, string>), origin: ORIGIN };
    return worker.fetch(new Request(`${SERVER}${path}`, { ...init, headers }), server.env);
  });
});

const made = async (recap = shared) => {
  const sent = await putOnline(recap);
  if (!sent.ok) throw new Error(sent.why);
  return sent.link;
};

describe('a link to another device', () => {
  it('brings back the recap, and the server holds nothing readable', async () => {
    const link = await made();
    expect(isLink(`#${link}`)).toBe(true);
    expect(await fetchShared(link)).toEqual({ ok: true, recap: shared });

    const [copy] = server.copies();
    const kept = JSON.stringify(copy);
    const key = link.split('.')[1] ?? '';
    expect(key).toHaveLength(43);
    for (const secret of [key, shared.me, shared.friend, shared.stats.topWord?.word ?? '?']) {
      expect(kept).not.toContain(secret);
    }
    // The key never reaches the server, in an address or a body.
    expect(asked.join(' ')).not.toContain(key);
  });

  it('can be deleted by what a log out leaves of it, which cannot read it', async () => {
    const sent = await putOnline(shared);
    if (!sent.ok) throw new Error(sent.why);
    expect(sent.erase).not.toContain(sent.link.split('.')[1] ?? sent.link);
    expect(await fetchShared(sent.erase)).toEqual({ ok: false, why: 'unreadable' });
    expect(await takeOffline(sent.erase)).toBe(true);
    expect(server.copies()).toHaveLength(0);
  });

  it('is a new one each time, under a new key', async () => {
    expect(await made()).not.toBe(await made());
    expect(server.copies()).toHaveLength(2);
  });

  it('cannot be read with another key, or once altered', async () => {
    const { key, sealed } = await seal(shared);
    expect(await unseal(key, sealed)).toEqual({ recap: shared });
    expect(await unseal((await seal(shared)).key, sealed)).toBeNull();
    const altered = `${sealed.slice(0, 40)}${sealed[40] === 'A' ? 'B' : 'A'}${sealed.slice(41)}`;
    expect(await unseal(key, altered)).toBeNull();
    expect(await unseal(key, 'short')).toBeNull();
    expect(await unseal('short', sealed)).toBeNull();
  });

  it('says why when it cannot be opened', async () => {
    const link = await made();
    const [id, key] = link.slice(2).split('.');
    expect(await fetchShared(`r=${id ?? ''}.${'x'.repeat(43)}`)).toEqual({
      ok: false,
      why: 'unreadable',
    });
    expect(await fetchShared(link.slice(0, -1))).toEqual({ ok: false, why: 'unreadable' });
    expect(await fetchShared(`r=${'x'.repeat(22)}.${key ?? ''}`)).toEqual({
      ok: false,
      why: 'gone',
    });
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    expect(await fetchShared(link)).toEqual({ ok: false, why: 'offline' });
    expect(await putOnline(shared)).toEqual({ ok: false, why: 'offline' });
    expect(await takeOffline(link)).toBe(false);
  });

  it('is not made of what the other device would refuse', async () => {
    const long = { ...shared, friend: 'a'.repeat(300) };
    expect(await putOnline(long)).toEqual({ ok: false, why: 'refused' });
    expect(server.copies()).toEqual([]);
    expect(readShared(long)).toBeNull();
  });

  it('can be taken back', async () => {
    const link = await made();
    expect(await takeOffline(link)).toBe(true);
    expect(server.copies()).toEqual([]);
    expect(await fetchShared(link)).toEqual({ ok: false, why: 'gone' });
  });

  it('has room for a full year', async () => {
    // Something every day, many words of the longest kind counted, every list full.
    const words = Array.from({ length: 40 }, (_, i) => `${'ұзақсөзқұрастыру'.repeat(2)}${'abcd'[i % 4] ?? ''}`);
    const messages: Message[] = Array.from({ length: 20_000 }, (_, i) => ({
      id: i,
      timestamp: Date.UTC(2026, 0, 1) + i * 1_576_000,
      sender: i % 2 ? 'me' : 'friend',
      kind: 'text',
      text: `${words[i % words.length] ?? ''} ${words[(i * 7) % words.length] ?? ''} 😂🎉🥲🔥💀`,
    }));
    const stats = computeRecap(messages, options);
    expect(stats.activeDays).toHaveLength(365);
    const name = 'Қ'.repeat(64);
    const { sealed } = await seal({ me: name, friend: name, stats });
    expect(sealed.length).toBeLessThan((MAX_SEALED * 3) / 4);
    expect(await made({ me: name, friend: name, stats })).toMatch(/^r=/);
  });
});

describe('a link that carries the messages', () => {
  const messages: Message[] = Array.from({ length: 200 }, (_, i) => ({
    id: 200 - i,
    timestamp: Date.UTC(2026, 5, 1) - i * 3_600_000,
    sender: i % 3 ? 'me' : 'friend',
    kind: 'text',
    text: `salem ${String(i)} dos`,
  }));
  const stats = computeRecap(messages, options);
  const recap: Shared = { me: 'Aida', friend: 'Dana', stats };
  const chat = {
    account: 7,
    friend: 9,
    year: 2026,
    name: 'Dana',
    first: stats.firstMessage?.timestamp ?? null,
    timeZone: options.timeZone,
  };
  /** Pieces as the server would hand them back. */
  const from = (parts: string[]) => (n: number) => Promise.resolve(parts[n] ?? '');

  it('brings them back, and counts the recap from them', async () => {
    const { key, sealed, parts } = await seal(recap, { chat, messages });
    expect(parts.length).toBe(1);
    expect(`${sealed}${parts.join('')}`).not.toContain('salem');
    const whole = true;
    expect(await unseal(key, sealed, from(parts))).toEqual({
      recap,
      whole,
      kept: { chat, messages },
    });
    // Without them, the figures the copy was made with, and still known to carry them.
    expect(await unseal(key, sealed)).toEqual({ recap, whole });
  });

  it('shows what this build counts, whatever the copy was made with', async () => {
    const older = Object.fromEntries(
      Object.entries(stats).filter(([figure]) => figure !== 'questions'),
    ) as unknown as RecapStats;
    const { key, sealed, parts } = await seal({ ...recap, stats: older }, { chat, messages });
    expect(await unseal(key, sealed)).toBeNull();
    expect((await unseal(key, sealed, from(parts)))?.recap).toEqual(recap);
  });

  it('is refused when a piece is missing, altered or somebody else’s', async () => {
    const { key, sealed, parts } = await seal(recap, { chat, messages });
    const other = await seal(recap, { chat, messages });
    expect(await unseal(key, sealed, from([]))).toBeNull();
    expect(await unseal(key, sealed, from([(parts[0] ?? '').slice(0, -8)]))).toBeNull();
    expect(await unseal(key, sealed, from(other.parts))).toBeNull();
  });

  it('leaves them on the server until asked, and takes them away with the copy', async () => {
    vi.stubEnv('VITE_KEEP_MESSAGES', '1');
    vi.resetModules();
    const links = await import('../src/share/link.ts');
    const sent = await links.putOnline(recap, { chat, messages });
    if (!sent.ok) throw new Error(sent.why);
    expect(sent.withMessages).toBe(true);
    const stored = () => server.db.prepare('SELECT COUNT(*) AS n FROM parts').get()?.['n'];
    expect(stored()).toBe(1);
    const got = await links.fetchShared(sent.link);
    expect(got).toEqual({ ok: true, recap, whole: true, kept: { chat, messages } });
    asked = [];
    expect(await links.stillOnline(sent.link)).toBe('there');
    expect(asked).toHaveLength(1);
    expect(await links.takeOffline(sent.link)).toBe(true);
    expect(stored()).toBe(0);
    expect(await links.stillOnline(sent.link)).toBe('gone');
    vi.unstubAllEnvs();
  });

  it('goes without them when the server has no room for more', async () => {
    server.db.exec("INSERT INTO months VALUES ('pieces', 1200)");
    const sent = await putOnline(recap, { chat, messages });
    expect(sent).toMatchObject({ ok: true, withMessages: false });
  });
});

describe('what a link may bring', () => {
  const empty = computeRecap([], options);

  it('is what a count makes, from a full one to an empty one', () => {
    expect(readShared(shared)).toEqual(shared);
    const nothing = { me: 'a', friend: 'b', stats: empty };
    expect(readShared(nothing)).toEqual(nothing);
  });

  // Every figure by name, so that a new one without a check of its own would show here.
  it.each(Object.keys(shared.stats))('is refused with markup for its %s', (figure) => {
    const bad: unknown = figure === 'timeZone' ? 7 : '"/><image href="x"/>';
    const stats = { ...shared.stats, [figure]: bad };
    expect(readShared({ ...shared, stats })).toBeNull();
    const without = Object.fromEntries(
      Object.entries(shared.stats).filter(([name]) => name !== figure),
    );
    expect(readShared({ ...shared, stats: without })).toBeNull();
  });

  const inside: [string, Partial<Record<keyof RecapStats, unknown>>][] = [
    ['a count in words', { bySender: { me: '5', friend: 5 } }],
    ['a month too many', { byMonth: Array.from({ length: 13 }, () => 1) }],
    ['a list too long', { words: { me: Array.from({ length: 6 }, () => ({ word: 'a', count: 1 })), friend: [] } }],
    ['a date that is none', { busiestDay: { date: '"><x', count: 1 } }],
    ['a stranger as sender', { silence: { hours: 1, date: '2026-01-01', brokenBy: 'them' } }],
    ['a word past any message', { stretches: { me: { count: 1, longest: 'a'.repeat(5000) }, friend: { count: 0, longest: null } } }],
    ['a count with no end', { total: Infinity }],
  ];

  it.each(inside)('is refused with %s', (_, figures) => {
    expect(readShared({ ...shared, stats: { ...shared.stats, ...figures } })).toBeNull();
  });

  it('is refused without names', () => {
    for (const bad of [null, [], 'text', { stats: shared.stats }, { ...shared, friend: 4 }]) {
      expect(readShared(bad)).toBeNull();
    }
  });
});
