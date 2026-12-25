import { useState } from 'react';
import type { NameChoice } from './cards/context.ts';
import { buildDemoRecap, type Recap } from './demo.ts';
import { en as t } from './i18n/en.ts';
import { End } from './screens/End.tsx';
import { Intro } from './screens/Intro.tsx';
import { NotBuilt } from './screens/NotBuilt.tsx';
import { Story } from './screens/Story.tsx';

type Screen = 'intro' | 'not-built' | 'story' | 'end' | 'failed';

const REAL_NAME: NameChoice = { mode: 'real', nickname: '' };

// All state lives here, in memory. A reload forgets everything, which is the point.
export function App() {
  const [screen, setScreen] = useState<Screen>('intro');
  const [recap, setRecap] = useState<Recap | null>(null);
  const [index, setIndex] = useState(0);
  const [choice, setChoice] = useState(REAL_NAME);
  const [showTopWord, setShowTopWord] = useState(false);

  const startDemo = () => {
    try {
      setRecap(recap ?? buildDemoRecap());
    } catch {
      // Nothing is logged: in real mode an error could carry chat content.
      setScreen('failed');
      return;
    }
    setIndex(0);
    setChoice(REAL_NAME);
    setShowTopWord(false);
    setScreen('story');
  };

  const home = () => {
    setScreen('intro');
  };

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
          setScreen('end');
        }}
      />
    );
  }
  if (screen === 'end') {
    return (
      <End
        t={t}
        onAgain={() => {
          setIndex(0);
          setScreen('story');
        }}
        onHome={home}
      />
    );
  }
  if (screen === 'not-built') return <NotBuilt t={t} onDemo={startDemo} onBack={home} />;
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
      onDemo={startDemo}
      onMakeMine={() => {
        setScreen('not-built');
      }}
    />
  );
}
