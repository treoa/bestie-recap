// A recap without logging in: the person exports the chat in Telegram Desktop and hands the
// file to this page, which reads it here. No connection to Telegram is opened.

import { sharedNumbers } from '@bestie/core';
import { useEffect, useRef, useState } from 'react';
import { storyPages } from '../cards/pages.ts';
import type { Recap } from '../demo.ts';
import type { Dictionary } from '../i18n/dictionary.ts';
import { keep } from '../saved.ts';
import { sendNumbers, sharing } from '../share/numbers.ts';
import {
  ImportError,
  MAX_BYTES,
  readExport,
  type ImportProblem,
} from '../telegram/export-file.ts';
import { Frame } from './mine/parts.tsx';
import { Notices } from './Notices.tsx';

const YEAR = 2026;

type State =
  | { at: 'choose'; problem: ImportProblem | null }
  | { at: 'reading' }
  | { at: 'done'; recap: Recap; saved: boolean };

export function Import({
  t,
  stuck,
  loggingOut,
  onStory,
  onBack,
}: {
  t: Dictionary;
  /** A login left behind at the step before: whether ending it failed, or is under way. */
  stuck: boolean;
  loggingOut: boolean;
  onStory: (recap: Recap) => void;
  onBack: () => void;
}) {
  const [state, setState] = useState<State>({ at: 'choose', problem: null });
  /** Set once this screen has been left: a file still being read is then dropped. */
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, []);

  const read = async (file: File) => {
    if (file.size > MAX_BYTES) {
      setState({ at: 'choose', problem: 'too-large' });
      return;
    }
    setState({ at: 'reading' });
    try {
      const json = await file.text();
      // Parsing holds the thread, so let the line that says so reach the screen first.
      await new Promise((resolve) => setTimeout(resolve, 50));
      // Past this point nothing waits, so nothing is sent or saved for a screen gone.
      if (left.current) return;
      const { me, friend, stats } = readExport(json, {
        period: { from: `${YEAR}-01-01`, to: `${YEAR + 1}-01-01` },
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      const recap: Recap = {
        me: me ?? t.mine.you,
        friend: friend ?? t.hiddenName,
        stats,
        cards: storyPages(stats),
        demo: false,
      };
      if (sharing) sendNumbers(sharedNumbers(stats));
      const saved = keep(recap);
      setState({ at: 'done', recap: { ...recap, kept: saved }, saved });
    } catch (error) {
      // Nothing is logged: an error from a parser can quote the chat.
      const problem = error instanceof ImportError ? error.problem : 'not-export';
      setState({ at: 'choose', problem });
    }
  };

  if (state.at === 'done') {
    const { recap, saved } = state;
    return (
      <Frame key="done" t={t} title={t.mine.done.title}>
        <p className="lead">
          {t.mine.done.read(
            recap.stats.total,
            recap.stats.total.toLocaleString(t.locale),
            recap.friend,
          )}
        </p>
        <Notices t={t} saved={saved} />
        <button
          type="button"
          className="button primary"
          onClick={() => {
            onStory(recap);
          }}
        >
          {t.mine.done.show}
        </button>
        <button type="button" className="button secondary" onClick={onBack}>
          {t.mine.back}
        </button>
      </Frame>
    );
  }

  return (
    <Frame key="choose" t={t} title={t.importFile.title}>
      {stuck && (
        <p className="trouble" role="alert">
          {t.mine.logoutFailed}
        </p>
      )}
      {loggingOut && (
        <p className="hint" role="status">
          {t.mine.loggingOut}
        </p>
      )}
      <p className="lead">{t.importFile.lead}</p>
      {state.at === 'choose' && state.problem && (
        <p className="trouble" role="alert">
          {t.importFile.problems[state.problem]}
        </p>
      )}
      <section className="panel">
        <ol>
          {t.importFile.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="hint">{t.importFile.caveat}</p>
      </section>
      {state.at === 'reading' ? (
        <p role="status">{t.importFile.reading}</p>
      ) : (
        <label className="button primary">
          {t.importFile.choose}
          <input
            className="visually-hidden"
            type="file"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              // So that choosing the same file again is still a change.
              event.target.value = '';
              if (file) void read(file);
            }}
          />
        </label>
      )}
      <button type="button" className="button secondary" onClick={onBack}>
        {t.mine.back}
      </button>
    </Frame>
  );
}
