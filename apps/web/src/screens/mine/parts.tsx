import { useEffect, useState, type ReactNode } from 'react';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { Failure } from '../../telegram/gateway.ts';
import { useFocusOnMount } from '../useFocusOnMount.ts';

/** What went wrong last, shown until the next attempt. */
export interface Problem {
  failure: Failure;
  code: string;
  /** When Telegram's wait ends, 0 when there is none. */
  until: number;
  /** Set when the chosen chat turned out to have nothing from the year. */
  emptyChat?: string;
}

/** Seconds left until `until`, counting down on screen. 0 once it has passed. */
export function useSecondsLeft(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 250);
    return () => {
      clearInterval(timer);
    };
  }, [until]);
  return Math.max(0, Math.ceil((until - now) / 1000));
}

export function waitText(t: Dictionary, seconds: number): string {
  if (seconds >= 3600) return t.duration.hours(String(Math.ceil(seconds / 3600)));
  if (seconds >= 120) return t.duration.minutes(String(Math.ceil(seconds / 60)));
  return t.duration.seconds(String(seconds));
}

export function Trouble({ t, problem }: { t: Dictionary; problem: Problem }) {
  const left = useSecondsLeft(problem.until);
  let text: string;
  if (problem.emptyChat !== undefined) text = t.mine.picker.noMessages(problem.emptyChat);
  else if (problem.failure === 'flood' && problem.until > 0) {
    if (left === 0) return null;
    text = t.mine.floodWait(waitText(t, left));
  } else if (problem.failure === 'unknown' && problem.code) text = t.mine.errorCode(problem.code);
  else text = t.mine.failure[problem.failure];
  return (
    <p className="trouble" role="alert">
      {text}
    </p>
  );
}

/** One screen of the flow. Give it a key per step, so the heading takes focus each time. */
export function Frame({
  t,
  title,
  children,
}: {
  t: Dictionary;
  title: string;
  children: ReactNode;
}) {
  const heading = useFocusOnMount<HTMLHeadingElement>();
  return (
    <main className="page">
      <h1 ref={heading} tabIndex={-1}>
        {title}
      </h1>
      {children}
      <p className="notice">{t.notice}</p>
    </main>
  );
}
