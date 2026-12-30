// Saved recaps, to reopen or delete.

import { useState } from 'react';
import type { Recap } from '../demo.ts';
import type { Dictionary } from '../i18n/dictionary.ts';
import { forget, forgetAll, listSaved, toRecap, type Saved } from '../saved.ts';
import { takeOffline } from '../share/link.ts';
import { sharing } from '../share/numbers.ts';
import { Frame } from './mine/parts.tsx';
import { OtherDevice } from './OtherDevice.tsx';

const keyOf = (entry: Saved) => `${entry.friend}-${entry.savedAt}`;

export function SavedList({
  t,
  stuck,
  loggingOut,
  onStory,
  onBack,
}: {
  t: Dictionary;
  /** A logout that failed; still warn about it here. */
  stuck: boolean;
  loggingOut: boolean;
  onStory: (recap: Recap) => void;
  onBack: () => void;
}) {
  const [recaps, setRecaps] = useState(listSaved);
  const [unopened, setUnopened] = useState(false);
  /** Entries whose online copy couldn't be deleted last time. */
  const [stillOnline, setStillOnline] = useState<string[]>([]);

  // Delete the online copy first, because without the entry we'd lose its address. A second attempt
  // removes the entry even if the server fails.
  const remove = async (entries: Saved[]) => {
    const tried = await Promise.all(
      entries.map(async (entry) => ({
        entry,
        gone:
          !entry.online ||
          (await takeOffline(entry.online.link)) ||
          stillOnline.includes(keyOf(entry)),
      })),
    );
    const left = tried.filter(({ gone }) => !gone).map(({ entry }) => keyOf(entry));
    for (const { entry, gone } of tried) if (gone) forget(entry);
    // Also removes broken entries the list couldn't show.
    if (entries.length > 1 && left.length === 0) forgetAll();
    setStillOnline(left);
    setRecaps(listSaved());
    setUnopened(false);
  };
  const day = new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'long' });

  return (
    <Frame t={t} title={t.savedList.title}>
      {recaps.length === 0 ? <p>{t.savedList.empty}</p> : <p className="hint">{t.savedList.note}</p>}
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
      {recaps.some((entry) => entry.online) && <p className="hint">{t.savedList.online}</p>}
      {stillOnline.length > 0 && (
        <p className="trouble" role="alert">
          {t.savedList.stillOnline}
        </p>
      )}
      {unopened && (
        <p className="trouble" role="alert">
          {t.savedList.broken}
        </p>
      )}
      <ul className="saved">
        {recaps.map((entry) => {
          const names = t.card.names(entry.me, entry.friend);
          return (
            <li key={keyOf(entry)}>
              <div className="entry">
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => {
                    try {
                      onStory(toRecap(entry));
                    } catch {
                      setUnopened(true);
                    }
                  }}
                >
                  {t.savedList.entry(
                    names,
                    entry.stats.total.toLocaleString(t.locale),
                    day.format(entry.savedAt),
                  )}
                </button>
                <button
                  type="button"
                  className="link"
                  aria-label={t.savedList.removeOne(names)}
                  onClick={() => {
                    void remove([entry]);
                  }}
                >
                  {t.savedList.remove}
                </button>
              </div>
              {sharing && <OtherDevice t={t} recap={entry} />}
            </li>
          );
        })}
      </ul>
      {recaps.length > 1 && (
        <button
          type="button"
          className="link"
          onClick={() => {
            void remove(recaps);
          }}
        >
          {t.savedList.removeAll}
        </button>
      )}
      <button type="button" className="button secondary" onClick={onBack}>
        {t.mine.back}
      </button>
    </Frame>
  );
}
