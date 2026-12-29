import { useEffect, useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { Friend, Listing, SearchResult } from '../../telegram/gateway.ts';
import { useSecondsLeft, waitText } from './parts.tsx';

/** How long typing has to stop before Telegram is asked. */
const SEARCH_AFTER_MS = 500;

export type Counts = Pick<Listing, 'checked' | 'joinedOnly' | 'unreadable'>;

/** Remounted by its key for each pause, which restarts the countdown. */
function Loading({ t, pausedUntil }: { t: Dictionary; pausedUntil: number }) {
  const left = useSecondsLeft(pausedUntil);
  return left > 0 ? t.mine.picker.paused(waitText(t, left)) : t.mine.picker.listing;
}

/** Says that the search fell short, and how long Telegram wants before the next. */
function SearchTrouble({ t, until }: { t: Dictionary; until: number }) {
  const left = useSecondsLeft(until);
  if (until === 0) return t.mine.picker.searchFailed;
  return left > 0 ? t.mine.picker.searchWait(waitText(t, left)) : t.mine.picker.searchAgain;
}

function People({ friends, onPick }: { friends: Friend[]; onPick: (friend: Friend) => void }) {
  return (
    <ul className="friends">
      {friends.map((friend) => (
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
            <span>
              {friend.name}
              {friend.username && <small>@{friend.username}</small>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PickerStep({
  t,
  friends,
  frequent,
  counts,
  listing,
  failed,
  pausedUntil,
  onPick,
  onRetry,
  onSearch,
}: {
  t: Dictionary;
  /** Those with messages from the year, as far as the listing has got. */
  friends: Friend[];
  /** Those messaged most, by Telegram's own rating. */
  frequent: Friend[];
  counts: Counts;
  listing: boolean;
  /** The list broke off, so it may be short of people or empty. */
  failed: boolean;
  pausedUntil: number;
  onPick: (friend: Friend) => void;
  onRetry: () => void;
  onSearch: (query: string) => Promise<SearchResult>;
}) {
  const [query, setQuery] = useState('');
  const [answer, setAnswer] = useState<{
    query: string;
    result: SearchResult;
    /** When Telegram's wait ends, 0 when there is none. */
    until: number;
  } | null>(null);
  const typed = query.trim();
  const wanted = typed.replace(/^@/, '').toLocaleLowerCase(t.locale);
  // One letter narrows the list, but is too little to ask Telegram about.
  const asks = wanted.length > 1;

  useEffect(() => {
    if (!asks) return;
    let stale = false;
    const timer = setTimeout(() => {
      void onSearch(typed).then((result) => {
        if (stale) return;
        const seconds = result.problem?.seconds ?? 0;
        setAnswer({ query: typed, result, until: seconds ? Date.now() + seconds * 1000 : 0 });
      });
    }, SEARCH_AFTER_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [asks, typed, onSearch]);

  const top = new Set(frequent.map((friend) => friend.id));
  const rest = friends.filter((friend) => !top.has(friend.id));
  const known = [...frequent, ...rest];

  const here = known.filter(
    (friend) =>
      friend.name.toLocaleLowerCase(t.locale).includes(wanted) ||
      friend.username?.toLocaleLowerCase(t.locale).includes(wanted),
  );
  const current = asks && answer?.query === typed ? answer : null;
  const shownIds = new Set(here.map((friend) => friend.id));
  const beyond = current?.result.friends.filter((friend) => !shownIds.has(friend.id)) ?? [];
  const nobody = here.length + beyond.length === 0;

  const searchNote = () => {
    if (!asks) return here.length === 0 ? t.mine.picker.searchShort : null;
    if (!current) return t.mine.picker.searching;
    if (current.result.problem) {
      return <SearchTrouble key={current.until} t={t} until={current.until} />;
    }
    // Not while the list is still loading: it may yet turn them up.
    return nobody && !listing ? t.mine.picker.noMatch : null;
  };

  return (
    <>
      <div className="form">
        <label>
          {t.mine.picker.search}
          <input
            type="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </label>
      </div>
      <p className="hint">{t.mine.picker.searchNotice}</p>
      <p className="hint" role="status">
        {typed && searchNote()}
      </p>
      {typed ? (
        <People friends={[...here, ...beyond]} onPick={onPick} />
      ) : (
        <>
          {frequent.length > 0 && (
            <>
              <h2 className="friends-title">{t.mine.picker.frequent}</h2>
              <People friends={frequent} onPick={onPick} />
              {rest.length > 0 && <h2 className="friends-title">{t.mine.picker.all}</h2>}
            </>
          )}
          <People friends={rest} onPick={onPick} />
        </>
      )}
      <p className="hint" role="status">
        {listing ? (
          <Loading key={pausedUntil} t={t} pausedUntil={pausedUntil} />
        ) : known.length === 0 ? (
          !failed && t.mine.picker.noChats
        ) : null}
      </p>
      {counts.checked > 0 && (
        <p className="hint">
          {t.mine.picker.checked(counts.checked, friends.length)}
          {counts.joinedOnly > 0 && ` ${t.mine.picker.joinedOnly(counts.joinedOnly)}`}
          {counts.unreadable > 0 && ` ${t.mine.picker.unreadable(counts.unreadable)}`}
        </p>
      )}
      {failed && (
        <button type="button" className="button secondary" onClick={onRetry}>
          {t.mine.picker.retry}
        </button>
      )}
    </>
  );
}
