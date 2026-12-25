import type { Dictionary } from '../i18n/dictionary.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

export function Intro({
  t,
  warning,
  status,
  onDemo,
  onMakeMine,
}: {
  t: Dictionary;
  warning: string | null;
  status: string | null;
  onDemo: () => void;
  onMakeMine: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <main className="page">
      <img className="hero" src={heroImage} alt="" width={1080} height={520} />
      <p className="eyebrow">{t.intro.kicker}</p>
      <h1 ref={heading} tabIndex={-1}>
        {t.appName}
      </h1>
      <p className="lead">{t.intro.tagline}</p>
      {warning && (
        <p className="trouble" role="alert">
          {warning}
        </p>
      )}
      {status && (
        <p className="hint" role="status">
          {status}
        </p>
      )}
      <div className="stack">
        <button type="button" className="button primary" onClick={onDemo}>
          {t.intro.tryDemo}
        </button>
        <button type="button" className="button secondary" onClick={onMakeMine}>
          {t.intro.makeMine}
        </button>
      </div>
      <section className="panel" aria-labelledby="privacy-title">
        <h2 id="privacy-title">{t.intro.privacyTitle}</h2>
        <ul>
          {t.intro.privacy.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>
      <p className="notice">{t.notice}</p>
    </main>
  );
}
