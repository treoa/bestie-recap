import type { Dictionary } from '../i18n/dictionary.ts';
import { sharing } from '../share/numbers.ts';

/** What happened with a new count: where it's saved and what was sent. */
export function Notices({
  t,
  saved,
  messages = false,
}: {
  t: Dictionary;
  saved: boolean;
  /** Whether the messages are stored too. */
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
