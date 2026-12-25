// A stand-in for Telegram, built only in the "fake" mode for the browser tests. The last
// digit of the phone number picks what goes wrong. It keeps to the same rules as the real
// one, and records which calls were made (never what was typed) for the tests to read.

import { createSampleChat } from '@bestie/core/sample';
import {
  GatewayError,
  type Friend,
  type Gateway,
  type HistoryPage,
  type SentCode,
} from './gateway.ts';

export const FAKE_MARKER = 'bestie-fake-gateway';

const PAGE = 500;
const friend = (id: number, firstName: string, name = firstName): Friend => ({
  id,
  name,
  firstName,
});

const FRIENDS = [
  friend(1, 'Dana'),
  friend(2, 'Maximiliana-Konstantinopolskaya', 'Maximiliana-Konstantinopolskaya Ex'),
  friend(3, 'Quiet', 'Quiet since 2025'),
  friend(4, 'Slow', 'Slow reader'),
  friend(5, 'Paused', 'Paused reader'),
  friend(6, 'Gone', 'Gone session'),
  friend(7, 'Әлия', 'Әлия Қайратқызы'),
];

export function connect(): Gateway {
  const log: string[] = [];
  Object.assign(window, { __fake: { marker: FAKE_MARKER, log } });
  const chat = [...createSampleChat().messages].sort((a, b) => b.timestamp - a.timestamp);
  let digit = '';
  let pause: (seconds: number) => void = () => {};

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
    myName: () => 'Aida',
    async *friends() {
      note('friends');
      await Promise.resolve();
      yield FRIENDS;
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
        pause(2);
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve(page(0));
          }, 2000);
        });
      }
      return Promise.resolve(page(from));
    },
    onPause: (listener) => {
      pause = listener;
    },
    logOut: () => {
      note('logOut');
      return digit === '6' ? Promise.reject(new GatewayError('network')) : Promise.resolve();
    },
    destroy: () => {
      note('destroy');
      return Promise.resolve();
    },
  };
}
