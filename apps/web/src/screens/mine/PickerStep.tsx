import { useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { Friend } from '../../telegram/gateway.ts';

export function PickerStep({
  t,
  friends,
  listing,
  onPick,
}: {
  t: Dictionary;
  friends: Friend[];
  listing: boolean;
  onPick: (friend: Friend) => void;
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
        {listing
          ? t.mine.picker.listing
          : friends.length === 0
            ? t.mine.picker.noChats
            : shown.length === 0
              ? t.mine.picker.noMatch
              : ''}
      </p>
    </>
  );
}
