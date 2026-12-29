import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { NameChoice } from './cards/context.ts';
import { buildDemoRecap, type Recap } from './demo.ts';
import { en as t } from './i18n/en.ts';
import { End, type Source } from './screens/End.tsx';
import { Import } from './screens/Import.tsx';
import { Intro } from './screens/Intro.tsx';
import { NotConfigured } from './screens/NotConfigured.tsx';
import { Opening } from './screens/Opening.tsx';
import { Safe } from './screens/Safe.tsx';
import { SavedList } from './screens/SavedList.tsx';
import { Story } from './screens/Story.tsx';
import { isLink } from './share/link.ts';
import { configured } from './telegram/config.ts';
import { countAgain, forgetAllMessages, keepsMessages } from './messages.ts';
import { recountSaved } from './saved.ts';
import { forgetLogin, keptLogin, unused } from './telegram/kept-login.ts';
import { loadGateway } from './telegram/load.ts';
import { endKept, type Farewell } from './telegram/session.ts';

// Loaded on demand: the demo needs none of the login code.
const Mine = lazy(() => import('./screens/mine/Mine.tsx'));

type Screen =
  | 'intro'
  | 'mine'
  | 'import'
  | 'saved'
  | 'opening'
  | 'not-set-up'
  | 'story'
  | 'end'
  | 'failed';

const REAL_NAME: NameChoice = { mode: 'real', nickname: '' };

/**
 * How far past the intro the current history entry is. One step is a screen of its own
 * (or the demo), two is a story opened from such a screen, so Back returns to it.
 */
const depth = () => (history.state as { depth?: number } | null)?.depth ?? 0;

// All state lives here, in memory. A reload forgets it; the login (telegram/kept-login.ts)
// and finished recaps of real chats (saved.ts) are also kept on the device.
export function App() {
  const [screen, setScreen] = useState<Screen>('intro');
  const [recap, setRecap] = useState<Recap | null>(null);
  const [source, setSource] = useState<Source>('demo');
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState(REAL_NAME);
  const [showWords, setShowWords] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);
  /** The login flow stays mounted behind a story, so that the list of chats is still there. */
  const [mineOpen, setMineOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  /** Log outs not finished yet. Back can leave the login screen while one is running. */
  const [loggingOut, setLoggingOut] = useState(0);
  /** A story read with a login not since ended: what the end screen may say depends on it. */
  const [loggedIn, setLoggedIn] = useState(false);
  /** The link this page was opened with, or was just given, without its '#'. */
  const [link, setLink] = useState('');
  /** Set once what the page was opened with has been looked at. */
  const looked = useRef(false);
  /** The screen one step past the intro. */
  const base = useRef<Screen>('intro');
  /** Set while a story of a real chat is in hand, two steps past the intro. */
  const hasStory = useRef(false);
  /** Set from asking the browser to step back until it has. */
  const moving = useRef(false);
  /** The intro was asked for while the browser was still on its way somewhere short of it. */
  const homeward = useRef(false);

  const showIntro = useCallback(() => {
    // A recap of a real chat leaves the page's memory with the visit to it.
    setRecap((kept) => (kept?.demo ? kept : null));
    hasStory.current = false;
    // Unmounting the login flow ends a login that is not kept on the device.
    setMineOpen(false);
    setScreen('intro');
  }, []);

  // The browser steps back some time after it is asked. Asking again before then could step
  // past the intro and off the site.
  const stepBack = useCallback(
    (steps: number) => {
      if (steps <= 0) showIntro();
      else if (!moving.current) {
        moving.current = true;
        history.go(-steps);
      }
    },
    [showIntro],
  );

  useEffect(() => {
    const given = () => {
      if (!isLink(location.hash)) return;
      const arrived = location.hash.slice(1);
      // Out of the address bar, so that it is not copied by accident. The browser's own
      // history may still hold the address it arrived with.
      history.replaceState(null, '', location.pathname + location.search);
      history.pushState({ depth: 1 }, '');
      base.current = 'opening';
      setLink(arrived);
      setScreen('opening');
    };
    if (!looked.current) {
      looked.current = true;
      // A reload keeps the history entry's state but none of ours.
      if (depth() > 0) history.replaceState(null, '');
      given();
    }
    const moved = () => {
      moving.current = false;
      const at = depth();
      const onward = homeward.current && at > 0;
      homeward.current = false;
      if (onward) stepBack(at);
      else if (at === 0) showIntro();
      else if (at === 1) {
        if (base.current === 'mine') setMineOpen(true);
        setScreen(base.current);
      } else if (hasStory.current) setScreen('story');
      // Forward to a story since forgotten: step back again, so that the intro is never
      // drawn over a login flow that is still there, with no way to log out of it.
      else stepBack(1);
    };
    window.addEventListener('popstate', moved);
    // A link pasted over an open page changes only the part after '#'.
    window.addEventListener('hashchange', given);
    return () => {
      window.removeEventListener('popstate', moved);
      window.removeEventListener('hashchange', given);
    };
  }, [showIntro, stepBack]);

  const enter = (next: Screen) => {
    base.current = next;
    if (depth() === 0) history.pushState({ depth: 1 }, '');
    setScreen(next);
  };

  /** One step back: out of a story, or from a screen to the intro. */
  const back = () => {
    stepBack(Math.min(depth(), 1));
  };

  const home = () => {
    // A step already under way may be a shorter one, so the rest of the way follows it.
    if (moving.current) homeward.current = true;
    else stepBack(depth());
  };

  const openStory = (of: Recap, from: Source) => {
    setRecap(of);
    setSource(from);
    setIndex(0);
    setChoice(REAL_NAME);
    setShowWords(false);
    setShowAnswers(false);
    // The demo sits right past the intro. A story of a real chat sits past its own screen.
    if (from === 'demo') enter('story');
    else {
      hasStory.current = true;
      if (from === 'login') setLoggedIn(true);
      // Back from a linked story goes to the list it is now in, if it was saved.
      if (from === 'link') base.current = of.kept ? 'saved' : 'opening';
      if (depth() < 2) history.pushState({ depth: 2 }, '');
      setScreen('story');
    }
  };

  const startDemo = () => {
    try {
      openStory(recap?.demo ? recap : buildDemoRecap(), 'demo');
    } catch {
      // Nothing is logged: in real mode an error could carry chat content.
      setScreen('failed');
    }
  };

  const watchLogout = useCallback((farewell: Promise<Farewell>) => {
    setLoggedIn(false);
    setLoggingOut((n) => n + 1);
    void farewell.then((how) => {
      setLoggingOut((n) => n - 1);
      if (how === 'logout-failed') setStuck(true);
    });
  }, []);

  useEffect(() => {
    if (loggingOut === 0) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [loggingOut]);

  /** Log out asked for from outside the login screens. */
  const logOut = () => {
    const kept = keptLogin();
    forgetLogin();
    void forgetAllMessages();
    setLoggedIn(false);
    // Login screens that are open end their own login as they go, its key being off the
    // device now. Otherwise it is ended from here.
    setMineOpen(false);
    if (kept && !mineOpen) watchLogout(endKept(loadGateway, kept.key));
  };

  const logOutHome = () => {
    logOut();
    home();
  };

  // What an earlier build saved is counted again from the kept messages. After the first
  // paint: a slow or stuck database must not hold up the page.
  const [, setRecounted] = useState(0);
  const recounting = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!keepsMessages) return;
    // The login as it was on arrival marks the messages as ours, even if it now expires.
    const key = keptLogin()?.key;
    recounting.current = recountSaved((name, first) => countAgain(name, first, key)).then(
      (back) => {
        if (back) setRecounted((times) => times + 1);
      },
    );
  }, []);

  // A login left unused is ended the next time the site is opened.
  useEffect(() => {
    const soon = setTimeout(() => {
      const kept = keptLogin();
      if (!kept || !unused(kept)) return;
      forgetLogin();
      // Only once what had to be counted from them has been.
      void recounting.current.finally(() => void forgetAllMessages());
      watchLogout(endKept(loadGateway, kept.key));
    }, 0);
    return () => {
      clearTimeout(soon);
    };
  }, [watchLogout]);

  // Another tab may log in or out: what the screens say of it is then read again.
  const [, setSeenElsewhere] = useState(0);
  useEffect(() => {
    const changed = () => {
      setSeenElsewhere((n) => n + 1);
    };
    window.addEventListener('storage', changed);
    return () => {
      window.removeEventListener('storage', changed);
    };
  }, []);

  const intro = (
    <Intro
      t={t}
      loggedInAs={keptLogin()?.name ?? null}
      onLogOut={logOut}
      warning={stuck ? t.mine.logoutFailed : null}
      status={loggingOut > 0 ? t.mine.loggingOut : null}
      onDemo={startDemo}
      onMakeMine={() => {
        setStuck(false);
        if (!configured) {
          enter('not-set-up');
          return;
        }
        setMineOpen(true);
        enter('mine');
      }}
      onSaved={() => {
        enter('saved');
      }}
    />
  );

  // For a part that could not be drawn or fetched. A login must not be lost from sight here:
  // a reload drops one that is not kept without logging out, so then only that is offered.
  const broken = (open: boolean) => (
    <main className="page">
      <p role="alert">{t.broken}</p>
      {stuck && (
        <p className="trouble" role="alert">
          {t.mine.logoutFailed}
        </p>
      )}
      {loggingOut > 0 && (
        <p className="hint" role="status">
          {t.mine.loggingOut}
        </p>
      )}
      {(!open || keptLogin()) && loggingOut === 0 && (
        <button
          type="button"
          className="button primary"
          onClick={() => {
            location.reload();
          }}
        >
          {t.reload}
        </button>
      )}
      {open && (
        <button
          type="button"
          className={keptLogin() ? 'link' : 'button primary'}
          onClick={logOutHome}
        >
          {t.mine.logOut}
        </button>
      )}
    </main>
  );

  const page = () => {
    if (screen === 'story' && recap) {
      return (
        <Story
          t={t}
          recap={recap}
          index={index}
          choice={choice}
          showWords={showWords}
          showAnswers={showAnswers}
          onShowAnswers={setShowAnswers}
          onIndex={setIndex}
          onChoice={setChoice}
          onShowWords={setShowWords}
          onClose={back}
          onFinish={() => {
            setScreen('end');
          }}
        />
      );
    }
    if (screen === 'end') {
      return (
        <End
          t={t}
          source={source}
          recap={recap?.demo ? null : recap}
          link={source === 'link' ? link : undefined}
          stuck={stuck}
          saved={recap?.kept !== false}
          messagesKept={recap?.messagesKept === true}
          loggedIn={loggedIn}
          kept={keptLogin() !== null}
          onLogOut={logOutHome}
          loggingOut={loggingOut > 0}
          onAgain={() => {
            setIndex(0);
            setScreen('story');
          }}
          onBack={back}
          onHome={home}
        />
      );
    }
    if (screen === 'import') {
      return (
        <Import
          t={t}
          stuck={stuck}
          loggingOut={loggingOut > 0}
          onStory={(of) => {
            openStory(of, 'file');
          }}
          onBack={back}
        />
      );
    }
    if (screen === 'saved') {
      return (
        <SavedList
          t={t}
          stuck={stuck}
          loggingOut={loggingOut > 0}
          onStory={(of) => {
            openStory(of, 'saved');
          }}
          onBack={back}
        />
      );
    }
    if (screen === 'opening') {
      return (
        <Opening
          key={link}
          t={t}
          link={link}
          stuck={stuck}
          loggingOut={loggingOut > 0}
          onStory={(of) => {
            openStory(of, 'link');
          }}
          onBack={back}
        />
      );
    }
    if (screen === 'not-set-up') return <NotConfigured t={t} onDemo={startDemo} onBack={back} />;
    if (screen === 'failed') {
      return (
        <main className="page">
          <p role="alert">{t.failed}</p>
        </main>
      );
    }
    return intro;
  };

  return (
    <>
      {mineOpen && (
        // The login code is fetched when first asked for, which a newer deploy can break.
        <Safe fallback={screen === 'mine' ? broken(false) : null}>
          <Suspense
            fallback={screen === 'mine' ? <main className="page">{t.mine.working}</main> : null}
          >
            <Mine
              t={t}
              hidden={screen !== 'mine'}
              onExit={home}
              onImport={() => {
                // Closing the flow logs out, should a sign-in that got no answer have
                // gone through.
                setMineOpen(false);
                enter('import');
              }}
              onStory={(of) => {
                openStory(of, 'login');
              }}
              onLogout={watchLogout}
            />
          </Suspense>
        </Safe>
      )}
      {screen !== 'mine' && (
        <Safe key={screen} fallback={broken(mineOpen)}>
          {page()}
        </Safe>
      )}
    </>
  );
}
