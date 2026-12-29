import type { Dictionary } from '../i18n/dictionary.ts';
import { sharing } from '../share/numbers.ts';

/** What was just done with a fresh count: where it is kept, and what left the device. */
export function Notices({
  t,
  saved,
  messages = false,
}: {
  t: Dictionary;
  saved: boolean;
  /** Whether the messages read are kept on the device too. */
  messages?: boolean;
}) {
  return (
    <section className="panel">
      <p>{saved ? (messages ? t.kept.savedWithMessages : t.kept.saved) : t.kept.notSaved}</p>
      {sharing && (
        <>
          <p className="gap">{t.kept.sent}</p>
          <p className="hint">{t.kept.sentDetail}</p>
        </>
      )}
    </section>
  );
}
