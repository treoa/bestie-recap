// Messages packed to be kept or sent, and what is refused on the way back.

import { computeRecap, type Message } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { describe, expect, it } from 'vitest';
import { pack, unpack } from '../src/pack.ts';

const chat = createSampleChat();
const options = { period: chat.period, timeZone: chat.timeZone };
/** Newest first, as they are read. */
const messages = [...chat.messages].reverse();

const zipped = (text: string) =>
  new Response(
    new Blob([text]).stream().pipeThrough(new CompressionStream('gzip')),
  ).arrayBuffer();

describe('packed messages', () => {
  it('come back as they went in, and count the same', async () => {
    const back = await unpack(await pack(messages));
    expect(back).toEqual(messages);
    expect(computeRecap(back ?? [], options)).toEqual(computeRecap(messages, options));
  });

  it('keep a length without words, and words without a length', async () => {
    const two: Message[] = [
      { id: 9, timestamp: 2000, sender: 'me', kind: 'voice', durationSeconds: 7 },
      { id: 3, timestamp: 1000, sender: 'friend', kind: 'text', text: 'сәлем' },
    ];
    expect(await unpack(await pack(two))).toEqual(two);
  });

  it.each([
    ['not a list', '{}'],
    ['a row that is none', '[5]'],
    ['a stranger as sender', '[[-1,-1,2,0]]'],
    ['a kind there is not', '[[-1,-1,0,99]]'],
    ['a kind by name', '[[-1,-1,0,"__proto__"]]'],
    ['an id below nothing', '[[1,-1,0,0]]'],
    ['a time in words', '[[-1,"now",0,0]]'],
    ['words that are none', '[[-1,-1,0,0,5]]'],
    ['words past any message', `[[-1,-1,0,0,"${'a'.repeat(9000)}"]]`],
    ['a length below nothing', '[[-1,-1,0,3,"",-4]]'],
    ['text that is no JSON', '[['],
  ])('are refused with %s', async (_, text) => {
    expect(await unpack(await zipped(text))).toBeNull();
  });

  it('are refused when they unpack past what is taken', async () => {
    expect(await unpack(await zipped(' '.repeat(101_000_000)))).toBeNull();
  });

  it('are refused when they were never packed', async () => {
    expect(await unpack(new TextEncoder().encode('[]').buffer)).toBeNull();
  });
});
