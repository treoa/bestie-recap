import { useEffect, useRef } from 'react';
import type { NameChoice, NameMode } from '../cards/context.ts';
import type { Dictionary } from '../i18n/dictionary.ts';

export function NameDialog({
  t,
  friend,
  demo,
  choice,
  onChange,
  onClose,
}: {
  t: Dictionary;
  friend: string;
  demo: boolean;
  choice: NameChoice;
  onChange: (choice: NameChoice) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // A plain button rather than <form method="dialog">: the CSP forbids form actions.
  const done = () => ref.current?.close();

  const option = (mode: NameMode, label: string) => (
    <label className="choice">
      <input
        type="radio"
        name="friend-name"
        checked={choice.mode === mode}
        onChange={() => {
          onChange({ ...choice, mode });
        }}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="name-title" onClose={onClose}>
      {demo && <span className="badge">{t.story.demoBadge}</span>}
      <h2 id="name-title">{t.nameDialog.title}</h2>
      {option('real', t.nameDialog.real(friend))}
      {option('nickname', t.nameDialog.nickname)}
      <label className="field">
        <span>{t.nameDialog.nicknameField}</span>
        <input
          type="text"
          value={choice.nickname}
          maxLength={40}
          autoComplete="off"
          placeholder={t.nameDialog.nicknamePlaceholder}
          onChange={(event) => {
            // Typing a nickname is choosing to use it.
            onChange({ mode: 'nickname', nickname: event.target.value });
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') done();
          }}
        />
      </label>
      {option('hidden', t.nameDialog.hide)}
      <button type="button" className="button primary" onClick={done}>
        {t.nameDialog.done}
      </button>
    </dialog>
  );
}
