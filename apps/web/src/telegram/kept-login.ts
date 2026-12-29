// The login kept in this browser, so that the next recap needs no code. The key is the whole
// account: whoever has it is logged in. It holds the account's number and first name and no
// contacts or chats. Only this file touches it.

const NAME = 'bestie-recap-login';

/** A login not used for this long is ended the next time the site is opened. */
export const UNUSED_MS = 7 * 24 * 60 * 60 * 1000;

export interface KeptLogin {
  key: string;
  /** The first name on the account, so that a screen can say whose it is. */
  name: string;
  usedAt: number;
}

export function keptLogin(): KeptLogin | null {
  try {
    const kept = JSON.parse(localStorage.getItem(NAME) ?? 'null') as Partial<KeptLogin> | null;
    if (typeof kept?.key !== 'string' || typeof kept.name !== 'string') return null;
    if (typeof kept.usedAt !== 'number') return null;
    return { key: kept.key, name: kept.name, usedAt: kept.usedAt };
  } catch {
    return null;
  }
}

/** False when the browser refuses, and the login then lasts only as long as the page. */
export function keepLogin(key: string, name: string): boolean {
  try {
    localStorage.setItem(NAME, JSON.stringify({ key, name, usedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** With a key, only if that is the one kept: another tab may have logged in since. */
export function forgetLogin(key?: string): void {
  try {
    if (key !== undefined && keptLogin()?.key !== key) return;
    localStorage.removeItem(NAME);
  } catch {
    // Storage is closed to us, so nothing was kept either.
  }
}

export const unused = (login: KeptLogin) => Date.now() - login.usedAt > UNUSED_MS;
