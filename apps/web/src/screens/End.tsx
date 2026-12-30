import type { Dictionary } from '../i18n/dictionary.ts';
import type { Shared } from '../share/check.ts';
import { sharing } from '../share/numbers.ts';
import { OtherDevice } from './OtherDevice.tsx';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

/** Where the story was opened from, which decides what can be said and done after it. */
export type Source = 'demo' | 'login' | 'file' | 'saved' | 'link';

export function End({
  t,
  source,
  recap,
  link,
  stuck,
  saved,
  messagesKept,
  linkWhole,
  loggedIn,
  kept,
  loggingOut,
  onLogOut,
  onAgain,
  onBack,
  onHome,
}: {
  t: Dictionary;
  source: Source;
  /** The recap just watched, when it is of a real chat. */
  recap: Shared | null;
  /** The link it came by, when it did. */
  link?: string | undefined;
  /** A log out that failed, which this screen must not paper over. */
  stuck: boolean;
  /** Whether the browser took the recap. */
  saved: boolean;
  /** Whether the messages it was counted from are on the device too. */
  messagesKept: boolean;
  /** Whether the link it came by carries the messages. */
  linkWhole: boolean;
  /** The login is still open: it may have been ended behind the story. */
  loggedIn: boolean;
  /** Whether that login stays on the device when you leave. */
  kept: boolean;
  loggingOut: boolean;
  onLogOut: () => void;
  onAgain: () => void;
  /** To where the story was opened from. */
  onBack: () => void;
  onHome: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const demo = source === 'demo';
  const live = source === 'login' && loggedIn;
  const { title, lead, points: mine, images } = t.endMine;
  // Said of the login as it is now. A log out that failed has its own warning above.
  const login = live
    ? kept
      ? mine.kept
      : mine.stillIn
    : loggingOut
      ? t.mine.loggingOut
      : stuck
        ? null
        : t.mine.stopped.loggedOut;
  const points = demo
    ? t.end.points
    : source === 'saved'
      ? [mine.reopened, images]
      : source === 'link'
        ? [mine.linked, saved ? mine.saved : mine.notKept, images]
        : [
          messagesKept && live ? mine.countedKept : mine.counted,
          saved ? mine.saved : t.kept.notSaved,
          source === 'file' ? mine.fileRead : login,
          sharing ? mine.sent : null,
          images,
          ].filter((point) => point !== null);
  return (
    <main className="page">
      {demo && <span className="badge">{t.story.demoBadge}</span>}
      <img className="hero" src={heroImage} alt="" width={1080} height={520} />
      <h1 ref={heading} tabIndex={-1}>
        {demo ? t.end.title : title}
      </h1>
      {!demo && stuck && (
        <p className="trouble" role="alert">
          {t.mine.logoutFailed}
        </p>
      )}
      <section className="panel">
        <h2>{demo ? t.end.lead : lead}</h2>
        <ul>
          {points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </section>
      <div className="stack">
        <button type="button" className="button primary" onClick={onAgain}>
          {t.end.again}
        </button>
        {/* A linked recap that was not saved has no list to go back to. */}
        {source !== 'demo' && (source !== 'login' || live) && (source !== 'link' || saved) && (
          <button type="button" className="button secondary" onClick={onBack}>
            {t.endMine.back[source]}
          </button>
        )}
        {/* Only a copy of the site with a server behind it can offer this. */}
        {sharing && !demo && recap && <OtherDevice t={t} recap={recap} arrived={link} arrivedWhole={linkWhole} />}
        <button type="button" className="button secondary" onClick={onHome}>
          {t.end.home}
        </button>
        {live && (
          <button type="button" className="link" onClick={onLogOut}>
            {t.mine.logOut}
          </button>
        )}
      </div>
    </main>
  );
}
