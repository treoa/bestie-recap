// Reads one chat from the file Telegram Desktop writes with "Export chat history" in its
// machine-readable JSON format, so that a recap needs no login. Field names are as written
// by Telegram/SourceFiles/export/output/export_output_json.cpp in telegramdesktop/tdesktop.

import {
  createRecap,
  type Message,
  type MessageKind,
  type RecapOptions,
  type RecapStats,
} from '@bestie/core';

export type ImportProblem = 'not-export' | 'all-chats' | 'not-private' | 'empty' | 'too-large';

export class ImportError extends Error {
  readonly problem: ImportProblem;

  constructor(problem: ImportProblem) {
    super(problem);
    this.name = 'ImportError';
    this.problem = problem;
  }
}

/** Above this, parsing would freeze a phone or run it out of memory. */
export const MAX_BYTES = 200 * 1024 * 1024;

export interface Imported {
  /** Null when the file does not give the name. */
  me: string | null;
  friend: string | null;
  stats: RecapStats;
}

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : null;

/** A string, or a list of plain strings and formatted runs. */
function textOf(text: unknown): string {
  if (typeof text === 'string') return text;
  if (!Array.isArray(text)) return '';
  return text
    .map((part) => {
      if (typeof part === 'string') return part;
      const run = fields(part)?.['text'];
      return typeof run === 'string' ? run : '';
    })
    .join('');
}

const MEDIA: Partial<Record<string, MessageKind>> = {
  sticker: 'sticker',
  voice_message: 'voice',
  video_message: 'video_note',
  animation: 'gif',
  video_file: 'video',
  audio_file: 'file',
};

// The same kinds the live reading gives, so that a recap does not depend on the road taken.
function kindOf(raw: Fields): MessageKind {
  const media = typeof raw['media_type'] === 'string' ? MEDIA[raw['media_type']] : undefined;
  if (media) return media;
  if ('photo' in raw) return 'photo';
  if ('file' in raw) return 'file';
  const other = ['location_information', 'contact_information', 'poll', 'game_title'];
  return other.some((key) => key in raw) ? 'other' : 'text';
}

/** Null for what core does not count: service entries other than calls, and broken ones. */
export function toMessage(value: unknown, friendId: string): Message | null {
  const raw = fields(value);
  if (!raw) return null;
  const service = raw['type'] === 'service';
  if (service && raw['action'] !== 'phone_call' && raw['action'] !== 'conference_call') {
    return null;
  }
  const from = raw[service ? 'actor_id' : 'from_id'];
  const id = Number(raw['id']);
  const timestamp = Number(raw['date_unixtime']) * 1000;
  if (typeof from !== 'string' || !Number.isFinite(id) || !(timestamp > 0)) return null;

  const message: Message = {
    id,
    timestamp,
    sender: from === friendId ? 'friend' : 'me',
    kind: service ? 'call' : kindOf(raw),
  };
  const seconds = raw['duration_seconds'];
  if (typeof seconds === 'number') message.durationSeconds = seconds;
  // A forwarded message counts, but its words are somebody else's.
  const forwarded = 'forwarded_from' in raw || 'forwarded_from_id' in raw;
  const text = service || forwarded ? '' : textOf(raw['text']);
  if (text) message.text = text;
  return message;
}

const firstName = (name: unknown): string | null =>
  typeof name === 'string' ? (name.trim().split(/\s+/)[0] ?? '') || null : null;

/** Counts the chat. The text goes into the counts and is let go with the parsed file. */
export function readExport(json: string, options: RecapOptions): Imported {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new ImportError('not-export');
  }
  const chat = fields(parsed);
  if (chat && 'chats' in chat) throw new ImportError('all-chats');
  const messages = chat?.['messages'];
  if (!chat || !Array.isArray(messages)) throw new ImportError('not-export');
  if (chat['type'] !== 'personal_chat') throw new ImportError('not-private');

  const friendId = `user${String(chat['id'])}`;
  const recap = createRecap(options);
  let me: string | null = null;
  for (const raw of messages) {
    const message = toMessage(raw, friendId);
    if (!message) continue;
    if (me === null && message.sender === 'me') me = firstName(fields(raw)?.['from']);
    recap.add(message);
  }
  const stats = recap.finish();
  if (stats.total === 0) throw new ImportError('empty');
  return { me, friend: firstName(chat['name']), stats };
}
