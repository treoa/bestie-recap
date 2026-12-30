// Compact format for stored and shared messages: differences between neighbours, gzipped. Data from
// a link is untrusted, so every field is validated when unpacking.

import type { Message, MessageKind } from '@bestie/core';

// A Record, so adding a message kind without a number here is a type error.
const KINDS: Record<MessageKind, number> = {
  text: 0,
  photo: 1,
  video: 2,
  voice: 3,
  video_note: 4,
  sticker: 5,
  gif: 6,
  file: 7,
  call: 8,
  other: 9,
};
const NAMES = Object.keys(KINDS) as MessageKind[];

// Much more than a year of the busiest chat, but small enough that a crafted copy can't exhaust
// memory.
const MOST_BYTES = 30_000_000;
const MOST_MESSAGES = 500_000;
const LONGEST_TEXT = 8192;

export async function pack(messages: readonly Message[]): Promise<ArrayBuffer> {
  let id = 0;
  let timestamp = 0;
  const rows = messages.map((message) => {
    const row: (number | string)[] = [
      id - message.id,
      timestamp - message.timestamp,
      message.sender === 'me' ? 0 : 1,
      KINDS[message.kind],
    ];
    ({ id, timestamp } = message);
    const { text = '', durationSeconds } = message;
    if (durationSeconds !== undefined) row.push(text, durationSeconds);
    else if (text) row.push(text);
    return row;
  });
  const json = new Blob([JSON.stringify(rows)]).stream();
  return new Response(json.pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
}

async function unzip(packed: ArrayBuffer): Promise<string | null> {
  const reader = new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MOST_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

const number = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e14;

/** Returns null for anything `pack` wouldn't have produced. */
export async function unpack(packed: ArrayBuffer): Promise<Message[] | null> {
  try {
    const text = await unzip(packed);
    const rows = text === null ? null : (JSON.parse(text) as unknown);
    if (!Array.isArray(rows) || rows.length > MOST_MESSAGES) return null;
    let id = 0;
    let timestamp = 0;
    const messages: Message[] = [];
    for (const row of rows as unknown[]) {
      if (!Array.isArray(row)) return null;
      const [back, ago, sender, code, words, durationSeconds] = row as unknown[];
      if (!number(back) || !number(ago) || (sender !== 0 && sender !== 1)) return null;
      const kind = typeof code === 'number' ? NAMES[code] : undefined;
      if (kind === undefined) return null;
      if (words !== undefined && (typeof words !== 'string' || words.length > LONGEST_TEXT)) {
        return null;
      }
      if (durationSeconds !== undefined && (!number(durationSeconds) || durationSeconds < 0)) {
        return null;
      }
      id -= back;
      timestamp -= ago;
      if (!Number.isSafeInteger(id) || id < 0 || !number(timestamp) || timestamp < 0) return null;
      messages.push({
        id,
        timestamp,
        sender: sender === 0 ? 'me' : 'friend',
        kind,
        ...(words ? { text: words } : {}),
        ...(durationSeconds === undefined ? {} : { durationSeconds }),
      });
    }
    return messages;
  } catch {
    return null;
  }
}
