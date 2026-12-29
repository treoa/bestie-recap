import { useMemo, useState } from 'react';
import type { CountryCode } from 'libphonenumber-js/min';
import type { Dictionary } from '../../i18n/dictionary.ts';
import { useSecondsLeft } from './parts.tsx';
import { fullNumber, guessCountry, listCountries } from './phone.ts';

export function PhoneStep({
  t,
  busy,
  waitUntil,
  onScan,
  onSubmit,
}: {
  t: Dictionary;
  busy: boolean;
  /** End of a wait Telegram asked for, 0 when there is none. */
  waitUntil: number;
  /** To the road with no number and no code. */
  onScan: () => void;
  onSubmit: (phone: string) => void;
}) {
  const countries = useMemo(() => listCountries(t.locale), [t]);
  const [country, setCountry] = useState(() =>
    guessCountry(navigator.languages, Intl.DateTimeFormat().resolvedOptions().timeZone),
  );
  const [typed, setTyped] = useState('');
  const phone = fullNumber(typed, country);
  const held = useSecondsLeft(waitUntil) > 0;
  const ready = phone !== null && !busy && !held;

  return (
    <>
      {!busy && (
        <button type="button" className="button secondary" disabled={held} onClick={onScan}>
          {t.mine.phone.useScan}
        </button>
      )}
      <p className="lead">{t.mine.phone.lead}</p>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit(phone);
        }}
      >
        <label>
          {t.mine.phone.country}
          <select
            value={country}
            autoComplete="country"
            onChange={(event) => {
              setCountry(event.target.value as CountryCode);
            }}
          >
            {countries.map(({ code, name, dial }) => (
              <option key={code} value={code}>
                {name} (+{dial})
              </option>
            ))}
          </select>
        </label>
        <label>
          {t.mine.phone.number}
          <input
            type="tel"
            autoComplete="tel"
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
          />
        </label>
        {phone && <p className="hint">{t.mine.phone.target(phone)}</p>}
        <button type="submit" className="button primary" disabled={!ready}>
          {busy ? t.mine.working : t.mine.phone.send}
        </button>
      </form>
      <p className="hint">{t.mine.phone.closeEarly}</p>
    </>
  );
}
