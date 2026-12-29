// Puts a locked copy of one recap online and shows the link to it. Only when asked: the
// first tap says what will happen, the second does it.

import { useState } from 'react';
import type { Dictionary } from '../i18n/dictionary.ts';
import { savedCopy, setOnline } from '../saved.ts';
import type { Shared } from '../share/check.ts';
import { fetchShared, putOnline, takeOffline } from '../share/link.ts';

type State =
  | { at: 'closed' | 'checking' | 'ask' | 'making' | 'erased' }
  | { at: 'ready'; link: string; copied: boolean; problem: boolean; unkept: boolean }
  | { at: 'failed'; why: 'full' | 'refused' | 'offline' };

const address = (link: string) => `${location.origin}${location.pathname}#${link}`;

export function OtherDevice({
  t,
  recap,
  arrived,
}: {
  t: Dictionary;
  recap: Shared;
  /** The link this recap came by, when it did. */
  arrived?: string | undefined;
}) {
  const [state, setState] = useState<State>({ at: 'closed' });
  const words = t.other;
  const show = (link: string, unkept = false) => {
    setState({ at: 'ready', link, copied: false, problem: false, unkept });
  };

  const open = async () => {
    // A copy already made of this very count is shown again rather than made twice.
    const entry = savedCopy(recap);
    const made = entry?.online?.of === entry?.savedAt ? entry?.online?.link : undefined;
    const known = made ?? arrived;
    if (!known) {
      setState({ at: 'ask' });
      return;
    }
    setState({ at: 'checking' });
    const there = await fetchShared(known);
    // It may have been deleted from the other device.
    if (there.ok || there.why === 'offline') show(known, !made);
    else setState({ at: 'ask' });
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
    const sent = await putOnline(recap);
    if (!sent.ok) {
      setState({ at: 'failed', why: sent.why });
      return;
    }
    const noted = entry ? setOnline(entry, { link: sent.link, of: entry.savedAt }) : false;
    show(sent.link, !noted);
  };

  const erase = async (link: string, unkept: boolean) => {
    if (!(await takeOffline(link))) {
      setState({ at: 'ready', link, copied: false, problem: true, unkept });
      return;
    }
    const entry = savedCopy(recap);
    if (entry?.online?.link === link) setOnline(entry, undefined);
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
              void erase(state.link, state.unkept);
            }}
          >
            {words.erase}
          </button>
        </>
      ) : state.at === 'erased' ? (
        <p role="status">{words.erased}</p>
      ) : (
        <>
          <p>{words.note}</p>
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
