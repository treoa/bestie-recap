import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { NameChoice } from './cards/context.ts';
import { buildDemoRecap, type Recap } from './demo.ts';
import { en as t } from './i18n/en.ts';
import { End } from './screens/End.tsx';
import { Intro } from './screens/Intro.tsx';
import { NotConfigured } from './screens/NotConfigured.tsx';
import { Story } from './screens/Story.tsx';
import { configured } from './telegram/config.ts';
import type { Farewell } from './telegram/session.ts';

// Loaded on demand: the demo needs none of the login code.
const Mine = lazy(() => import('./screens/mine/Mine.tsx'));

type Screen = 'intro' | 'mine' | 'not-set-up' | 'story' | 'end' | 'failed';

const REAL_NAME: NameChoice = { mode: 'real', nickname: '' };

/** One history entry stands for "somewhere past the intro", so Back returns to it. */
const pastIntro = () => (history.state as { inside?: boolean } | null)?.inside === true;

// All state lives here, in memory. A reload forgets everything, which is the point.
export function App() {
  const [screen, setScreen] = useState<Screen>('intro');
  const [recap, setRecap] = useState<Recap | null>(null);
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState(REAL_NAME);
  const [showTopWord, setShowTopWord] = useState(false);
  /** Whether the last finished story was the demo, for what the End screen says. */
  const [endedDemo, setEndedDemo] = useState(true);
  const [stuck, setStuck] = useState(false);
  /** Log outs not finished yet. Back can leave the login screen while one is running. */
  const [loggingOut, setLoggingOut] = useState(0);

  const showIntro = useCallback(() => {
    // A recap of a real chat does not outlive the visit to it.
    setRecap((kept) => (kept?.demo ? kept : null));
    setScreen('intro');
  }, []);

  useEffect(() => {
    window.addEventListener('popstate', showIntro);
    return () => {
      window.removeEventListener('popstate', showIntro);
    };
  }, [showIntro]);

  const enter = (next: Screen) => {
    if (!pastIntro()) history.pushState({ inside: true }, '');
    setScreen(next);
  };

  const home = () => {
    if (pastIntro()) history.back();
    else showIntro();
  };

  const openStory = (of: Recap) => {
    setRecap(of);
    setIndex(0);
    setChoice(REAL_NAME);
    setShowTopWord(false);
    enter('story');
  };

  const startDemo = () => {
    try {
      openStory(recap?.demo ? recap : buildDemoRecap());
    } catch {
      // Nothing is logged: in real mode an error could carry chat content.
      setScreen('failed');
    }
  };

  const watchLogout = useCallback((farewell: Promise<Farewell>) => {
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

  if (screen === 'mine') {
    return (
      <Suspense fallback={<main className="page">{t.mine.working}</main>}>
        <Mine t={t} onExit={home} onStory={openStory} onLogout={watchLogout} />
      </Suspense>
    );
  }
  if (screen === 'story' && recap) {
    return (
      <Story
        t={t}
        recap={recap}
        index={index}
        choice={choice}
        showTopWord={showTopWord}
        onIndex={setIndex}
        onChoice={setChoice}
        onShowTopWord={setShowTopWord}
        onClose={home}
        onFinish={() => {
          setEndedDemo(recap.demo);
          // The end of a real recap clears it, as the End screen says.
          if (!recap.demo) setRecap(null);
          setScreen('end');
        }}
      />
    );
  }
  if (screen === 'end') {
    return (
      <End
        t={t}
        demo={endedDemo}
        stuck={stuck}
        onAgain={() => {
          setIndex(0);
          setScreen('story');
        }}
        onHome={home}
      />
    );
  }
  if (screen === 'not-set-up') return <NotConfigured t={t} onDemo={startDemo} onBack={home} />;
  if (screen === 'failed') {
    return (
      <main className="page">
        <p role="alert">{t.failed}</p>
      </main>
    );
  }
  return (
    <Intro
      t={t}
      warning={stuck ? t.mine.logoutFailed : null}
      status={loggingOut > 0 ? t.mine.loggingOut : null}
      onDemo={startDemo}
      onMakeMine={() => {
        setStuck(false);
        enter(configured ? 'mine' : 'not-set-up');
      }}
    />
  );
}
