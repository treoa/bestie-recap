// One login, from the first code to the log out. It exists so that leaving, however it
// happens, always ends in the same place: signed out, or told that we could not.

import { GatewayError, type Gateway, type SentCode } from './gateway.ts';

export type Farewell = 'logged-out' | 'logout-failed' | 'not-signed-in';

export class Session {
  readonly #connect: () => Promise<Gateway>;
  #gateway: Promise<Gateway> | null = null;
  /** 'maybe': a sign-in got no answer, so Telegram may or may not have accepted it. */
  #signedIn: 'no' | 'maybe' | 'yes' = 'no';
  /** The sign-in step under way. end() waits for it, or it could sign in after we left. */
  #step: Promise<unknown> = Promise.resolve();
  #farewell: Promise<Farewell> | null = null;

  constructor(connect: () => Promise<Gateway>) {
    this.#connect = connect;
  }

  get signedIn(): boolean {
    return this.#signedIn === 'yes';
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

  async #run<T>(step: (gateway: Gateway) => Promise<T>, signsIn: (result: T) => boolean) {
    const running = this.gateway().then(async (gateway) => {
      try {
        const result = await step(gateway);
        if (signsIn(result)) this.#signedIn = 'yes';
        return result;
      } catch (error) {
        if (error instanceof GatewayError && error.failure === 'network') this.#signedIn = 'maybe';
        throw error;
      }
    });
    this.#step = running.catch(() => {});
    return running;
  }

  sendCode(phone: string): Promise<SentCode | 'password' | 'signed-in'> {
    return this.#run(
      (gateway) => gateway.sendCode(phone),
      (result) => result === 'signed-in',
    );
  }

  resendCode(): Promise<SentCode> {
    return this.#run(
      (gateway) => gateway.resendCode(),
      () => false,
    );
  }

  signIn(code: string): Promise<'password' | 'signed-in'> {
    return this.#run(
      (gateway) => gateway.signIn(code),
      (result) => result === 'signed-in',
    );
  }

  checkPassword(password: string): Promise<void> {
    return this.#run(
      (gateway) => gateway.checkPassword(password),
      () => true,
    );
  }

  /** Logs out if signed in, then drops everything. Safe to call more than once. */
  end(): Promise<Farewell> {
    this.#farewell ??= this.#leave();
    return this.#farewell;
  }

  async #leave(): Promise<Farewell> {
    await this.#step;
    const gateway = await this.#gateway?.catch(() => null);
    if (!gateway) return 'not-signed-in';

    let farewell: Farewell = 'not-signed-in';
    if (this.#signedIn !== 'no') {
      try {
        await gateway.logOut();
        farewell = 'logged-out';
      } catch (error) {
        const lost = error instanceof GatewayError && error.failure === 'session-lost';
        // Telegram no longer knows the session: there is nothing left to end.
        if (lost) farewell = this.#signedIn === 'yes' ? 'logged-out' : 'not-signed-in';
        else farewell = 'logout-failed';
      }
    }
    this.#signedIn = 'no';
    await gateway.destroy().catch(() => {});
    return farewell;
  }
}
