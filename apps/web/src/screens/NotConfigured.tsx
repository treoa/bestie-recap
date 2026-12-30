import type { Dictionary } from '../i18n/dictionary.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

/** Builds without API keys just say so, with no form or spinner. */
export function NotConfigured({
  t,
  onDemo,
  onBack,
}: {
  t: Dictionary;
  onDemo: () => void;
  onBack: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <main className="page">
      <img className="hero" src={heroImage} alt="" width={1080} height={470} />
      <h1 ref={heading} tabIndex={-1}>
        {t.mine.notSetUp.title}
      </h1>
      <p className="lead">{t.mine.notSetUp.body}</p>
      <div className="stack">
        <button type="button" className="button primary" onClick={onDemo}>
          {t.intro.tryDemo}
        </button>
        <button type="button" className="button secondary" onClick={onBack}>
          {t.mine.back}
        </button>
      </div>
      <p className="notice">{t.notice}</p>
    </main>
  );
}
