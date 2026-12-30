// A recap of your own chats: log in, pick a friend, read the year, pick another. The login
// is kept on the device until you log out, so that next time starts at the chats.

import { sharedNumbers } from '@bestie/core';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { storyPages } from '../../cards/pages.ts';
import type { Recap } from '../../demo.ts';
import type { Dictionary } from '../../i18n/dictionary.ts';
import {
  forgetAllMessages,
  forgetMessages,
  keepsMessages,
  recall,
  remember,
} from '../../messages.ts';
import { forgetWholeLinks, keep } from '../../saved.ts';
import { sendNumbers, sharing } from '../../share/numbers.ts';
import {
  GatewayError,
  type Friend,
  type SearchResult,
  type SentCode,
} from '../../telegram/gateway.ts';
import { forgetLogin, keptLogin } from '../../telegram/kept-login.ts';
import { loadGateway } from '../../telegram/load.ts';
import { loadAlone } from '../../telegram/one-tab.ts';
import { readYear, type Kept, type Progress } from '../../telegram/read-year.ts';
import { endKept, Session, type Farewell } from '../../telegram/session.ts';
import { Notices } from '../Notices.tsx';
import { CodeStep } from './CodeStep.tsx';
import { Frame, Trouble, type Problem } from './parts.tsx';
import { PasswordStep } from './PasswordStep.tsx';
import { PhoneStep } from './PhoneStep.tsx';
import { PickerStep, type Counts } from './PickerStep.tsx';
import { ReadingStep } from './ReadingStep.tsx';
import { ScanStep } from './ScanStep.tsx';

const YEAR = 2026;
const IDLE_MS = 15 * 60 * 1000;
const NO_COUNTS: Counts = { checked: 0, joinedOnly: 0, unreadable: 0 };

type StopReason = 'noAccount' | 'emailSetup' | 'sessionLost' | 'idle';

type Step =
  | { at: 'resuming'; name: string }
  | { at: 'phone' }
  | { at: 'scan'; link: string | null; scanned: boolean; failed: boolean }
  | { at: 'code'; phone: string; sent: SentCode; resendAt: number }
  | { at: 'password'; hint: string | null }
  | { at: 'picker' }
  | { at: 'reading'; friend: Friend; progress: Progress }
  | { at: 'done'; recap: Recap; name: string; saved: boolean }
  | { at: 'leaving' }
  | { at: 'stopped'; reason: StopReason; farewell: Farewell };

export default function Mine({
  t,
  hidden,
  onExit,
  onImport,
  onStory,
  onLogout,
}: {
  t: Dictionary;
  /** While a story is shown over this flow: it draws nothing and keeps the login. */
  hidden: boolean;
  onExit: () => void;
  /** To the road without a login, offered before anything is typed. */
  onImport: () => void;
  onStory: (recap: Recap) => void;
  /** Called when a log out starts. This screen may be gone before it finishes. */
  onLogout: (farewell: Promise<Farewell>) => void;
}) {
  const [step, setStep] = useState<Step>(() => {
    const kept = keptLogin();
    return kept ? { at: 'resuming', name: kept.name } : { at: 'phone' };
  });
  const [busy, setBusy] = useState(() => keptLogin() !== null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [frequent, setFrequent] = useState<Friend[]>([]);
  const [counts, setCounts] = useState(NO_COUNTS);
  const [listing, setListing] = useState(false);
  const [listFailed, setListFailed] = useState(false);
  const [listPausedUntil, setListPausedUntil] = useState(0);
  const session = useRef<Session | null>(null);
  const reading = useRef<AbortController | null>(null);
  /** Goes up whenever we give up on what is in flight, so late answers are ignored. */
  const turn = useRef(0);
  /** When you last did something, or Telegram last sent a page of the chat. */
  const active = useRef(0);

  const current = () => (session.current ??= new Session(loadAlone, loadGateway));

  const sameTurn = () => {
    const started = turn.current;
    return () => turn.current === started;
  };

  /**
   * These screens let go of the login. One kept on the device stays, unless `ending`; any
   * other is ended, logging out if there is something to log out of.
   */
  const leave = useCallback((ending: boolean): Promise<Farewell> => {
    turn.current++;
    reading.current?.abort();
    const left = session.current;
    session.current = null;
    setFriends([]);
    setFrequent([]);
    setCounts(NO_COUNTS);
    setListing(false);
    if (!left) return Promise.resolve('not-signed-in');
    if (left.kept && !ending) {
      void left.close();
      return Promise.resolve('not-signed-in');
    }
    const open = left.open;
    const farewell = left.end();
    if (open) onLogout(farewell);
    return farewell;
  }, [onLogout]);

  const stop = useCallback(
    async (reason: StopReason) => {
      // The login was ended from elsewhere: what was read with it goes too.
      if (reason === 'sessionLost') {
        void forgetAllMessages();
        forgetWholeLinks();
      }
      setProblem(null);
      setStep({ at: 'leaving' });
      const farewell = await leave(true);
      setBusy(false);
      setStep({ at: 'stopped', reason, farewell });
    },
    [leave],
  );

  const fail = async (error: unknown) => {
    // Anything that is not an answer from Telegram is the code failing to load.
    const known = error instanceof GatewayError ? error : new GatewayError('network');
    if (known.failure === 'no-account') await stop('noAccount');
    else if (known.failure === 'email-setup') await stop('emailSetup');
    else if (known.failure === 'session-lost') await stop('sessionLost');
    else {
      setProblem({
        failure: known.failure,
        code: known.code,
        until: known.seconds ? Date.now() + known.seconds * 1000 : 0,
      });
    }
  };

  /** Runs one sign-in step with the buttons held. */
  const act = async (work: (still: () => boolean) => Promise<void>) => {
    const still = sameTurn();
    setBusy(true);
    setProblem(null);
    try {
      await work(still);
    } catch (error) {
      if (still()) await fail(error);
    } finally {
      if (still()) setBusy(false);
    }
  };

  const list = async () => {
    const still = sameTurn();
    setStep({ at: 'picker' });
    setProblem(null);
    setFriends([]);
    setCounts(NO_COUNTS);
    setListing(true);
    setListFailed(false);
    setListPausedUntil(0);
    try {
      const gateway = await current().gateway();
      gateway.onPause('chats', (seconds) => {
        if (still()) setListPausedUntil(Date.now() + seconds * 1000);
      });
      // Only puts likely names on top. The list and the search work without it, so a
      // failure is not worth a message.
      void gateway
        .frequent()
        .then((people) => {
          if (still()) setFrequent(people);
        })
        .catch(() => {});
      for await (const step of gateway.friends(new Date(YEAR, 0, 1).getTime())) {
        if (!still()) return;
        setListPausedUntil(0);
        setFriends((all) => [...all, ...step.friends]);
        setCounts(step);
      }
    } catch (error) {
      if (!still()) return;
      setListFailed(true);
      await fail(error);
    } finally {
      if (still()) setListing(false);
    }
  };

  // The same function from one render to the next, or each batch of the listing would
  // restart the pause before a search.
  const search = useCallback(
    async (query: string): Promise<SearchResult> => {
      const started = turn.current;
      try {
        const gateway = await session.current?.gateway();
        return (await gateway?.search(query)) ?? { friends: [], problem: null };
      } catch (error) {
        const problem = error instanceof GatewayError ? error : new GatewayError('network');
        // Not if we have since moved on: a search answering during a log out must not
        // take over the screen.
        if (problem.failure === 'session-lost' && turn.current === started) {
          await stop('sessionLost');
        }
        return { friends: [], problem };
      }
    },
    [stop],
  );

  /** Takes up the login kept on this device and goes straight to the chats. */
  const resume = async () => {
    const still = sameTurn();
    const kept = keptLogin();
    try {
      if (!kept) {
        setStep({ at: 'phone' });
        return;
      }
      await current().resume(kept.key);
      if (still()) void list();
    } catch (error) {
      if (still()) await fail(error);
    } finally {
      if (still()) setBusy(false);
    }
  };

  const retryResume = () => {
    // A fresh start: the library will not swap one key for another, and the key kept on
    // the device may have changed since the last try. What the last try still has to say
    // is not for this one.
    turn.current++;
    void session.current?.close();
    session.current = null;
    setBusy(true);
    setProblem(null);
    void resume();
  };

  const resumeAtStart = useEffectEvent(() => {
    if (step.at === 'resuming') void resume();
  });
  // Once the screen is up. A screen taken away before then has started nothing.
  useEffect(() => {
    const soon = setTimeout(() => {
      resumeAtStart();
    }, 0);
    return () => {
      clearTimeout(soon);
    };
  }, []);

  const askPassword = async (still: () => boolean) => {
    const gateway = await current().gateway();
    const hint = await gateway.passwordHint();
    if (still()) setStep({ at: 'password', hint });
  };

  const showCode = (phone: string, sent: SentCode) => {
    setStep({ at: 'code', phone, sent, resendAt: Date.now() + sent.wait * 1000 });
  };

  /**
   * Our turn first. Another tab may have logged in since this step was shown, and then its
   * login is taken up: no second code, and nothing written over it. True when that is done
   * with, or we have moved on meanwhile.
   */
  const takenUp = async (still: () => boolean) => {
    await current().gateway();
    if (!still()) return true;
    const kept = keptLogin();
    if (!kept) return false;
    setStep({ at: 'resuming', name: kept.name });
    await current().resume(kept.key);
    if (still()) void list();
    return true;
  };

  /** Shows a QR code and waits for a phone to scan it. Nothing is held while it waits. */
  const scan = async () => {
    // A phone login whose answer never came may be signed in on the connection that a scan
    // gives up, so it is ended first.
    if (session.current?.unsettled) {
      setStep({ at: 'leaving' });
      const left = leave(true);
      const ending = sameTurn();
      await left;
      if (!ending()) return;
    }
    const still = sameTurn();
    const show = (change: { link?: string | null; scanned?: boolean; failed?: boolean }) => {
      if (still()) setStep((now) => (now.at === 'scan' ? { ...now, ...change } : now));
    };
    setProblem(null);
    setStep({ at: 'scan', link: null, scanned: false, failed: false });
    // Held while another tab's login is being taken up, so that nothing retries beside it.
    setBusy(true);
    try {
      if (await takenUp(still)) return;
      setBusy(false);
      const result = await current().scanIn({
        onCode: (link) => {
          show({ link });
        },
        onScanned: () => {
          show({ scanned: true });
        },
      });
      if (!still() || result === 'stopped') return;
      if (result === 'password') await askPassword(still);
      else void list();
    } catch (error) {
      if (!still()) return;
      show({ failed: true });
      await fail(error);
    } finally {
      if (still()) setBusy(false);
    }
  };

  const toPhone = () => {
    turn.current++;
    session.current?.stopScan();
    // The scan left behind has no say any more, so nothing else would let the buttons go.
    setBusy(false);
    // A wait Telegram asked for still holds the buttons of the phone step.
    setProblem((now) => (now && now.until > Date.now() ? now : null));
    setStep({ at: 'phone' });
  };

  const sendCode = (phone: string) =>
    act(async (still) => {
      if (await takenUp(still)) return;
      const result = await current().sendCode(phone);
      if (!still()) return;
      if (result === 'signed-in') void list();
      else if (result === 'password') await askPassword(still);
      else showCode(phone, result);
    });

  const signIn = (code: string) =>
    act(async (still) => {
      const result = await current().signIn(code);
      if (!still()) return;
      if (result === 'password') await askPassword(still);
      else void list();
    });

  const resend = (phone: string) =>
    act(async (still) => {
      const sent = await current().resendCode();
      if (still()) showCode(phone, sent);
    });

  const checkPassword = (password: string) =>
    act(async (still) => {
      await current().checkPassword(password);
      if (still()) void list();
    });

  const pick = async (friend: Friend) => {
    const still = sameTurn();
    const abort = new AbortController();
    reading.current = abort;
    const gone = () => !still() || abort.signal.aborted;
    setProblem(null);
    setStep({ at: 'reading', friend, progress: { read: 0, month: 12, pausedUntil: 0 } });
    try {
      const gateway = await current().gateway();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // The login doing the reading, so that what it read is kept as its own.
      const login = keptLogin()?.key;
      const account = gateway.myId();
      const known = await recall(account, friend.id, YEAR, timeZone);
      const read: Kept = { messages: [], temporary: false };
      const stats = await readYear(
        gateway,
        friend.id,
        {
          period: { from: `${YEAR}-01-01`, to: `${YEAR + 1}-01-01` },
          timeZone,
        },
        (progress) => {
          if (gone()) return;
          // A page is a sign of life. A pause longer than the limit still ends a login that
          // is not kept.
          active.current = Date.now();
          setStep({ at: 'reading', friend, progress });
        },
        abort.signal,
        known,
        keepsMessages ? read : undefined,
      );
      if (gone()) return;
      if (stats.total === 0) {
        setStep({ at: 'picker' });
        setProblem({ failure: 'unknown', code: '', until: 0, emptyChat: friend.name });
        return;
      }
      const recap: Recap = {
        me: gateway.myName() || t.mine.you,
        friend: friend.firstName || friend.name,
        stats,
        cards: storyPages(stats),
        demo: false,
      };
      current().used();
      // Once for each fresh count, never for a saved recap opened again.
      if (sharing) sendNumbers(sharedNumbers(stats));
      const saved = keep(recap);
      // With a kept login and for a saved recap only, and never a chat that deletes itself:
      // Telegram forbids keeping what is meant to disappear.
      let messagesKept = false;
      if (saved && current().kept && login !== undefined && !read.temporary) {
        const first = stats.firstMessage?.timestamp ?? null;
        const name = recap.friend;
        const chat = { account, friend: friend.id, year: YEAR, name, first, timeZone };
        // Only while this login is still the one kept.
        messagesKept = await remember(chat, read.messages, () => keptLogin()?.key === login);
      }
      // An older copy must not outlast a reading that was not kept in its place.
      if (!messagesKept) {
        await forgetMessages((chat) => chat.account === account && chat.friend === friend.id);
      }
      if (gone()) return;
      setStep({
        at: 'done',
        recap: { ...recap, kept: saved, messagesKept },
        name: friend.name,
        saved,
      });
    } catch (error) {
      if (gone()) return;
      setStep({ at: 'picker' });
      await fail(error);
    }
  };

  /** Stops a read and goes back to the chats, still logged in. */
  const stopReading = () => {
    reading.current?.abort();
    setStep({ at: 'picker' });
  };

  /** Ends the login and goes back to the start. */
  const cancel = async () => {
    setProblem(null);
    setStep({ at: 'leaving' });
    const left = leave(true);
    // Unmounting calls leave() again, so Back during the log out ends this turn.
    const still = sameTurn();
    await left;
    if (still()) onExit();
  };

  const logOut = () => {
    const stored = keptLogin();
    forgetLogin();
    void forgetAllMessages();
    forgetWholeLinks();
    // Another tab may have logged in since this one did: that login is ended too.
    if (stored && !session.current?.holds(stored.key)) {
      onLogout(endKept(loadGateway, stored.key));
    }
    void cancel();
  };

  // Leaving this screen by any road, browser Back included, lets go of the login.
  useEffect(
    () => () => {
      void leave(false);
    },
    [leave],
  );

  // Every step that can leave a login open: a read that has stopped arriving, and a story
  // being looked at, included.
  const idling = step.at !== 'leaving' && step.at !== 'stopped';
  useEffect(() => {
    if (!idling) return;
    active.current = Date.now();
    // By the clock, not one long timer: a phone suspends timers while you are elsewhere.
    // Only for a login that is not kept: the browser refused it, or it is half made.
    const check = () => {
      if (!session.current || session.current.kept) return;
      if (Date.now() - active.current >= IDLE_MS) void stop('idle');
    };
    const touch = () => {
      check();
      active.current = Math.max(active.current, Date.now());
    };
    const timer = setInterval(check, 5_000);
    const inputs = ['pointerdown', 'keydown', 'input'] as const;
    for (const type of inputs) window.addEventListener(type, touch, true);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      for (const type of inputs) window.removeEventListener(type, touch, true);
      document.removeEventListener('visibilitychange', check);
    };
  }, [idling, stop]);

  // Closing the tab now could leave a session in the list of devices. A log out already
  // under way is App's to watch, since this screen may not be there for the end of it.
  // A password still owed is not yet a session, but it is a login half made.
  const owing = step.at === 'password';
  useEffect(() => {
    // Asked when the tab closes, not when the screen was last drawn: a sign-in that got no
    // answer stays in doubt on whichever step comes after it.
    const warn = (event: BeforeUnloadEvent) => {
      if (owing || session.current?.unsettled) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [owing]);

  const cancelButton = (
    <button type="button" className="button secondary" onClick={() => void cancel()}>
      {t.mine.cancel}
    </button>
  );
  // Read as drawn: another tab may have logged out.
  const kept = keptLogin();
  const logOutButton = (
    <button type="button" className={kept ? 'link' : 'button secondary'} onClick={logOut}>
      {t.mine.logOut}
    </button>
  );
  // Only worth offering when leaving keeps the login.
  const homeButton = kept && (
    <button type="button" className="button secondary" onClick={onExit}>
      {t.mine.stopped.startOver}
    </button>
  );
  const trouble = problem && <Trouble key={problem.until} t={t} problem={problem} />;
  const waitUntil = problem?.until ?? 0;

  // Hooks above keep running: the idle timer and the warning on closing the page.
  if (hidden) return null;

  switch (step.at) {
    case 'resuming':
      return (
        <Frame key="resuming" t={t} title={t.mine.resuming.title}>
          {trouble}
          <p className="lead">{t.mine.resuming.as(step.name)}</p>
          {busy ? (
            <p role="status">{t.mine.working}</p>
          ) : (
            <button type="button" className="button primary" onClick={retryResume}>
              {t.mine.picker.retry}
            </button>
          )}
          {homeButton}
          {logOutButton}
        </Frame>
      );
    case 'phone':
      return (
        <Frame key="phone" t={t} title={t.mine.phone.title}>
          {trouble}
          <PhoneStep
            t={t}
            busy={busy}
            waitUntil={waitUntil}
            onScan={() => void scan()}
            onSubmit={(phone) => void sendCode(phone)}
          />
          {!busy && (
            <button type="button" className="link" onClick={onImport}>
              {t.mine.phone.useFile}
            </button>
          )}
          {cancelButton}
        </Frame>
      );
    case 'scan':
      return (
        <Frame key="scan" t={t} title={t.mine.scan.title}>
          {trouble}
          <ScanStep
            t={t}
            link={step.link}
            scanned={step.scanned}
            failed={step.failed}
            waitUntil={waitUntil}
            onRetry={() => void scan()}
          />
          {!step.scanned && (
            <button type="button" className="link" onClick={toPhone}>
              {t.mine.scan.usePhone}
            </button>
          )}
          {cancelButton}
        </Frame>
      );
    case 'code':
      return (
        <Frame key="code" t={t} title={t.mine.code.title}>
          {trouble}
          <CodeStep
            key={step.resendAt}
            t={t}
            sent={step.sent}
            resendAt={step.resendAt}
            busy={busy}
            waitUntil={waitUntil}
            expired={problem?.failure === 'code-expired'}
            onSubmit={(code) => void signIn(code)}
            onResend={() => void resend(step.phone)}
            onNewCode={() => void sendCode(step.phone)}
            onChangeNumber={() => {
              setProblem(null);
              setStep({ at: 'phone' });
            }}
          />
          {cancelButton}
        </Frame>
      );
    case 'password':
      return (
        <Frame key="password" t={t} title={t.mine.password.title}>
          {trouble}
          <PasswordStep
            t={t}
            hint={step.hint}
            busy={busy}
            waitUntil={waitUntil}
            onSubmit={(password) => void checkPassword(password)}
          />
          {cancelButton}
        </Frame>
      );
    case 'picker':
      return (
        <Frame key="picker" t={t} title={t.mine.picker.title}>
          {trouble}
          {kept && <p className="hint">{t.mine.picker.as(kept.name)}</p>}
          <PickerStep
            t={t}
            friends={friends}
            frequent={frequent}
            counts={counts}
            listing={listing}
            failed={listFailed}
            pausedUntil={listPausedUntil}
            onPick={(friend) => void pick(friend)}
            onRetry={() => void list()}
            onSearch={search}
          />
          {homeButton}
          {logOutButton}
        </Frame>
      );
    case 'reading':
      return (
        <Frame key="reading" t={t} title={t.mine.reading.title(step.friend.name)}>
          <ReadingStep t={t} progress={step.progress} />
          <button type="button" className="button secondary" onClick={stopReading}>
            {t.mine.cancel}
          </button>
        </Frame>
      );
    case 'leaving':
      return (
        <Frame key="leaving" t={t} title={t.mine.reading.leaving}>
          <p role="status">{t.mine.working}</p>
        </Frame>
      );
    case 'done':
      return (
        <Frame key="done" t={t} title={t.mine.done.title}>
          <p className="lead">
            {t.mine.done.read(
              step.recap.stats.total,
              step.recap.stats.total.toLocaleString(t.locale),
              step.name,
            )}
          </p>
          <Notices t={t} saved={step.saved} messages={step.recap.messagesKept === true} />
          <p className="hint" role="status">
            {kept ? t.mine.done.kept : t.mine.done.stillIn}
          </p>
          <button
            type="button"
            className="button primary"
            onClick={() => {
              // Back from the story lands on the list, ready for the next chat.
              setStep({ at: 'picker' });
              onStory(step.recap);
            }}
          >
            {t.mine.done.show}
          </button>
          <button
            type="button"
            className="link"
            onClick={() => {
              setStep({ at: 'picker' });
            }}
          >
            {t.mine.done.another}
          </button>
          {logOutButton}
        </Frame>
      );
    case 'stopped':
      return (
        <Frame key="stopped" t={t} title={t.mine.stopped[step.reason].title}>
          <p className="lead">{t.mine.stopped[step.reason].body}</p>
          {step.farewell === 'logout-failed' && <p className="trouble">{t.mine.logoutFailed}</p>}
          {step.farewell === 'logged-out' && <p className="hint">{t.mine.stopped.loggedOut}</p>}
          <button type="button" className="button primary" onClick={onExit}>
            {t.mine.stopped.startOver}
          </button>
        </Frame>
      );
  }
}
