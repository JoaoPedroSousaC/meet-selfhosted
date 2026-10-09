import type { JSX } from 'react';
import { useParticipants } from '@livekit/components-react';
import { PANEL, PANEL_CLOSE, PANEL_HEADER } from './Chat';
import { ConnectionIndicator } from './ConnectionIndicator';
import { CloseIcon, MicOffIcon } from './icons';
import { initials } from './names';
import { SpeakingIndicator } from './SpeakingIndicator';
import { cameraPinKey } from './pinning';

type Props = {
  open: boolean;
  onClose: () => void;
  pinned: string | null;
  onPin: (identity: string | null) => void;
};

export function PeoplePanel({ open, onClose, pinned, onPin }: Props): JSX.Element | null {
  const people = useParticipants();

  if (!open) return null;

  return (
    <aside className={PANEL}>
      <header className={PANEL_HEADER}>
        <h2 className="text-base font-medium">
          Pessoas <span className="font-normal text-[#9aa0a6]">· {people.length}</span>
        </h2>
        <button type="button" aria-label="Fechar pessoas" onClick={onClose} className={PANEL_CLOSE}>
          <CloseIcon />
        </button>
      </header>

      <ul className="scroll-slim flex-1 overflow-y-auto pb-3 text-sm">
        {people.map((p) => {
          const name = p.name || p.identity;
          const isPinned = pinned === cameraPinKey(p.identity);

          return (
            <li key={p.identity} className="flex items-center gap-3 py-1 pr-3 pl-5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#5f6368] text-sm"
              >
                {initials(name)}
              </span>

              <span className="min-w-0 flex-1 truncate">
                {name}
                {p.isLocal && (
                  <>
                    {' '}
                    <span className="text-xs text-[#9aa0a6]">(você)</span>
                  </>
                )}
              </span>

              {p.isMicrophoneEnabled && <SpeakingIndicator participant={p} name={name} />}

              <ConnectionIndicator participant={p} name={name} always />

              {!p.isMicrophoneEnabled && (
                <span
                  role="img"
                  aria-label={`${name} está com o microfone mudo`}
                  className="text-[#9aa0a6]"
                >
                  <MicOffIcon className="h-4 w-4" />
                </span>
              )}

              <button
                type="button"
                aria-label={isPinned ? `Desafixar ${name}` : `Fixar ${name}`}
                onClick={() => onPin(isPinned ? null : cameraPinKey(p.identity))}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ab4f8] ${
                  isPinned
                    ? 'bg-[#8ab4f8] text-[#202124]'
                    : 'text-[#9aa0a6] hover:bg-[#3c4043] hover:text-[#e8eaed]'
                }`}
              >
                <PinIcon />
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function PinIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        d="M16 9V4h1a1 1 0 000-2H7a1 1 0 000 2h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z"
        fill="currentColor"
      />
    </svg>
  );
}
