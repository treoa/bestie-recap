import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createCardContext, type NameChoice } from '../cards/context.ts';
import { describeCard, renderCard } from '../cards/index.ts';
import { HEIGHT, WIDTH } from '../cards/svg.ts';
import type { Recap } from '../demo.ts';
import type { Dictionary } from '../i18n/dictionary.ts';
import { canShareFile, pngFile, shareOrDownload, svgDataUrl, svgToPng } from '../share/image.ts';
import { NameDialog } from './NameDialog.tsx';
import { useFocusOnMount } from './useFocusOnMount.ts';

/** A horizontal move this long is a swipe; anything under the tap limit is a tap. */
const SWIPE_PX = 40;
const TAP_PX = 10;

const ICONS = {
  close: 'M6 6l12 12M18 6L6 18',
  previous: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

export interface StoryProps {
  t: Dictionary;
  recap: Recap;
  index: number;
  choice: NameChoice;
  showWords: boolean;
  showAnswers: boolean;
  onShowAnswers: (show: boolean) => void;
  onIndex: (index: number) => void;
  onChoice: (choice: NameChoice) => void;
  onShowWords: (show: boolean) => void;
  onClose: () => void;
  onFinish: () => void;
}

export function Story(props: StoryProps) {
  const { t, recap, index, choice, showWords, showAnswers, onIndex, onClose, onFinish } = props;
  const region = useFocusOnMount<HTMLElement>();
  const gesture = useRef<{ id: number; x: number; y: number } | null>(null);
  const [naming, setNaming] = useState(false);
  const [ready, setReady] = useState<{ svg: string; file: File } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Asked once with a stand-in, so the button's label does not flicker between cards.
  const [sharing] = useState(() => canShareFile(pngFile(new Blob(['probe']), 'probe.png')));

  const id = recap.cards[index];
  const wordPage = id === 'topWord' || id === 'words' || id === 'stretch';
  const context = useMemo(
    () =>
      createCardContext({
        stats: recap.stats,
        me: recap.me,
        friend: recap.friend,
        choice,
        t,
        demo: recap.demo,
        showWords,
        showAnswers,
      }),
    [recap, choice, t, showWords, showAnswers],
  );
  const svg = useMemo(() => (id ? renderCard(id, context) : null), [id, context]);
  const alt = useMemo(() => (id ? describeCard(id, context) : ''), [id, context]);

  // The PNG is made as soon as a card shows, so that sharing can start within the tap.
  // It is kept with the SVG it came from: after a name or word change the old file no
  // longer matches and cannot be sent.
  useEffect(() => {
    if (!svg || !id) return;
    let stale = false;
    const year = recap.stats.period.from.slice(0, 4);
    const name = recap.demo ? 'bestie-recap-demo' : 'bestie-recap';
    svgToPng(svg).then(
      (blob) => {
        if (stale) return;
        setReady({ svg, file: pngFile(blob, `${name}-${year}-${id}.png`) });
        setFailed(null);
      },
      () => {
        if (!stale) setFailed(svg);
      },
    );
    return () => {
      stale = true;
    };
  }, [svg, id, recap, attempt]);

  const file = ready && ready.svg === svg ? ready.file : null;
  const broken = svg !== null && failed === svg;

  const next = () => {
    if (index < recap.cards.length - 1) onIndex(index + 1);
    else onFinish();
  };
  const previous = () => {
    if (index > 0) onIndex(index - 1);
  };

  useEffect(() => {
    if (naming) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === 'ArrowRight') next();
      else if (event.key === 'ArrowLeft') previous();
      else if (event.key === 'Escape') onClose();
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  });

  // Taps and swipes are both read from pointer events, so one gesture cannot also
  // fire a click and move two cards.
  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = gesture.current;
    gesture.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next();
      else previous();
    } else if (Math.abs(dx) < TAP_PX && Math.abs(dy) < TAP_PX) {
      // As in other story viewers: the left third goes back, the rest goes on.
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX - box.left < box.width / 3) previous();
      else next();
    }
  };

  const total = recap.cards.length;

  return (
    <main className="story" ref={region} tabIndex={-1} aria-label={t.story.label}>
      <header className="story-top">
        <div
          className="progress"
          role="progressbar"
          aria-label={t.story.label}
          aria-valuemin={1}
          aria-valuemax={total}
          aria-valuenow={index + 1}
          aria-valuetext={t.story.position(index + 1, total)}
        >
          {recap.cards.map((card, i) => (
            <span key={card} className={i <= index ? 'done' : undefined} />
          ))}
        </div>
        <div className="story-bar">
          {recap.demo && <span className="badge">{t.story.demoBadge}</span>}
          <button
            type="button"
            className="chip"
            title={t.story.nameHint}
            onClick={() => {
              setNaming(true);
            }}
          >
            {t.story.name}
          </button>
          <button type="button" className="chip round" aria-label={t.story.close} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      </header>

      <div
        className="stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          gesture.current = null;
        }}
      >
        {svg ? (
          <img
            key={id}
            className="card"
            src={svgDataUrl(svg)}
            alt={alt}
            width={WIDTH}
            height={HEIGHT}
            draggable={false}
          />
        ) : (
          <p>{t.story.empty}</p>
        )}
      </div>

      <footer className="story-bottom">
        {wordPage && (
          // A button the size of the others: as a small tick box it was missed, and the
          // covered words read as a fault.
          <button
            type="button"
            className={`button words ${context.showWords ? 'secondary' : 'primary'}`}
            onClick={() => {
              props.onShowWords(!showWords);
            }}
          >
            {context.showWords ? t.story.hideWords : t.story.showWords}
          </button>
        )}
        {id === 'quiz' && (
          <label className="choice reveal">
            <input
              type="checkbox"
              checked={showAnswers}
              onChange={(event) => {
                props.onShowAnswers(event.target.checked);
              }}
            />
            <span>{t.story.showAnswers}</span>
          </label>
        )}
        {wordPage && context.wordHeld && (
          <p className="hint" role="status">
            {t.story.wordHeld}
          </p>
        )}
        {broken && (
          <p className="error" role="alert">
            {t.story.exportError}
          </p>
        )}
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            aria-label={t.story.previous}
            disabled={index === 0}
            onClick={previous}
          >
            <Icon name="previous" />
          </button>
          <button
            type="button"
            className="button primary share"
            disabled={!file && !broken}
            onClick={() => {
              if (file) {
                void shareOrDownload(file);
                return;
              }
              setFailed(null);
              setAttempt((count) => count + 1);
            }}
          >
            {sharing ? t.story.share : t.story.save}
          </button>
          <button type="button" className="button secondary" aria-label={t.story.next} onClick={next}>
            <Icon name="next" />
          </button>
        </div>
        <p className="visually-hidden" aria-live="polite">
          {t.story.position(index + 1, total)}
        </p>
      </footer>

      {naming && (
        <NameDialog
          t={t}
          friend={recap.friend}
          demo={recap.demo}
          choice={choice}
          onChange={props.onChoice}
          onClose={() => {
            setNaming(false);
          }}
        />
      )}
    </main>
  );
}
