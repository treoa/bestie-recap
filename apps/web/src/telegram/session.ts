// One login, from the first code to the log out. It exists so that leaving, however it
// happens, always ends in the same place: signed out, or told that we could not.

import { GatewayError, type Gateway, type SentCode } from './gateway.ts';

export type Farewell = 'logged-out' | 'logout-failed' | 'not-signed-in';

/** Whether the failure is Telegram's own answer, not a lost connection or our own fault. */
const answered = (error: unknown) =>
  error instanceof GatewayError &&
  error.failure !== 'network' &&
  !(error.failure === 'unknown' && !error.code);

export class Session {
  readonly #connect: () => Promise<Gateway>;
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

  constructor(connect: () => Promise<Gateway>) {
    this.#connect = connect;
  }

  get signedIn(): boolean {
    return this.#state === 'yes';
  }

  /** Whether leaving has a login to end at Telegram, finished or not. */
  get open(): boolean {
    return this.#state !== 'no';
  }

  /** Whether closing the page now could leave a session behind at Telegram. */
  get unsettled(): boolean {
    return this.#state === 'maybe' || this.#state === 'yes';
  }

  gateway(): Promise<Gateway> {
    if (this.#farewell) return Promise.reject(new GatewayError('session-lost'));
    // A failed load is forgotten, so the next tap tries again.
    this.#gateway ??= this.#connect().catch((error: unknown) => {
      this.#gateway = null;
      throw error;
    });
    return this.#gateway;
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

  // Asking for a code cannot sign us in (no saved tokens are sent), so leaving does not
  // wait for it: Cancel stays instant on a bad connection.
  async sendCode(phone: string): Promise<SentCode | 'password' | 'signed-in'> {
    const result = await (await this.gateway()).sendCode(phone);
    if (result === 'signed-in') this.#state = 'yes';
    else if (result === 'password' && this.#state === 'no') this.#state = 'pending';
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

  /** Ends any login, then drops everything. Safe to call more than once. */
  end(): Promise<Farewell> {
    this.#farewell ??= this.#leave();
    return this.#farewell;
  }

  async #leave(): Promise<Farewell> {
    await this.#step;
    const gateway = await this.#gateway?.catch(() => null);
    if (!gateway) return 'not-signed-in';

    const state = this.#state;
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
