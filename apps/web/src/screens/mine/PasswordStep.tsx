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
  /** End of a wait Telegram asked for, 0 when there is none. */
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
            // Not a one-time code. Browsers ignore "off" on a password box, and a password
            // saved here would be offered to every page on the same address. Chromium does
            // not offer to save a box marked this way (see its form_data_parser.cc).
            // Shown, it is an ordinary box, where "off" is what browsers respect.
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
