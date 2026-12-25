import type { Dictionary } from '../i18n/dictionary.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

export function End({
  t,
  demo,
  stuck,
  onAgain,
  onHome,
}: {
  t: Dictionary;
  demo: boolean;
  /** A log out that failed, which this screen must not paper over. */
  stuck: boolean;
  onAgain: () => void;
  onHome: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const text = demo ? t.end : t.endMine;
  // The second point says the login was ended, which is only true if it was.
  const points = !demo && stuck ? text.points.filter((_, i) => i !== 1) : text.points;
  return (
    <main className="page">
      {demo && <span className="badge">{t.story.demoBadge}</span>}
      <img className="hero" src={heroImage} alt="" width={1080} height={520} />
      <h1 ref={heading} tabIndex={-1}>
        {text.title}
      </h1>
      {!demo && stuck && (
        <p className="trouble" role="alert">
          {t.mine.logoutFailed}
        </p>
      )}
      <section className="panel">
        <h2>{text.lead}</h2>
        <ul>
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>
      <div className="stack">
        {/* A real recap is gone by now, so there is nothing to watch again. */}
        {demo && (
          <button type="button" className="button primary" onClick={onAgain}>
            {t.end.again}
          </button>
        )}
        <button type="button" className="button secondary" onClick={onHome}>
          {t.end.home}
        </button>
      </div>
    </main>
  );
}
