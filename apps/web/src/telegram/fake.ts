// A stand-in for Telegram, built only in the "fake" mode for the browser tests. The last
// digit of the phone number picks what goes wrong. It keeps to the same rules as the real
// one, and records which calls were made (never what was typed) for the tests to read.

import { createSampleChat } from '@bestie/core/sample';
import {
  GatewayError,
  type Friend,
  type Gateway,
  type HistoryPage,
  type PauseListeners,
  type SentCode,
} from './gateway.ts';

export const FAKE_MARKER = 'bestie-fake-gateway';

const PAGE = 500;
const friend = (
  id: number,
  firstName: string,
  name = firstName,
  username: string | null = null,
): Friend => ({ id, name, firstName, username });

const FRIENDS = [
  friend(1, 'Dana'),
  friend(2, 'Maximiliana-Konstantinopolskaya', 'Maximiliana-Konstantinopolskaya Ex'),
  friend(3, 'Quiet', 'Quiet since 2025'),
  friend(4, 'Slow', 'Slow reader'),
  friend(5, 'Paused', 'Paused reader'),
  friend(6, 'Gone', 'Gone session'),
  friend(7, 'Әлия', 'Әлия Қайратқызы'),
];

/** A contact the listing does not turn up: only the search finds them. */
const ELSEWHERE = friend(8, 'Zarina', 'Zarina', 'zarina_k');

/** One record for the page, however many gateways it makes. */
const log: string[] = [];

export function connect(): Gateway {
  Object.assign(window, { __fake: { marker: FAKE_MARKER, log } });
  const chat = [...createSampleChat().messages].sort((a, b) => b.timestamp - a.timestamp);
  let digit = '';
  let listings = 0;
  // What importLogin took. A test writes 'ended' or 'offline' into it to choose the answer.
  let taken = '';
  const pauses: PauseListeners = { chats: () => {}, history: () => {} };

  const codeSent = (): SentCode => ({ route: 'app', next: 'sms', wait: 2 });
  const note = (call: string) => {
    log.push(call);
  };

  const page = (from: number): HistoryPage => {
    const messages = chat.slice(from, from + PAGE);
    const next = from + PAGE < chat.length ? { id: from + PAGE, date: 0 } : null;
    return { messages, next };
  };

  return {
    scanIn: ({ onCode, onScanned }, signal) => {
      note('scanIn');
      digit = '';
      onCode('tg://login?token=bWFkZS11cA');
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          note('scanStopped');
          reject(new GatewayError('network'));
        });
        // A test stands in for the phone that scans.
        Object.assign(window, {
          __scan: (answer: 'password' | 'signed-in' | 'clock') => {
            onScanned();
            if (answer === 'clock') reject(new GatewayError('clock'));
            else resolve(answer);
          },
        });
      });
    },
    sendCode: (phone) => {
      note('sendCode');
      digit = phone.slice(-1);
      if (digit === '9') return Promise.reject(new GatewayError('phone-invalid'));
      if (digit === '4') return Promise.reject(new GatewayError('email-setup'));
      if (digit === '5') return Promise.reject(new GatewayError('flood', { seconds: 90 }));
      return Promise.resolve(codeSent());
    },
    resendCode: () => {
      note('resendCode');
      return Promise.resolve({ route: 'sms', next: null, wait: 0 });
    },
    signIn: (code) => {
      note('signIn');
      if (digit === '3') return Promise.reject(new GatewayError('no-account'));
      // 33333: the request is never answered, so it may or may not have signed us in.
      if (code === '33333') return Promise.reject(new GatewayError('network'));
      if (code === '22222') return Promise.reject(new GatewayError('code-expired'));
      if (code !== '12345') return Promise.reject(new GatewayError('code-invalid'));
      return Promise.resolve(digit === '2' ? 'password' : 'signed-in');
    },
    passwordHint: () => Promise.resolve('name of a pet'),
    checkPassword: (password) => {
      note('checkPassword');
      return password === 'open sesame'
        ? Promise.resolve()
        : Promise.reject(new GatewayError('password-invalid'));
    },
    // The digit travels in the key, so that what it picks outlives a reload.
    exportLogin: () => Promise.resolve(`fake-login:${digit}`),
    importLogin: (key) => {
      note('importLogin');
      taken = key;
      digit = key.slice(-1);
      return Promise.resolve();
    },
    checkLogin: () => {
      note('checkLogin');
      if (taken.includes(':ended:')) return Promise.reject(new GatewayError('session-lost'));
      if (taken.includes(':offline:')) return Promise.reject(new GatewayError('network'));
      return Promise.resolve();
    },
    myName: () => 'Aida',
    myId: () => 1,
    async *friends() {
      note('friends');
      await Promise.resolve();
      // 8: the first listing breaks off, the second is made to wait and then finishes.
      if (digit === '8') {
        if (listings++ === 0) {
          yield { friends: FRIENDS.slice(0, 1), checked: 3, joinedOnly: 0, unreadable: 0 };
          throw new GatewayError('network');
        }
        pauses.chats(2);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      yield { friends: FRIENDS, checked: 12, joinedOnly: 2, unreadable: 0 };
    },
    frequent: () => {
      note('frequent');
      return Promise.resolve(FRIENDS.slice(0, 1));
    },
    search: (query) => {
      note('search');
      const q = query.replace(/^@/, '').toLowerCase();
      // Two queries stand for a search that fails: no answer, and a wait.
      const problem =
        q === 'broken'
          ? new GatewayError('network')
          : q === 'flood'
            ? new GatewayError('flood', { seconds: 90 })
            : null;
      const found = [...FRIENDS, ELSEWHERE].filter(
        ({ name, username }) => name.toLowerCase().includes(q) || username?.includes(q),
      );
      return Promise.resolve({ friends: found, problem });
    },
    history: (friendId, cursor) => {
      note('history');
      const from = cursor?.id ?? 0;
      if (friendId === 3) {
        const old = chat.filter((message) => message.timestamp < Date.parse('2025-12-31'));
        return Promise.resolve({ messages: old, next: null });
      }
      if (friendId === 4 && from > 0) return new Promise<never>(() => {});
      if (friendId === 6 && from > 0) return Promise.reject(new GatewayError('session-lost'));
      if (friendId === 5 && from === 0) {
        pauses.history(2);
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve(page(0));
          }, 2000);
        });
      }
      // Tests make a chat one that deletes its own messages.
      const { __temporary: temporary } = window as { __temporary?: boolean };
      return Promise.resolve(temporary ? { ...page(from), temporary } : page(from));
    },
    onPause: (during, listener) => {
      pauses[during] = listener;
    },
    logOut: () => {
      note('logOut');
      if (digit === '6') return Promise.reject(new GatewayError('network'));
      // 7: a slow connection, to see what the page does while logging out.
      return new Promise((resolve) => setTimeout(resolve, digit === '7' ? 3000 : 0));
    },
    destroy: () => {
      note('destroy');
      return Promise.resolve();
    },
  };
}
