import { useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { SentCode } from '../../telegram/gateway.ts';
import { useSecondsLeft } from './parts.tsx';

export function CodeStep({
  t,
  sent,
  resendAt,
  busy,
  waitUntil,
  expired,
  onSubmit,
  onResend,
  onNewCode,
  onChangeNumber,
}: {
  t: Dictionary;
  sent: SentCode;
  resendAt: number;
  busy: boolean;
  /** End of a wait Telegram asked for, 0 when there is none. */
  waitUntil: number;
  expired: boolean;
  onSubmit: (code: string) => void;
  onResend: () => void;
  onNewCode: () => void;
  onChangeNumber: () => void;
}) {
  const [code, setCode] = useState('');
  const left = useSecondsLeft(resendAt);
  const held = useSecondsLeft(waitUntil) > 0;
  const ready = code.trim().length > 0 && !busy && !held;

  return (
    <>
      <p className="lead">{t.mine.code.sent[sent.route]}</p>
      <form
        className="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) onSubmit(code.trim());
        }}
      >
        <label>
          {t.mine.code.field}
          <input
            type="text"
            inputMode={sent.route === 'word' ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            autoCapitalize="off"
            spellCheck={false}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
        </label>
        <button type="submit" className="button primary" disabled={!ready}>
          {busy ? t.mine.working : t.mine.code.submit}
        </button>
      </form>
      {/* Only ever on a tap: a code that sends itself again would use up attempts. */}
      {expired ? (
        <button type="button" className="link" disabled={busy} onClick={onNewCode}>
          {t.mine.code.newCode}
        </button>
      ) : (
        sent.next && (
          <button type="button" className="link" disabled={busy || left > 0} onClick={onResend}>
            {left > 0
              ? t.mine.code.resendIn(String(left))
              : (t.mine.code.resend[sent.next] ?? t.mine.code.resend.other)}
          </button>
        )
      )}
      <button type="button" className="link" disabled={busy} onClick={onChangeNumber}>
        {t.mine.code.changeNumber}
      </button>
    </>
  );
}
