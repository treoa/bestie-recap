import type { Dictionary } from '../i18n/dictionary.ts';
import { keepsMessages } from '../messages.ts';
import { listSaved } from '../saved.ts';
import { sharing } from '../share/numbers.ts';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

export function Intro({
  t,
  warning,
  status,
  loggedInAs,
  onLogOut,
  onDemo,
  onMakeMine,
  onSaved,
}: {
  t: Dictionary;
  warning: string | null;
  status: string | null;
  /** Whose login is kept on this device, null when none is. */
  loggedInAs: string | null;
  onLogOut: () => void;
  onDemo: () => void;
  onMakeMine: () => void;
  onSaved: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const { chat, chatLinked, noServer, totals, logout, saved, messages } = t.intro.privacy;
  const kept = listSaved().length;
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
        {kept > 0 && (
          <button type="button" className="button secondary" onClick={onSaved}>
            {t.intro.myRecaps(kept)}
          </button>
        )}
      </div>
      {loggedInAs !== null && (
        <p className="hint">
          {t.intro.loggedInAs(loggedInAs)}{' '}
          <button type="button" className="link" onClick={onLogOut}>
            {t.mine.logOut}
          </button>
        </p>
      )}
      <section className="panel" aria-labelledby="privacy-title">
        <h2 id="privacy-title">{t.intro.privacyTitle}</h2>
        <ul>
          {[
            // A link can carry messages only where the build both keeps them and makes links.
            keepsMessages && sharing ? chatLinked : chat,
            sharing ? totals : noServer,
            logout,
            saved,
            ...(keepsMessages ? [messages] : []),
          ].map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>
      <p className="notice">{t.notice}</p>
    </main>
  );
}
