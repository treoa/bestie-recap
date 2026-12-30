import { useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import { useSecondsLeft } from './parts.tsx';

export function PasswordStep({
  t,
  hint,
  busy,
  waitUntil,
  onSubmit,
}: {
  t: Dictionary;
  hint: string | null;
  busy: boolean;
  /** When a flood wait ends, or 0. */
  waitUntil: number;
  onSubmit: (password: string) => void;
}) {
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const held = useSecondsLeft(waitUntil) > 0;
  const ready = password.length > 0 && !busy && !held;

  return (
    <>
      <p className="lead">{t.mine.password.lead}</p>
      {hint && <p className="hint">{t.mine.password.hint(hint)}</p>}
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit(password);
        }}
      >
        <label>
          {t.mine.password.field}
          <input
            type={shown ? 'text' : 'password'}
            // This isn't a one-time code. Browsers ignore autocomplete="off" on password fields,
            // and a saved password would be offered to every page on this origin. Chromium doesn't
            // offer to save a field marked like this (see form_data_parser.cc). When shown as text
            // it's a normal field, where "off" works.
            autoComplete={shown ? 'off' : 'one-time-code'}
            autoCapitalize="off"
            spellCheck={false}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={shown}
            onChange={(event) => {
              setShown(event.target.checked);
            }}
          />
          <span>{t.mine.password.show}</span>
        </label>
        <button type="submit" className="button primary" disabled={!ready}>
          {busy ? t.mine.working : t.mine.password.submit}
        </button>
      </form>
    </>
  );
}
