// Puts a locked copy of one recap online and shows the link to it. Only when asked: the
// first tap says what will happen, the second does it.

import { useState } from 'react';
import type { Dictionary } from '../i18n/dictionary.ts';
import { keptFor, type Kept } from '../messages.ts';
import { savedCopy, setOnline } from '../saved.ts';
import type { Shared } from '../share/check.ts';
import { copyOf, isLink, putOnline, stillOnline, takeOffline } from '../share/link.ts';
import { keptLogin } from '../telegram/kept-login.ts';

interface Ready {
  at: 'ready';
  link: string;
  copied: boolean;
  problem: boolean;
  unkept: boolean;
  /** The copy carries the messages. */
  whole: boolean;
  /** They were meant to, and did not fit. */
  left: boolean;
}

type State =
  | { at: 'closed' | 'checking' | 'ask' | 'making' | 'erased' }
  | Ready
  | { at: 'failed'; why: 'full' | 'refused' | 'offline' };

const address = (link: string) => `${location.origin}${location.pathname}#${link}`;

export function OtherDevice({
  t,
  recap,
  arrived,
  arrivedWhole = false,
}: {
  t: Dictionary;
  recap: Shared;
  /** The link this recap came by, when it did. */
  arrived?: string | undefined;
  /** Whether that link carries the messages. */
  arrivedWhole?: boolean;
}) {
  const [state, setState] = useState<State>({ at: 'closed' });
  const words = t.other;
  // The messages this recap was counted from, where this device has them.
  const [kept, setKept] = useState<Kept | null>(null);
  const [include, setInclude] = useState(true);
  const [login, setLogin] = useState<string>();
  const show = (link: string, unkept: boolean, whole: boolean, left = false) => {
    setState({ at: 'ready', link, copied: false, problem: false, unkept, whole, left });
  };
  const lookUp = () => keptFor(recap.friend, recap.stats.firstMessage?.timestamp ?? null);

  const open = async () => {
    // A copy already made of this very count is shown again rather than made twice.
    const entry = savedCopy(recap);
    const online = entry?.online;
    // What a log out left of a link can delete the copy, and is not one to show.
    const made =
      online && online.of === entry.savedAt && isLink(`#${online.link}`) ? online.link : undefined;
    const known = made ?? arrived;
    setState({ at: 'checking' });
    setLogin(keptLogin()?.key);
    const found = await lookUp();
    setKept(found);
    // It may have been deleted from the other device.
    if (!known || (await stillOnline(known)) === 'gone') setState({ at: 'ask' });
    else show(known, !made, made ? entry?.online?.whole === true : arrivedWhole);
  };

  const make = async () => {
    setState({ at: 'making' });
    const entry = savedCopy(recap);
    // One copy for each chat. The earlier one goes first, or its link would be lost.
    if (entry?.online) {
      if (!(await takeOffline(entry.online.link))) {
        setState({ at: 'failed', why: 'offline' });
        return;
      }
      setOnline(entry, undefined);
    }
    const carried = include && kept ? kept : undefined;
    const sent = await putOnline(recap, carried);
    if (!sent.ok) {
      setState({ at: 'failed', why: sent.why });
      return;
    }
    const { link, erase, withMessages: whole } = sent;
    // Logged out while it was going up: a link that opens the chat must not be left here.
    if (whole && keptLogin()?.key !== login) {
      await takeOffline(link);
      setState({ at: 'closed' });
      return;
    }
    const online = entry && { link, of: entry.savedAt, whole, ...(whole && { erase }) };
    const noted = entry ? setOnline(entry, online) : false;
    show(link, !noted, whole, carried !== undefined && !whole);
  };

  const erase = async (ready: Ready) => {
    if (!(await takeOffline(ready.link))) {
      setState({ ...ready, copied: false, problem: true });
      return;
    }
    const entry = savedCopy(recap);
    if (entry?.online && copyOf(entry.online.link) === copyOf(ready.link)) {
      setOnline(entry, undefined);
    }
    setState({ at: 'erased' });
  };

  if (state.at === 'closed' || state.at === 'checking') {
    return (
      <button
        type="button"
        className="button secondary"
        disabled={state.at === 'checking'}
        onClick={() => {
          void open();
        }}
      >
        {words.button}
      </button>
    );
  }
  return (
    <section className="panel other">
      <h2>{words.button}</h2>
      {state.at === 'ready' ? (
        <>
          <p>{words.ready}</p>
          <input
            readOnly
            aria-label={words.field}
            value={address(state.link)}
            onFocus={(event) => {
              event.target.select();
            }}
          />
          <div className="stack">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                // Where copying is refused, the field above can still be copied by hand.
                void navigator.clipboard.writeText(address(state.link)).then(
                  () => {
                    setState({ ...state, copied: true });
                  },
                  () => {},
                );
              }}
            >
              {state.copied ? words.copied : words.copy}
            </button>
            {'share' in navigator && (
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  // Closing the share sheet is not a fault.
                  void navigator.share({ url: address(state.link) }).catch(() => {});
                }}
              >
                {words.send}
              </button>
            )}
          </div>
          <p className="hint">{words.hint}</p>
          {state.whole && <p className="hint">{words.keepPrivate}</p>}
          {state.whole && !state.unkept && <p className="hint">{words.keptOnline}</p>}
          {state.left && <p className="hint">{words.without}</p>}
          {state.unkept && <p className="hint">{words.unkept}</p>}
          {state.problem && (
            <p className="trouble" role="alert">
              {words.eraseFailed}
            </p>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              void erase(state);
            }}
          >
            {words.erase}
          </button>
        </>
      ) : state.at === 'erased' ? (
        <p role="status">{words.erased}</p>
      ) : (
        <>
          <p>{kept && include ? words.noteWithMessages : words.note}</p>
          {kept && (
            <label className="choice">
              <input
                type="checkbox"
                checked={include}
                disabled={state.at === 'making'}
                onChange={(event) => {
                  setInclude(event.target.checked);
                }}
              />
              <span>{words.include}</span>
            </label>
          )}
          {state.at === 'failed' && (
            <p className="trouble" role="alert">
              {words[state.why]}
            </p>
          )}
          <button
            type="button"
            className="button primary"
            disabled={state.at === 'making'}
            onClick={() => {
              void make();
            }}
          >
            {state.at === 'making' ? words.making : words.make}
          </button>
        </>
      )}
    </section>
  );
}
