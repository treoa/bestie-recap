import type { Dictionary } from '../i18n/dictionary.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

/** Says so plainly instead of pretending: no fields, no spinner. */
export function NotBuilt({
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
        {t.notBuilt.title}
      </h1>
      <p className="lead">{t.notBuilt.body}</p>
      <p>{t.notBuilt.warning}</p>
      <div className="stack">
        <button type="button" className="button primary" onClick={onDemo}>
          {t.notBuilt.tryDemo}
        </button>
        <button type="button" className="button secondary" onClick={onBack}>
          {t.notBuilt.back}
        </button>
      </div>
      <p className="notice">{t.notice}</p>
    </main>
  );
}
