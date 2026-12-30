import type { Dictionary } from '../i18n/dictionary.ts';
import type { Shared } from '../share/check.ts';
import { sharing } from '../share/numbers.ts';
import { OtherDevice } from './OtherDevice.tsx';
import { heroImage } from './art.ts';
import { useFocusOnMount } from './useFocusOnMount.ts';

/** Where the story was opened from, which changes what the screen offers. */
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
  /** The recap just watched, if it's from a real chat. */
  recap: Shared | null;
  /** The link it was opened from, if any. */
  link?: string | undefined;
  /** A logout that failed; still warn about it here. */
  stuck: boolean;
  /** Whether the browser saved the recap. */
  saved: boolean;
  /** Whether its messages are stored on this device. */
  messagesKept: boolean;
  /** Whether the link includes messages. */
  linkWhole: boolean;
  /** Still logged in; the login may have been ended while the story was open. */
  loggedIn: boolean;
  /** Whether that login is kept after leaving. */
  kept: boolean;
  loggingOut: boolean;
  onLogOut: () => void;
  onAgain: () => void;
  /** Back to where the story was opened from. */
  onBack: () => void;
  onHome: () => void;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  const demo = source === 'demo';
  const live = source === 'login' && loggedIn;
  const { title, lead, points: mine, images } = t.endMine;
  // Describes the login as it is now. A failed logout has its own warning above.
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
        {/* A recap from a link that wasn't saved has no list to return to. */}
        {source !== 'demo' && (source !== 'login' || live) && (source !== 'link' || saved) && (
          <button type="button" className="button secondary" onClick={onBack}>
            {t.endMine.back[source]}
          </button>
        )}
        {/* Only builds with a server offer this. */}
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
