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
import { forgetWholeLinks, recountSaved } from './saved.ts';
import { forgetLogin, keptLogin, unused } from './telegram/kept-login.ts';
import { loadGateway } from './telegram/load.ts';
import { endKept, type Farewell } from './telegram/session.ts';

// Loaded lazily, since the demo doesn't need the login code.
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
 * History depth above the intro: 1 is a screen (or the demo), 2 is a story opened from a screen,
 * so Back returns there.
 */
const depth = () => (history.state as { depth?: number } | null)?.depth ?? 0;

// All UI state is kept here in memory and lost on reload. The login (telegram/kept-login.ts) and
// finished recaps (saved.ts) are also stored on the device.
export function App() {
  const [screen, setScreen] = useState<Screen>('intro');
  const [recap, setRecap] = useState<Recap | null>(null);
  const [source, setSource] = useState<Source>('demo');
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState(REAL_NAME);
  const [showWords, setShowWords] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);
  /** Keep the login flow mounted behind a story, so the chat list is still there afterwards. */
  const [mineOpen, setMineOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  /**
   * Number of logouts still running. The user can leave the login screen with Back while one is in
   * progress.
   */
  const [loggingOut, setLoggingOut] = useState(0);
  /**
   * True while the story was read with a login that hasn't ended. The end screen text depends on
   * it.
   */
  const [loggedIn, setLoggedIn] = useState(false);
  /** The link the page was opened with, or given later, without the '#'. */
  const [link, setLink] = useState('');
  /** Set once we've checked what the page was opened with. */
  const looked = useRef(false);
  /** The screen one step above the intro. */
  const base = useRef<Screen>('intro');
  /** Set while a real chat's story is open, two steps above the intro. */
  const hasStory = useRef(false);
  /** Set while waiting for a history.back() to happen. */
  const moving = useRef(false);
  /** The user asked for the intro while the browser was still navigating to an earlier step. */
  const homeward = useRef(false);

  const showIntro = useCallback(() => {
    // Drop a real chat's recap from memory when leaving it.
    setRecap((kept) => (kept?.demo ? kept : null));
    hasStory.current = false;
    // Unmounting the login flow ends any login that isn't saved.
    setMineOpen(false);
    setScreen('intro');
  }, []);

  // history.back() is asynchronous. Calling it twice could go past the intro and leave the site.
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
      // Remove the link from the address bar so it isn't copied by accident. It may still be in
      // browser history.
      history.replaceState(null, '', location.pathname + location.search);
      history.pushState({ depth: 1 }, '');
      base.current = 'opening';
      setLink(arrived);
      setScreen('opening');
    };
    if (!looked.current) {
      looked.current = true;
      // A reload keeps history.state but none of our React state.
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
      // Forward to a story we no longer have: go back, so we never show the intro on top of a login
      // flow that's still mounted, with no way to log out.
      else stepBack(1);
    };
    window.addEventListener('popstate', moved);
    // Pasting a link into an open page only changes the hash.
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
    // A navigation already in progress may be shorter, so go the rest of the way afterwards.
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
    // The demo sits directly above the intro. A real chat's story sits above its screen.
    if (from === 'demo') enter('story');
    else {
      hasStory.current = true;
      if (from === 'login') setLoggedIn(true);
      // Back from a story opened by link goes to the saved list, if it was saved.
      if (from === 'link') base.current = of.kept ? 'saved' : 'opening';
      if (depth() < 2) history.pushState({ depth: 2 }, '');
      setScreen('story');
    }
  };

  const startDemo = () => {
    try {
      openStory(recap?.demo ? recap : buildDemoRecap(), 'demo');
    } catch {
      // Don't log errors here, they could contain chat content.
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

  /** Logout requested from outside the login screens. */
  const logOut = () => {
    const kept = keptLogin();
    forgetLogin();
    forgetWholeLinks();
    void forgetAllMessages();
    setLoggedIn(false);
    // Open login screens log themselves out, since the key is already gone from the device.
    // Otherwise we do it here.
    setMineOpen(false);
    if (kept && !mineOpen) watchLogout(endKept(loadGateway, kept.key));
  };

  const logOutHome = () => {
    logOut();
    home();
  };

  // Recount recaps saved by older builds using the stored messages. Runs after first paint so a
  // slow database doesn't block the page.
  const [, setRecounted] = useState(0);
  useEffect(() => {
    if (!keepsMessages) return;
    void recountSaved(countAgain).then((back) => {
      if (back) setRecounted((times) => times + 1);
    });
  }, []);

  // An unused login is ended the next time the site is opened.
  useEffect(() => {
    const soon = setTimeout(() => {
      const kept = keptLogin();
      if (!kept || !unused(kept)) return;
      // Only the login ends. The stored messages stay with their recaps.
      forgetLogin();
      watchLogout(endKept(loadGateway, kept.key));
    }, 0);
    return () => {
      clearTimeout(soon);
    };
  }, [watchLogout]);

  // Another tab may have logged in or out, so refresh what we show.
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

  // Fallback when part of the app fails to load or render. An unsaved login would be lost on reload
  // without being logged out, so in that case we only offer logout.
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
          linkWhole={recap?.linkWhole === true}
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
        // The login code is loaded on demand, which can fail after a new deploy.
        <Safe fallback={screen === 'mine' ? broken(false) : null}>
          <Suspense
            fallback={screen === 'mine' ? <main className="page">{t.mine.working}</main> : null}
          >
            <Mine
              t={t}
              hidden={screen !== 'mine'}
              onExit={home}
              onImport={() => {
                // Closing the flow logs out, in case an unanswered sign-in actually succeeded.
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
