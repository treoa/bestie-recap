// Fake Telegram client, only built in "fake" mode for browser tests. The last digit of the phone
// number picks a failure to simulate. It follows the same rules as the real client and records
// which calls were made (never what was typed) so tests can check.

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

/** Only found by search, not in the chat list. */
const ELSEWHERE = friend(8, 'Zarina', 'Zarina', 'zarina_k');

/** One record per page, however many gateways are created. */
const log: string[] = [];

export function connect(): Gateway {
  Object.assign(window, { __fake: { marker: FAKE_MARKER, log } });
  const chat = [...createSampleChat().messages].sort((a, b) => b.timestamp - a.timestamp);
  let digit = '';
  let listings = 0;
  // What importLogin received. Tests set it to 'ended' or 'offline' to pick the result.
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
        // Lets a test act as the phone scanning the code.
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
      // 33333: the request never gets an answer, so we may or may not be signed in.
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
    // The digit is stored in the key, so its behaviour survives a reload.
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
      // 8: the first chat listing fails, the second waits and then succeeds.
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
      // Two search queries that fail: no response, and a flood wait.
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
      // Lets tests mark a chat as auto-deleting.
      const { __temporary: temporary } = window as { __temporary?: boolean };
      return Promise.resolve(temporary ? { ...page(from), temporary } : page(from));
    },
    onPause: (during, listener) => {
      pauses[during] = listener;
    },
    logOut: () => {
      note('logOut');
      if (digit === '6') return Promise.reject(new GatewayError('network'));
      // 7: slow connection, to test the UI while logging out.
      return new Promise((resolve) => setTimeout(resolve, digit === '7' ? 3000 : 0));
    },
    destroy: () => {
      note('destroy');
      return Promise.resolve();
    },
  };
}
