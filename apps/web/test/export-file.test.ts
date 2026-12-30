import { describe, expect, it } from 'vitest';

import { ImportError, readExport, toMessage } from '../src/telegram/export-file.ts';

const options = { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'UTC' };
const at = (iso: string) => String(Date.parse(iso) / 1000);

let id = 0;
const sent = (from: 'user7' | 'user9', extra: object = {}) => ({
  id: ++id,
  type: 'message',
  date_unixtime: at(`2026-03-01T12:${String(id % 60).padStart(2, '0')}:00Z`),
  from: from === 'user7' ? 'Dana K' : 'Aida N',
  from_id: from,
  text: '',
  ...extra,
});

const file = (messages: object[], extra: object = {}) =>
  JSON.stringify({ name: 'Dana K', type: 'personal_chat', id: 7, messages, ...extra });

const problem = (json: string) => {
  try {
    readExport(json, options);
  } catch (error) {
    return error instanceof ImportError ? error.problem : 'other';
  }
  return 'none';
};

describe('a chat export file', () => {
  it('is counted with each side and first names', () => {
    const { me, friend, stats } = readExport(
      file([
        sent('user9', { text: 'coffee, coffee? ☕️' }),
        sent('user7', { text: ['coffee ', { type: 'bold', text: 'yes' }, ' 😂'] }),
        sent('user7', { media_type: 'voice_message', duration_seconds: 12, file: '(skipped)' }),
        sent('user9', { media_type: 'sticker', sticker_emoji: '🎉', file: '(skipped)' }),
        sent('user9', { photo: '(skipped)', text: 'sunset' }),
      ]),
      options,
    );
    expect([me, friend]).toEqual(['Aida', 'Dana']);
    expect(stats.bySender).toEqual({ me: 3, friend: 2 });
    expect(stats.voice).toEqual({ count: { me: 0, friend: 1 }, seconds: 12 });
    expect(stats.stickers).toEqual({ me: 1, friend: 0 });
    expect(stats.photos).toEqual({ me: 1, friend: 0 });
    expect(stats.topWord).toMatchObject({ word: 'coffee', count: 3 });
    // Sticker emoji aren't typed, so they aren't counted, same as when reading live.
    expect(stats.topEmojis.overall.map(({ emoji }) => emoji).sort()).toEqual(['☕', '😂'].sort());
  });

  it('keeps calls and drops other service entries', () => {
    const call = {
      id: 90,
      type: 'service',
      date_unixtime: at('2026-03-02T10:00:00Z'),
      actor_id: 'user7',
      action: 'phone_call',
      duration_seconds: 60,
    };
    expect(toMessage(call, 'user7')).toMatchObject({ kind: 'call', sender: 'friend' });
    expect(toMessage({ ...call, action: 'pin_message' }, 'user7')).toBeNull();
    expect(toMessage({ ...call, date_unixtime: undefined }, 'user7')).toBeNull();
  });

  it('counts a forwarded message without its words', () => {
    const forwarded = sent('user7', { forwarded_from: 'Someone', text: 'their words' });
    expect(toMessage(forwarded, 'user7')).toEqual(
      expect.not.objectContaining({ text: expect.anything() as unknown }),
    );
  });

  it('says what is wrong with a file it cannot use', () => {
    expect(problem('not json')).toBe('not-export');
    expect(problem('{"about":"something else"}')).toBe('not-export');
    expect(problem('{"chats":{"list":[]}}')).toBe('all-chats');
    expect(problem(file([sent('user7')], { type: 'private_group' }))).toBe('not-private');
    expect(problem(file([sent('user7', { date_unixtime: at('2025-03-01T00:00:00Z') })]))).toBe(
      'empty',
    );
  });
});
