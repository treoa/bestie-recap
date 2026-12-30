// A recap opened from a link: downloaded, decrypted, validated and shown. Only saved when the user
// taps, since anyone can make a link and saving may replace an existing recap.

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
 * Returns the recap only if every card renders. Individually valid fields can still be
 * inconsistent, and such a recap mustn't be saved.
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
  /** A logout that failed; still warn about it here. */
  stuck: boolean;
  loggingOut: boolean;
  onStory: (recap: Recap) => void;
  onBack: () => void;
}) {
  const [why, setWhy] = useState<Why | null>(null);
  const [found, setFound] = useState<{ recap: Recap; kept?: Kept | undefined } | null>(null);
  // Passed on so the share screen knows the link includes messages.
  const marked = (recap: Recap, linkWhole: boolean | undefined): Recap =>
    linkWhole ? { ...recap, linkWhole } : recap;
  const [attempt, setAttempt] = useState(0);

  /** Messages from a link are only kept along with a saved recap. */
  const keepMessages = (kept: Kept | undefined) => {
    if (kept) void remember({ ...kept.chat, brought: true }, kept.messages);
  };

  const arrived = useEffectEvent((got: Fetched, held: boolean) => {
    const recap = got.ok ? drawable(got.recap, t) : null;
    if (!got.ok || !recap) setWhy(got.ok ? 'unreadable' : got.why);
    // Already saved with its messages, so just open it.
    else if (savedCopy(recap) && held) {
      onStory({ ...marked(recap, got.whole), kept: true });
    } else setFound({ recap: marked(recap, got.whole), kept: got.kept });
  });

  useEffect(() => {
    let left = false;
    void fetchShared(link).then(async (got) => {
      // If the recap is saved without messages and this link has them, ask again.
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
