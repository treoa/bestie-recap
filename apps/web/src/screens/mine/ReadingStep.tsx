import { useEffect, useState } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { Progress } from '../../telegram/read-year.ts';
import { useSecondsLeft, waitText } from './parts.tsx';

/** Silence this long with no pause announced is worth mentioning. */
const SLOW_AFTER_MS = 20_000;

/** Remounted by its key on every page read, which restarts the clock. */
function SlowNote({ t }: { t: Dictionary }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
    }, SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return slow ? <p className="hint">{t.mine.reading.slow}</p> : null;
}

function Pause({ t, until }: { t: Dictionary; until: number }) {
  const left = useSecondsLeft(until);
  return left > 0 ? (
    <p className="trouble" role="status">
      {t.mine.reading.paused(waitText(t, left))}
    </p>
  ) : (
    <SlowNote t={t} />
  );
}

export function ReadingStep({ t, progress }: { t: Dictionary; progress: Progress }) {
  const month = new Intl.DateTimeFormat(t.locale, { month: 'long' }).format(
    new Date(2026, progress.month - 1, 1),
  );
  return (
    <>
      {/* December fills first: the chat is read from the newest message back. */}
      <div className="months" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} className={progress.read > 0 && i + 1 >= progress.month ? 'done' : ''} />
        ))}
      </div>
      <p className="lead">{t.mine.reading.month(month)}</p>
      <p role="status">
        {t.mine.reading.count(progress.read, progress.read.toLocaleString(t.locale))}
      </p>
      {progress.pausedUntil ? (
        <Pause key={progress.pausedUntil} t={t} until={progress.pausedUntil} />
      ) : (
        <SlowNote key={progress.read} t={t} />
      )}
      <p className="hint">{t.mine.reading.keepOpen}</p>
    </>
  );
}
