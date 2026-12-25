import { useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { Friend } from '../../telegram/gateway.ts';
import { useSecondsLeft, waitText } from './parts.tsx';

/** Remounted by its key for each pause, which restarts the countdown. */
function Loading({ t, pausedUntil }: { t: Dictionary; pausedUntil: number }) {
  const left = useSecondsLeft(pausedUntil);
  return left > 0 ? t.mine.picker.paused(waitText(t, left)) : t.mine.picker.listing;
}

export function PickerStep({
  t,
  friends,
  listing,
  failed,
  pausedUntil,
  onPick,
  onRetry,
}: {
  t: Dictionary;
  friends: Friend[];
  listing: boolean;
  /** The list broke off, so it may be short of people or empty. */
  failed: boolean;
  pausedUntil: number;
  onPick: (friend: Friend) => void;
  onRetry: () => void;
}) {
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLocaleLowerCase(t.locale);
  const shown = friends.filter((friend) => friend.name.toLocaleLowerCase(t.locale).includes(wanted));

  return (
    <>
      <div className="form">
        <label>
          {t.mine.picker.search}
          <input
            type="search"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </label>
      </div>
      <ul className="friends">
        {shown.map((friend) => (
          <li key={friend.id}>
            <button
              type="button"
              onClick={() => {
                onPick(friend);
              }}
            >
              <span aria-hidden="true" className="initial">
                {Array.from(friend.name)[0]}
              </span>
              <span>{friend.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="hint" role="status">
        {listing ? (
          <Loading key={pausedUntil} t={t} pausedUntil={pausedUntil} />
        ) : friends.length === 0 ? (
          !failed && t.mine.picker.noChats
        ) : shown.length === 0 ? (
          t.mine.picker.noMatch
        ) : null}
      </p>
      {failed && (
        <button type="button" className="button secondary" onClick={onRetry}>
          {t.mine.picker.retry}
        </button>
      )}
    </>
  );
}
