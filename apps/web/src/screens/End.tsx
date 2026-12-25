import type { Dictionary } from '../i18n/dictionary.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

export function End({
  t,
  onAgain,
  onHome,
}: {
  t: Dictionary;
  onAgain: () => void;
  onHome: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <main className="page">
      <span className="badge">{t.story.demoBadge}</span>
      <img className="hero" src={heroImage} alt="" width={1080} height={520} />
      <h1 ref={heading} tabIndex={-1}>
        {t.end.title}
      </h1>
      <section className="panel">
        <h2>{t.end.lead}</h2>
        <ul>
          {t.end.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>
      <div className="stack">
        <button type="button" className="button primary" onClick={onAgain}>
          {t.end.again}
        </button>
        <button type="button" className="button secondary" onClick={onHome}>
          {t.end.home}
        </button>
      </div>
    </main>
  );
}
