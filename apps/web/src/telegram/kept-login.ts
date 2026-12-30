// The login saved in this browser so the next recap doesn't need a code. The key gives full access
// to the account. We store the account id and first name, no contacts or chats. Only this file
// touches it.

const NAME = 'bestie-recap-login';

/** A login unused this long is ended on the next visit. */
export const UNUSED_MS = 7 * 24 * 60 * 60 * 1000;

export interface KeptLogin {
  key: string;
  /** Account's first name, so the UI can show whose login it is. */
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

/**
 * False if the browser refused to store it, in which case the login only lasts while the page is
 * open.
 */
export function keepLogin(key: string, name: string): boolean {
  try {
    localStorage.setItem(NAME, JSON.stringify({ key, name, usedAt: Date.now() }));
    return true;
  } catch {
    return false;
  }
}

/** If a key is given, only delete if it matches, since another tab may have logged in again. */
export function forgetLogin(key?: string): void {
  try {
    if (key !== undefined && keptLogin()?.key !== key) return;
    localStorage.removeItem(NAME);
  } catch {
    // Storage is blocked, so nothing was saved either.
  }
}

export const unused = (login: KeptLogin) => Date.now() - login.usedAt > UNUSED_MS;
