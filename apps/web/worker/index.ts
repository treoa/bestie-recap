// Stores two things: rounded totals for new recaps, and encrypted recap copies (which it can't
// read) for opening on another device. The site is on GitHub Pages and other paths redirect there.
// Only the path, origin and body of a request are read; no addresses are stored and nothing is
// logged.

import { SHARED_FIELDS, readSharedNumbers, type SharedNumbers } from '@bestie/core';
import { MAX_PARTS, MAX_SEALED, PART } from '../src/share/limits.ts';

/** The bindings from wrangler.jsonc, only the parts we use. */
interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  run(): Promise<unknown>;
  /** The first row, or null. */
  first(): Promise<Record<string, unknown> | null>;
}
export interface Env {
  DB: {
    prepare(sql: string): Statement;
    /** Runs the statements in order, in one transaction. */
    batch(statements: Statement[]): Promise<unknown>;
  };
  /** The site URL. Only pages on its origin can use the API. */
  SITE: string;
}

type Answer = [status: number, text?: string];

// Well above real use; they limit how much junk someone can upload. Not exported, because the
// runtime treats every export here as a handler and rejects numbers.
const ROWS_A_MONTH = 10_000;
const COPIES_A_MONTH = 1_000;
const MAX_TOTALS = 1024;
// Total chunks across all copies (about 300 MB), leaving room for everything else.
const MAX_PIECES = 1_200;

// A running counter, so each post reads one row instead of the month. It stops just past the limit,
// after which posts write nothing.
const COUNT =
  'INSERT INTO months (month, posts) VALUES (?, 1) ' +
  'ON CONFLICT (month) DO UPDATE SET posts = posts + 1 WHERE posts <= ?';
const WITHIN = 'WHERE (SELECT posts FROM months WHERE month = ?) <= ?';
const columns = ['month', ...SHARED_FIELDS];
const INSERT =
  `INSERT INTO totals (${columns.join(', ')}) ` +
  `SELECT ${columns.map(() => '?').join(', ')} ${WITHIN}`;
// Check capacity inside the insert, in the same transaction, so concurrent posts can't all get
// through.
const KEEP_COPY =
  `INSERT INTO recaps (id, month, sealed, eraser, pieces) SELECT ?, ?, ?, ?, ? ${WITHIN} ` +
  "AND COALESCE((SELECT posts FROM months WHERE month = 'pieces'), 0) + ? <= ?";
// Running total of announced chunks, stored in `months` under the key 'pieces'.
const RESERVED = "SELECT posts FROM months WHERE month = 'pieces'";
const RESERVE =
  "INSERT INTO months (month, posts) SELECT 'pieces', ? " +
  'WHERE EXISTS (SELECT 1 FROM recaps WHERE id = ?) ' +
  'ON CONFLICT (month) DO UPDATE SET posts = posts + excluded.posts';
// Each announced chunk once. Space was reserved when it was announced.
const KEEP_PART =
  'INSERT OR IGNORE INTO parts (id, n, data) SELECT ?, ?, ? ' +
  'WHERE EXISTS (SELECT 1 FROM recaps WHERE id = ? AND pieces > ?)';
// On delete: release the reserved space and remove the chunks, while the row still identifies the
// owner.
const RELEASE =
  'UPDATE months SET posts = posts - ' +
  'COALESCE((SELECT pieces FROM recaps WHERE id = ? AND eraser = ?), 0) ' +
  "WHERE month = 'pieces'";
const DROP_PARTS =
  'DELETE FROM parts WHERE id = ? AND EXISTS (SELECT 1 FROM recaps WHERE id = ? AND eraser = ?)';
// '<=' so nothing is kept longer than twelve months.
const OLD = "WHERE month <= strftime('%Y-%m', 'now', '-12 months')";

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Reads the body as text, or returns null as soon as it's over the limit. */
async function readShort(request: Request, limit: number): Promise<string | null> {
  // Content-Length can be missing, so count bytes as they arrive too.
  if (Number(request.headers.get('content-length')) > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parse(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/** Stores one set of totals. */
async function keepTotals(request: Request, env: Env): Promise<Answer> {
  const body = await readShort(request, MAX_TOTALS);
  if (body === null) return [413];
  const numbers: SharedNumbers | null = readSharedNumbers(parse(body));
  if (!numbers) return [400];
  // Only the month is added, no IP address. Database backups can still show roughly when a row
  // arrived.
  const month = thisMonth();
  const values = SHARED_FIELDS.map((field) => numbers[field]);
  await env.DB.batch([
    env.DB.prepare(COUNT).bind(month, ROWS_A_MONTH),
    env.DB.prepare(INSERT).bind(month, ...values, month, ROWS_A_MONTH),
  ]);
  return [204];
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const exists = (env: Env, id: string) =>
  env.DB.prepare('SELECT 1 AS found FROM recaps WHERE id = ?').bind(id).first();

/** Stores an encrypted copy and returns its id. */
async function keepCopy(request: Request, env: Env): Promise<Answer> {
  // The copy plus the deletion hash.
  const body = await readShort(request, MAX_SEALED + 200);
  if (body === null) return [413];
  const given = parse(body) as { sealed?: unknown; check?: unknown; parts?: unknown } | null;
  // Older pages don't send `parts`.
  const { sealed, check, parts = 0 } = given ?? {};
  if (
    typeof sealed !== 'string' ||
    sealed.length > MAX_SEALED ||
    !/^[A-Za-z0-9_-]+$/.test(sealed) ||
    typeof check !== 'string' ||
    !/^[0-9a-f]{64}$/.test(check) ||
    typeof parts !== 'number' ||
    !Number.isInteger(parts) ||
    parts < 0 ||
    parts > MAX_PARTS
  ) {
    return [400];
  }
  if (parts > 0) {
    const used = Number((await env.DB.prepare(RESERVED).first())?.['posts'] ?? 0);
    if (used + parts > MAX_PIECES) return [507];
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  const month = thisMonth();
  const counter = `copies:${month}`;
  await env.DB.batch([
    env.DB.prepare(COUNT).bind(counter, COPIES_A_MONTH),
    env.DB.prepare(KEEP_COPY).bind(
      ...[id, month, sealed, check, parts],
      ...[counter, COPIES_A_MONTH, parts, MAX_PIECES],
    ),
    env.DB.prepare(RESERVE).bind(parts, id),
  ]);
  return (await exists(env, id)) ? [201, id] : [503];
}

async function giveCopy(env: Env, id: string): Promise<Answer> {
  const row = await env.DB.prepare('SELECT sealed FROM recaps WHERE id = ?').bind(id).first();
  return typeof row?.['sealed'] === 'string' ? [200, row['sealed']] : [404];
}

/** Stores one chunk of a copy's messages. */
async function keepPart(request: Request, env: Env, id: string, n: number): Promise<Answer> {
  const data = await readShort(request, PART);
  if (data === null) return [413];
  if (!/^[A-Za-z0-9_-]+$/.test(data)) return [400];
  await env.DB.prepare(KEEP_PART).bind(id, n, data, id, n).run();
  const kept = await env.DB.prepare('SELECT 1 AS found FROM parts WHERE id = ? AND n = ?')
    .bind(id, n)
    .first();
  return kept ? [204] : [404];
}

async function givePart(env: Env, id: string, n: number): Promise<Answer> {
  const row = await env.DB.prepare('SELECT data FROM parts WHERE id = ? AND n = ?')
    .bind(id, n)
    .first();
  return typeof row?.['data'] === 'string' ? [200, row['data']] : [404];
}

async function eraseCopy(request: Request, env: Env, id: string): Promise<Answer> {
  const eraser = await readShort(request, 64);
  if (eraser === null) return [413];
  const proof = await sha256(eraser);
  await env.DB.batch([
    env.DB.prepare(RELEASE).bind(id, proof),
    env.DB.prepare(DROP_PARTS).bind(id, id, proof),
    env.DB.prepare('DELETE FROM recaps WHERE id = ? AND eraser = ?').bind(id, proof),
  ]);
  // Still there, so the caller didn't have the right eraser.
  return (await exists(env, id)) ? [403] : [204];
}

async function answer(request: Request, env: Env, path: string): Promise<Answer> {
  // Browsers send Origin; only our site is allowed.
  if (request.headers.get('origin') !== new URL(env.SITE).origin) return [403];
  const [, id, erase, part] =
    /^\/api\/recap\/([A-Za-z0-9_-]{22})(?:(\/delete)|\/part\/(\d{1,2}))?$/.exec(path) ?? [];
  const posted = request.method === 'POST';
  if (path === '/api/stats') return posted ? keepTotals(request, env) : [405];
  if (path === '/api/recap') return posted ? keepCopy(request, env) : [405];
  if (!id) return [404];
  if (erase) return posted ? eraseCopy(request, env, id) : [405];
  if (part !== undefined) {
    if (posted) return keepPart(request, env, id, Number(part));
    return request.method === 'GET' ? givePart(env, id, Number(part)) : [405];
  }
  return request.method === 'GET' ? giveCopy(env, id) : [405];
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Redirect old links to the site that used to be hosted here.
    if (!pathname.startsWith('/api/')) return Response.redirect(env.SITE, 302);
    const [status, text] = await answer(request, env, pathname);
    const headers = new Headers({ 'cache-control': 'no-store' });
    // CORS header so the site can read the response.
    const origin = request.headers.get('origin');
    if (origin === new URL(env.SITE).origin) headers.set('access-control-allow-origin', origin);
    return new Response(text ?? null, { status, headers });
  },

  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await env.DB.prepare(`DELETE FROM totals ${OLD}`).run();
    await env.DB.prepare(`DELETE FROM recaps ${OLD}`).run();
    // Delete copies whose upload never finished.
    await env.DB.prepare(
      'DELETE FROM recaps WHERE pieces > (SELECT COUNT(*) FROM parts WHERE parts.id = recaps.id)',
    ).run();
    await env.DB.prepare('DELETE FROM parts WHERE id NOT IN (SELECT id FROM recaps)').run();
    // Recount reserved space daily, which also frees what was deleted here.
    await env.DB.prepare(
      "INSERT OR REPLACE INTO months (month, posts) SELECT 'pieces', " +
        'COALESCE(SUM(pieces), 0) FROM recaps',
    ).run();
  },
};
