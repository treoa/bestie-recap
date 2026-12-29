// One login, from the first code, or from the key kept on the device, to whatever ends it.
// Leaving lets go of a login that is kept. One that is not kept, or that you log out of,
// ends signed out, or with us saying that we could not.

import { GatewayError, type Gateway, type ScanEvents, type SentCode } from './gateway.ts';
import { forgetLogin, keepLogin, keptLogin } from './kept-login.ts';

export type Farewell = 'logged-out' | 'logout-failed' | 'not-signed-in';

/** Whether the failure is Telegram's own answer, not a lost connection or our own fault. */
const answered = (error: unknown) =>
  error instanceof GatewayError &&
  error.failure !== 'network' &&
  !(error.failure === 'unknown' && !error.code);

export class Session {
  readonly #connect: () => Promise<Gateway>;
  readonly #connectToEnd: () => Promise<Gateway>;
  #gateway: Promise<Gateway> | null = null;
  /**
   * How far a login may have got. 'pending': Telegram answered that we are not in, such as
   * a wrong code or a password still owed. 'maybe': a request that could sign in got no
   * answer, so Telegram may or may not have accepted it.
   */
  #state: 'no' | 'pending' | 'maybe' | 'yes' = 'no';
  /** The sign-in step under way. end() waits for it, or it could sign in after we left. */
  #step: Promise<unknown> = Promise.resolve();
  #farewell: Promise<Farewell> | null = null;
  /** This login's key, once it has been on the device. */
  #held: string | null = null;
  #closed = false;
  /** The wait for a scan. Leaving stops it: nobody may ever scan. */
  #scan: AbortController | null = null;
  /** Whether a QR code has been up, so that a phone may have said yes without our hearing. */
  #shown = false;

  /** `connectToEnd` is for a log out, which must not wait for its turn. */
  constructor(connect: () => Promise<Gateway>, connectToEnd = connect) {
    this.#connect = connect;
    this.#connectToEnd = connectToEnd;
  }

  get signedIn(): boolean {
    return this.#state === 'yes';
  }

  /**
   * Whether the login is on the device now, so that leaving need not end it. It may have
   * been cleared, or logged out from another tab, since it was written.
   */
  get kept(): boolean {
    return this.#held !== null && keptLogin()?.key === this.#held;
  }

  /** Whether ending this session ends the login with this key. */
  holds(key: string): boolean {
    return this.#held === key;
  }

  /** Marks the kept login as used now, so that the week runs from the last use. */
  used(): void {
    const kept = keptLogin();
    if (kept && kept.key === this.#held) keepLogin(kept.key, kept.name);
  }

  /** Whether there is a login to end at Telegram, finished or not. */
  get open(): boolean {
    return this.#state !== 'no' || this.#held !== null;
  }

  /** Whether closing the page now could leave behind a session that nothing can reach. */
  get unsettled(): boolean {
    return !this.kept && (this.#state === 'maybe' || this.#state === 'yes');
  }

  gateway(): Promise<Gateway> {
    if (this.#farewell || this.#closed) return Promise.reject(new GatewayError('session-lost'));
    // A failed load is forgotten, so the next tap tries again.
    this.#gateway ??= this.#connect().catch((error: unknown) => {
      this.#gateway = null;
      throw error;
    });
    return this.#gateway;
  }

  /** Takes up the login kept on this device. Nothing is sent to Telegram. */
  async takeUp(key: string): Promise<void> {
    // Held from the first moment: leaving while it loads must not end it.
    this.#held = key;
    const taking = this.gateway().then(async (gateway) => {
      try {
        await gateway.importLogin(key);
      } catch (error) {
        // Not a login at all, so there is nothing to end later.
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

  /** The kept login, checked with Telegram and marked as used. */
  async resume(key: string): Promise<void> {
    await this.takeUp(key);
    const gateway = await this.gateway();
    await gateway.checkLogin();
    // Not if it has been logged out meanwhile, here or in another tab.
    if (keptLogin()?.key === key) keepLogin(key, gateway.myName());
  }

  /** Writes a new login to the device, unless we are already on the way out. */
  async #keep(gateway: Gateway): Promise<void> {
    try {
      const key = await gateway.exportLogin();
      if (this.#farewell || this.#closed) return;
      if (keepLogin(key, gateway.myName())) this.#held = key;
    } catch {
      // Then it lasts as long as the page, and leaving ends it.
    }
  }

  /** A step that can sign us in, which leaving has to wait for and account for. */
  async #signingIn<T>(step: (gateway: Gateway) => Promise<T>, signsIn: (result: T) => boolean) {
    const running = this.gateway().then(async (gateway) => {
      const before = this.#state;
      // Marked before sending: if the answer is lost, we may be signed in and not know.
      this.#state = 'maybe';
      try {
        const result = await step(gateway);
        this.#state = signsIn(result) ? 'yes' : 'pending';
        if (this.#state === 'yes') await this.#keep(gateway);
        return result;
      } catch (error) {
        // A "no" from Telegram settles it, unless an earlier try was never answered.
        if (answered(error) && before !== 'maybe') this.#state = 'pending';
        throw error;
      }
    });
    this.#step = running.catch(() => {});
    return running;
  }

  /**
   * Logs in by a scanned code. A phone can say yes at any moment while the code is up, so
   * leaving stops the wait and then deals with whatever it came to. 'stopped' when we
   * stopped it.
   */
  scanIn(events: ScanEvents): Promise<'password' | 'signed-in' | 'stopped'> {
    this.stopScan();
    const stop = new AbortController();
    this.#scan = stop;
    // Asked afresh each time: it changes while we wait.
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
        // A failure after the scan may have left us in, so the state stays as it is.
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

  // Asking for a code cannot sign us in (no saved tokens are sent), so leaving does not
  // wait for it: Cancel stays instant on a bad connection.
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

  /** Drops the connection and leaves the kept login where it is. */
  async close(): Promise<void> {
    // Only for a kept login: destroying the connection does not log anyone out.
    this.#closed = true;
    this.stopScan();
    await this.#step;
    const gateway = await this.#gateway?.catch(() => null);
    await gateway?.destroy().catch(() => {});
  }

  /** Ends the login, then drops everything. Safe to call more than once. */
  end(): Promise<Farewell> {
    // Off the device before anything is sent: whatever happens next, this browser is out.
    if (this.#held !== null) forgetLogin(this.#held);
    this.stopScan();
    this.#farewell ??= this.#leave();
    return this.#farewell;
  }

  /** A connection with the kept key taken up, or null when that cannot be had. */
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
    // A kept login that never got as far as a connection here still has to be ended.
    if (this.#held !== null && this.#state === 'no') {
      await gateway?.destroy().catch(() => {});
      gateway = await this.#reconnect(this.#held);
      if (!gateway) return 'logout-failed';
    }
    if (!gateway) return 'not-signed-in';

    const state = this.#state;
    if (state === 'no' && this.#shown) {
      // A phone may have said yes without our hearing of it, so this is logged out too: in
      // passing, with nothing to report and nothing for anyone to wait for.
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
        // Telegram no longer knows the session: there is nothing left to end.
        const gone = failure?.failure === 'session-lost';
        if (state === 'yes') farewell = gone ? 'logged-out' : 'logout-failed';
        // The password was still owed, so the unanswered request did not sign us in.
        else if (state === 'maybe' && !gone && failure?.code !== 'SESSION_PASSWORD_NEEDED') {
          farewell = 'logout-failed';
        }
        // 'pending': Telegram had said we were not in, so there is nothing to report.
      }
    }
    this.#state = 'no';
    await gateway.destroy().catch(() => {});
    return farewell;
  }
}

/** Ends a login kept on this device while no screen is using it. */
export async function endKept(connect: () => Promise<Gateway>, key: string): Promise<Farewell> {
  const session = new Session(connect);
  // A failure here is dealt with by end(), which tries once more and reports it.
  await session.takeUp(key).catch(() => {});
  return session.end();
}
