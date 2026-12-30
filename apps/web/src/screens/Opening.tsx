// A recap arriving by link: fetched, unlocked, checked and shown. It is saved only on a
// tap: a link can come from anyone, and saving can replace a recap already here.

import { useEffect, useEffectEvent, useState } from 'react';
import { createCardContext } from '../cards/context.ts';
import { describeCard, renderCard } from '../cards/index.ts';
import type { Recap } from '../demo.ts';
import type { Dictionary } from '../i18n/dictionary.ts';
import { holds, remember, type Kept } from '../messages.ts';
import { isFull, keep, savedCopy, savedFor, toRecap } from '../saved.ts';
import type { Shared } from '../share/check.ts';
import { fetchShared, type Fetched } from '../share/link.ts';
import { Frame } from './mine/parts.tsx';

type Why = Extract<Fetched, { ok: false }>['why'];

/**
 * The recap, once every card of it has been drawn: fields that pass one by one can still not
 * fit together, and such a recap must not be saved.
 */
function drawable(shared: Shared, t: Dictionary): Recap | null {
  try {
    const recap = toRecap({ savedAt: 0, ...shared });
    const context = createCardContext({
      stats: recap.stats,
      me: recap.me,
      friend: recap.friend,
      choice: { mode: 'real', nickname: '' },
      t,
      demo: false,
      showWords: true,
      showAnswers: true,
    });
    for (const page of recap.cards) {
      renderCard(page, context);
      describeCard(page, context);
    }
    return recap;
  } catch {
    return null;
  }
}

export function Opening({
  t,
  link,
  stuck,
  loggingOut,
  onStory,
  onBack,
}: {
  t: Dictionary;
  link: string;
  /** A log out that failed, which this screen must not paper over. */
  stuck: boolean;
  loggingOut: boolean;
  onStory: (recap: Recap) => void;
  onBack: () => void;
}) {
  const [why, setWhy] = useState<Why | null>(null);
  const [found, setFound] = useState<{ recap: Recap; kept?: Kept | undefined } | null>(null);
  // Said with the recap, for the screen that offers the link again.
  const marked = (recap: Recap, linkWhole: boolean | undefined): Recap =>
    linkWhole ? { ...recap, linkWhole } : recap;
  const [attempt, setAttempt] = useState(0);

  /** The messages that came along are kept only beside a saved recap. */
  const keepMessages = (kept: Kept | undefined) => {
    if (kept) void remember({ ...kept.chat, brought: true }, kept.messages);
  };

  const arrived = useEffectEvent((got: Fetched, held: boolean) => {
    const recap = got.ok ? drawable(got.recap, t) : null;
    if (!got.ok || !recap) setWhy(got.ok ? 'unreadable' : got.why);
    // Already here, messages and all: nothing to ask.
    else if (savedCopy(recap) && held) {
      onStory({ ...marked(recap, got.whole), kept: true });
    } else setFound({ recap: marked(recap, got.whole), kept: got.kept });
  });

  useEffect(() => {
    let left = false;
    void fetchShared(link).then(async (got) => {
      // A recap saved without its messages is asked about again when a link brings them.
      const held = !got.ok || !got.kept || (await holds(got.kept.chat.name, got.kept.chat.first));
      if (!left) arrived(got, held);
    });
    return () => {
      left = true;
    };
  }, [link, attempt]);

  const earlier = found && savedFor(found.recap);
  const number = (value: number) => value.toLocaleString(t.locale);

  return (
    <Frame t={t} title={t.opening.title}>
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
      {found ? (
        <>
          <p className="lead">
            {t.opening.found(
              t.card.names(found.recap.me, found.recap.friend),
              number(found.recap.stats.total),
            )}
          </p>
          <p>
            {earlier
              ? t.opening.replaces(number(earlier.stats.total))
              : isFull()
                ? t.opening.pushesOut
                : t.opening.saves}
          </p>
          {found.kept && <p className="hint">{t.opening.bringsMessages}</p>}
          <button
            type="button"
            className="button primary"
            onClick={() => {
              const kept = keep(found.recap);
              if (kept) keepMessages(found.kept);
              onStory({ ...found.recap, kept });
            }}
          >
            {t.opening.save}
          </button>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              onStory({ ...found.recap, kept: savedCopy(found.recap) !== undefined });
            }}
          >
            {t.opening.once}
          </button>
        </>
      ) : why === null ? (
        <p role="status">{t.opening.working}</p>
      ) : (
        <p className="trouble" role="alert">
          {t.opening[why]}
        </p>
      )}
      {why === 'offline' && (
        <button
          type="button"
          className="button primary"
          onClick={() => {
            setWhy(null);
            setAttempt((n) => n + 1);
          }}
        >
          {t.opening.retry}
        </button>
      )}
      <button type="button" className="button secondary" onClick={onBack}>
        {t.mine.back}
      </button>
    </Frame>
  );
}
