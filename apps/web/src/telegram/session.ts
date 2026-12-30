// One login session, from the first code (or the saved key) until it ends. Leaving the page keeps a
// saved login. An unsaved login, or one the user logs out of, is signed out, or we tell the user we
// couldn't.

import { GatewayError, type Gateway, type ScanEvents, type SentCode } from './gateway.ts';
import { forgetLogin, keepLogin, keptLogin } from './kept-login.ts';

export type Farewell = 'logged-out' | 'logout-failed' | 'not-signed-in';

/** True if Telegram answered with an error, as opposed to a network failure or our own bug. */
const answered = (error: unknown) =>
  error instanceof GatewayError &&
  error.failure !== 'network' &&
  !(error.failure === 'unknown' && !error.code);

export class Session {
  readonly #connect: () => Promise<Gateway>;
  readonly #connectToEnd: () => Promise<Gateway>;
  #gateway: Promise<Gateway> | null = null;
  /**
   * How far sign-in may have got. 'pending': Telegram said we're not in (wrong code, password
   * needed). 'maybe': a sign-in request got no answer, so it may have succeeded.
   */
  #state: 'no' | 'pending' | 'maybe' | 'yes' = 'no';
  /** The sign-in step in progress. end() waits for it, or it could sign in after we left. */
  #step: Promise<unknown> = Promise.resolve();
  #farewell: Promise<Farewell> | null = null;
  /** This login's key, once it has been saved. */
  #held: string | null = null;
  #closed = false;
  /** Waiting for a QR scan. Leaving cancels it, since nobody may ever scan. */
  #scan: AbortController | null = null;
  /** A QR code has been shown, so a phone may have accepted without us knowing. */
  #shown = false;

  /** `connectToEnd` is used for logout, which shouldn't wait in the queue. */
  constructor(connect: () => Promise<Gateway>, connectToEnd = connect) {
    this.#connect = connect;
    this.#connectToEnd = connectToEnd;
  }

  get signedIn(): boolean {
    return this.#state === 'yes';
  }

  /**
   * Whether the login is currently saved, so leaving doesn't need to end it. It may have been
   * cleared or logged out from another tab.
   */
  get kept(): boolean {
    return this.#held !== null && keptLogin()?.key === this.#held;
  }

  /** Whether ending this session would end the login with this key. */
  holds(key: string): boolean {
    return this.#held === key;
  }

  /** Update the last-used time; the one-week expiry counts from it. */
  used(): void {
    const kept = keptLogin();
    if (kept && kept.key === this.#held) keepLogin(kept.key, kept.name);
  }

  /** Whether there's anything to log out of at Telegram. */
  get open(): boolean {
    return this.#state !== 'no' || this.#held !== null;
  }

  /** Whether closing the page now could leave an orphaned session. */
  get unsettled(): boolean {
    return !this.kept && (this.#state === 'maybe' || this.#state === 'yes');
  }

  gateway(): Promise<Gateway> {
    if (this.#farewell || this.#closed) return Promise.reject(new GatewayError('session-lost'));
    // Don't cache a failed load, so the next tap retries.
    this.#gateway ??= this.#connect().catch((error: unknown) => {
      this.#gateway = null;
      throw error;
    });
    return this.#gateway;
  }

  /** Loads the saved login. Sends nothing to Telegram. */
  async takeUp(key: string): Promise<void> {
    // Mark it held immediately, so leaving during the load doesn't end it.
    this.#held = key;
    const taking = this.gateway().then(async (gateway) => {
      try {
        await gateway.importLogin(key);
      } catch (error) {
        // Not a valid login, so there's nothing to end later.
        if (error instanceof GatewayError && error.failure === 'session-lost') {
          forgetLogin(key);
          this.#held = null;
        }
        throw error;
      }
      this.#state = 'yes';
    });
    this.#step = taking.catch(() => {});
    await taking;
  }

  /** Checks the saved login with Telegram and marks it used. */
  async resume(key: string): Promise<void> {
    await this.takeUp(key);
    const gateway = await this.gateway();
    await gateway.checkLogin();
    // Unless it was logged out in the meantime, here or in another tab.
    if (keptLogin()?.key === key) keepLogin(key, gateway.myName());
  }

  /** Saves a new login, unless we're already shutting down. */
  async #keep(gateway: Gateway): Promise<void> {
    try {
      const key = await gateway.exportLogin();
      if (this.#farewell || this.#closed) return;
      if (keepLogin(key, gateway.myName())) this.#held = key;
    } catch {
      // Then it only lasts while the page is open, and leaving ends it.
    }
  }

  /** A step that can sign us in, which leaving must wait for. */
  async #signingIn<T>(step: (gateway: Gateway) => Promise<T>, signsIn: (result: T) => boolean) {
    const running = this.gateway().then(async (gateway) => {
      const before = this.#state;
      // Set before sending: if the response is lost we could be signed in without knowing.
      this.#state = 'maybe';
      try {
        const result = await step(gateway);
        this.#state = signsIn(result) ? 'yes' : 'pending';
        if (this.#state === 'yes') await this.#keep(gateway);
        return result;
      } catch (error) {
        // A "no" from Telegram settles it, unless an earlier attempt went unanswered.
        if (answered(error) && before !== 'maybe') this.#state = 'pending';
        throw error;
      }
    });
    this.#step = running.catch(() => {});
    return running;
  }

  /**
   * QR login. The phone can accept at any moment while the code is shown, so leaving cancels the
   * wait and then handles the result. Returns 'stopped' if we cancelled.
   */
  scanIn(events: ScanEvents): Promise<'password' | 'signed-in' | 'stopped'> {
    this.stopScan();
    const stop = new AbortController();
    this.#scan = stop;
    // Check again each time, it changes while we wait.
    const stopped = () => stop.signal.aborted;
    const running = this.gateway().then(async (gateway) => {
      if (stopped()) return 'stopped';
      try {
        const result = await gateway.scanIn(
          {
            onCode: (link) => {
              this.#shown = true;
              events.onCode(link);
            },
            onScanned: () => {
              this.#state = 'maybe';
              events.onScanned();
            },
          },
          stop.signal,
        );
        this.#state = result === 'signed-in' ? 'yes' : 'pending';
        if (this.#state === 'yes') await this.#keep(gateway);
        return result;
      } catch (error) {
        // A failure after scanning may still have signed us in, so keep the state.
        if (stopped()) return 'stopped';
        throw error;
      }
    });
    this.#step = running.catch(() => {});
    return running;
  }

  stopScan(): void {
    this.#scan?.abort();
  }

  // Requesting a code can't sign us in (we send no saved tokens), so leaving doesn't wait for it
  // and Cancel stays responsive on a slow connection.
  async sendCode(phone: string): Promise<SentCode | 'password' | 'signed-in'> {
    const gateway = await this.gateway();
    const result = await gateway.sendCode(phone);
    if (result === 'signed-in') {
      this.#state = 'yes';
      await this.#keep(gateway);
    } else if (result === 'password' && this.#state === 'no') this.#state = 'pending';
    return result;
  }

  async resendCode(): Promise<SentCode> {
    return (await this.gateway()).resendCode();
  }

  signIn(code: string): Promise<'password' | 'signed-in'> {
    return this.#signingIn(
      (gateway) => gateway.signIn(code),
      (result) => result === 'signed-in',
    );
  }

  checkPassword(password: string): Promise<void> {
    return this.#signingIn(
      (gateway) => gateway.checkPassword(password),
      () => true,
    );
  }

  /** Closes the connection and keeps the saved login. */
  async close(): Promise<void> {
    // Only for saved logins: closing the connection doesn't log out.
    this.#closed = true;
    this.stopScan();
    await this.#step;
    const gateway = await this.#gateway?.catch(() => null);
    await gateway?.destroy().catch(() => {});
  }

  /** Logs out and cleans up. Safe to call more than once. */
  end(): Promise<Farewell> {
    // Remove it from the device before sending anything, so this browser is logged out whatever
    // happens next.
    if (this.#held !== null) forgetLogin(this.#held);
    this.stopScan();
    this.#farewell ??= this.#leave();
    return this.#farewell;
  }

  /** A connection using the saved key, or null if we can't make one. */
  async #reconnect(key: string): Promise<Gateway | null> {
    let gateway: Gateway | null = null;
    try {
      gateway = await this.#connectToEnd();
      await gateway.importLogin(key);
      this.#state = 'yes';
      return gateway;
    } catch {
      await gateway?.destroy().catch(() => {});
      return null;
    }
  }

  async #leave(): Promise<Farewell> {
    await this.#step;
    let gateway = (await this.#gateway?.catch(() => null)) ?? null;
    // A saved login that never connected here still has to be ended.
    if (this.#held !== null && this.#state === 'no') {
      await gateway?.destroy().catch(() => {});
      gateway = await this.#reconnect(this.#held);
      if (!gateway) return 'logout-failed';
    }
    if (!gateway) return 'not-signed-in';

    const state = this.#state;
    if (state === 'no' && this.#shown) {
      // A phone may have accepted without us knowing, so log out quietly, without waiting or
      // reporting.
      const left = gateway;
      void left
        .logOut()
        .catch(() => {})
        .then(() => left.destroy())
        .catch(() => {});
      return 'not-signed-in';
    }
    let farewell: Farewell = 'not-signed-in';
    if (state !== 'no') {
      try {
        await gateway.logOut();
        if (state !== 'pending') farewell = 'logged-out';
      } catch (error) {
        const failure = error instanceof GatewayError ? error : null;
        // Telegram no longer knows the session, so there's nothing to end.
        const gone = failure?.failure === 'session-lost';
        if (state === 'yes') farewell = gone ? 'logged-out' : 'logout-failed';
        // A password was still required, so the unanswered request didn't sign us in.
        else if (state === 'maybe' && !gone && failure?.code !== 'SESSION_PASSWORD_NEEDED') {
          farewell = 'logout-failed';
        }
        // 'pending': Telegram had already said we weren't in, so there's nothing to report.
      }
    }
    this.#state = 'no';
    await gateway.destroy().catch(() => {});
    return farewell;
  }
}

/** Ends a saved login while no screen is using it. */
export async function endKept(connect: () => Promise<Gateway>, key: string): Promise<Farewell> {
  const session = new Session(connect);
  // end() handles this failure, retrying once and reporting it.
  await session.takeUp(key).catch(() => {});
  return session.end();
}
