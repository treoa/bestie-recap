import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { computeRecap, sharedNumbers } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { describe, expect, it, vi } from 'vitest';
import { MAX_SEALED } from '../src/share/limits.ts';
import * as entry from '../worker/index.ts';
import worker, { type Env } from '../worker/index.ts';
import { ORIGIN, SERVER, setUp } from './server.ts';

/** Written here on purpose, to say what the limits should be. */
const ROWS_A_MONTH = 10_000;
const COPIES_A_MONTH = 1_000;
const chat = createSampleChat();
const numbers = sharedNumbers(
  computeRecap(chat.messages, { period: chat.period, timeZone: chat.timeZone }),
);

const post = (body: string, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(`${SERVER}/api/stats`, { method: 'POST', body, headers });
const status = async (request: Request, env: Env) => (await worker.fetch(request, env)).status;

describe('the server side', () => {
  it('keeps one row of exactly the figures sent, dated to the month', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T13:45:00Z'), toFake: ['Date'] });
    const { env, rows } = setUp();
    expect(await status(post(JSON.stringify(numbers)), env)).toBe(204);
    expect(rows()).toEqual([{ month: '2026-12', ...numbers }]);
    vi.useRealTimers();
  });

  it.each([
    ['a GET', new Request(`${SERVER}/api/stats`, { headers: { origin: ORIGIN } }), 405],
    ['another site', post(JSON.stringify(numbers), { origin: 'https://other.example' }), 403],
    ['no origin', post(JSON.stringify(numbers), {}), 403],
    ['its own address', post(JSON.stringify(numbers), { origin: SERVER }), 403],
    ['not JSON', post('{'), 400],
    ['a name added', post(JSON.stringify({ ...numbers, name: 'Aida' })), 400],
    ['a long body', post(' '.repeat(2000)), 413],
  ])('refuses %s and keeps nothing', async (_, request, expected) => {
    const { env, rows } = setUp();
    expect(await status(request, env)).toBe(expected);
    expect(rows()).toEqual([]);
  });

  it('takes the totals of the site alone, and lets it read the answer', async () => {
    const { env, rows } = setUp();
    const from = (origin: string) => post(JSON.stringify(numbers), { origin });

    const answer = await worker.fetch(from('https://pages.example'), env);
    expect(answer.status).toBe(204);
    expect(answer.headers.get('access-control-allow-origin')).toBe('https://pages.example');
    expect(rows()).toHaveLength(1);

    for (const origin of ['https://pages.example.evil.example', 'http://pages.example', 'null']) {
      const refused = await worker.fetch(from(origin), env);
      expect(refused.status).toBe(403);
      expect(refused.headers.get('access-control-allow-origin')).toBeNull();
    }
    expect(rows()).toHaveLength(1);
  });

  it('stops adding rows at the month’s limit, and then stops writing', async () => {
    const { db, env, rows } = setUp();
    const month = new Date().toISOString().slice(0, 7);
    db.exec(`INSERT INTO months VALUES ('${month}', ${ROWS_A_MONTH - 1})`);
    for (let i = 0; i < 3; i++) await worker.fetch(post(JSON.stringify(numbers)), env);
    expect(rows()).toHaveLength(1);
    expect(db.prepare('SELECT posts FROM months').get()).toEqual({ posts: ROWS_A_MONTH + 1 });
  });

  it('deletes rows that are twelve months old, and no newer ones', async () => {
    const { db, env } = setUp();
    for (const age of [0, 11, 12, 13]) {
      db.exec(
        'INSERT INTO totals (month, year, messages, activeDays, streakDays, conversations, ' +
          'voiceMessages, photos, stickers) ' +
          `VALUES (strftime('%Y-%m', 'now', '-${age} months'), ${age}, 0, 0, 0, 0, 0, 0, 0)`,
      );
    }
    await worker.scheduled(null, env);
    const kept = db.prepare('SELECT year FROM totals ORDER BY year').all();
    expect(kept.map((row) => row['year'])).toEqual([0, 11]);
  });

  // The runtime starts a Worker only if every export of its entry file is a handler.
  it('exports nothing but its handlers', () => {
    expect(Object.keys(entry)).toEqual(['default']);
  });

  it('forwards everything but the API to the site', async () => {
    const { env } = setUp();
    for (const path of ['/', '/index.html', '/assets/index.js']) {
      const answer = await worker.fetch(new Request(`${SERVER}${path}`), env);
      expect(answer.status).toBe(302);
      expect(answer.headers.get('location')).toBe(env.SITE);
    }
    const other = new Request(`${SERVER}/api/other`, { headers: { origin: ORIGIN } });
    expect((await worker.fetch(other, env)).status).toBe(404);
  });

  it('can add the newer columns to a table made without them', () => {
    const { db } = setUp();
    const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
    const columns = (of: DatabaseSync) =>
      of.prepare('PRAGMA table_info(totals)').all().map((row) => row['name']);
    const older = new DatabaseSync(':memory:');
    older.exec(
      'CREATE TABLE totals (month TEXT, year INTEGER, messages INTEGER, activeDays INTEGER, ' +
        'streakDays INTEGER, conversations INTEGER, replySeconds INTEGER, ' +
        'voiceMessages INTEGER, photos INTEGER, stickers INTEGER)',
    );
    older.exec(read('../worker/add-columns.sql'));
    expect(columns(older)).toEqual(columns(db));
  });
});

describe('locked copies of recaps', () => {
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const eraser = hash('the key to it');
  const good = { sealed: 'c2VhbGVk_-9', check: hash(eraser) };

  const ask = (env: Env, path: string, body?: string, origin = ORIGIN) =>
    worker.fetch(
      new Request(`${SERVER}/api/recap${path}`, {
        ...(body !== undefined && { method: 'POST', body }),
        headers: { origin },
      }),
      env,
    );
  const put = async (env: Env) => {
    const answer = await ask(env, '', JSON.stringify(good));
    expect(answer.status).toBe(201);
    return answer.text();
  };

  it('takes one, gives it back to the site alone, and keeps only the month with it', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T13:45:00Z'), toFake: ['Date'] });
    const { env, copies, rows } = setUp();
    const id = await put(env);
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(copies()).toEqual([{ id, month: '2026-12', sealed: good.sealed, eraser: good.check }]);
    expect(rows()).toEqual([]);

    const got = await ask(env, `/${id}`);
    expect(got.status).toBe(200);
    expect(await got.text()).toBe(good.sealed);
    expect(got.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(got.headers.get('cache-control')).toBe('no-store');

    const other = await ask(env, `/${id}`, undefined, 'https://other.example');
    expect(other.status).toBe(403);
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
    vi.useRealTimers();
  });

  it.each([
    ['not JSON', '{', 400],
    ['no hash', JSON.stringify({ sealed: 'abc' }), 400],
    ['a short hash', JSON.stringify({ ...good, check: 'ab' }), 400],
    ['text that is not locked data', JSON.stringify({ ...good, sealed: '<svg>' }), 400],
    ['too long a copy', JSON.stringify({ ...good, sealed: 'a'.repeat(MAX_SEALED + 1) }), 400],
    ['too long a body', 'a'.repeat(MAX_SEALED + 500), 413],
  ])('refuses %s and keeps nothing', async (_, body, expected) => {
    const { env, copies } = setUp();
    expect((await ask(env, '', body)).status).toBe(expected);
    expect(copies()).toEqual([]);
  });

  it('deletes one for whoever holds its link, and for nobody else', async () => {
    const { env, copies } = setUp();
    const id = await put(env);
    for (const wrong of ['', hash('another key'), good.check]) {
      expect((await ask(env, `/${id}/delete`, wrong)).status).toBe(403);
    }
    expect(copies()).toHaveLength(1);

    expect((await ask(env, `/${id}/delete`, eraser)).status).toBe(204);
    expect(copies()).toEqual([]);
    expect((await ask(env, `/${id}`)).status).toBe(404);
    // Asking again is no fault: there is no copy, which is what was wanted.
    expect((await ask(env, `/${id}/delete`, eraser)).status).toBe(204);
  });

  it('stops taking them at the month’s limit, apart from the count of totals', async () => {
    const { db, env, copies, rows } = setUp();
    const month = new Date().toISOString().slice(0, 7);
    db.exec(`INSERT INTO months VALUES ('copies:${month}', ${COPIES_A_MONTH - 1})`);
    await put(env);
    for (let i = 0; i < 2; i++) {
      expect((await ask(env, '', JSON.stringify(good))).status).toBe(503);
    }
    expect(copies()).toHaveLength(1);
    await worker.fetch(post(JSON.stringify(numbers)), env);
    expect(rows()).toHaveLength(1);
  });

  it('deletes copies that are twelve months old', async () => {
    const { db, env } = setUp();
    for (const age of [0, 11, 12]) {
      db.exec(
        `INSERT INTO recaps VALUES ('${age}', strftime('%Y-%m', 'now', '-${age} months'), 's', 'e')`,
      );
    }
    await worker.scheduled(null, env);
    expect(db.prepare('SELECT id FROM recaps ORDER BY id').all()).toEqual([
      { id: '0' },
      { id: '11' },
    ]);
  });
});
