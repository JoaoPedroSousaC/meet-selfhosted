import type { JSX } from 'react';

/**
 * Os ícones da chamada, num lugar só: a barra do celular, a do navegador e os
 * painéis usam os mesmos desenhos, e cópias espalhadas acabavam divergindo.
 * Todos são decorativos — o nome acessível fica no botão.
 */
type IconProps = { className?: string };

function Icon({ d, className = 'h-5 w-5' }: IconProps & { d: string }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d={d} fill="currentColor" />
    </svg>
  );
}

export const MicIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M12 14a3 3 0 003-3V5a3 3 0 00-6 0v6a3 3 0 003 3zm5-3a5 5 0 01-10 0H5a7 7 0 006 6.92V21h2v-3.08A7 7 0 0019 11h-2z"
  />
);

export const MicOffIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M15 11V5a3 3 0 00-5.9-.7L15 10.2V11zM4.3 3L3 4.3l6 6V11a3 3 0 004.6 2.5l1.4 1.4A5 5 0 017 11H5a7 7 0 006 6.9V21h2v-3.1a7 7 0 003-1.2l3.7 3.6 1.3-1.3L4.3 3z"
  />
);

export const CameraIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M17 10.5V7a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h12a1 1 0 001-1v-3.5l4 4v-11l-4 4z"
  />
);

export const CameraOffIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M4.3 3L3 4.3 4.7 6H4a1 1 0 00-1 1v10a1 1 0 001 1h12c.2 0 .4 0 .6-.1l3.1 3.1 1.3-1.3L4.3 3zM17 10.5V7a1 1 0 00-1-1h-5.2l10.2 10.2v-9.7l-4 4z"
  />
);

export const FlipCameraIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M16 7h-1l-1-1h-4L9 7H8c-1.1 0-2 .9-2 2v6c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm-4 7c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zM8.57.51l4.48 4.48V2.04c4.72.47 8.48 4.23 8.95 8.95h2C23.34 4.02 16.66-1.53 8.57.51zm2.38 21.45c-4.72-.47-8.48-4.23-8.95-8.95H0c.66 6.97 7.34 12.52 15.43 10.48l-4.48-4.48v2.95z"
  />
);

export const SpeakerIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 00-2.5-4v8a4.5 4.5 0 002.5-4zM14 3.2v2.1a6.8 6.8 0 010 13.4v2.1a8.8 8.8 0 000-17.6z"
  />
);

export const ChatIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z" />
);

export const PeopleIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
  />
);

export const HangUpIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85a.98.98 0 01-.7.28c-.28 0-.53-.11-.71-.29L.29 13.08a.98.98 0 01-.29-.7c0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48a.98.98 0 01-.71.29c-.27 0-.52-.11-.7-.28a11.27 11.27 0 00-2.67-1.85.996.996 0 01-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z"
  />
);

export const MoreIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M12 8a2 2 0 100-4 2 2 0 000 4zm0 2a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4z"
  />
);

export const LayoutIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M3 3h8v8H3V3zm10 0h8v8h-8V3zM3 13h8v8H3v-8zm10 0h8v8h-8v-8z" />
);

export const ScreenIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M20 4H4a2 2 0 00-2 2v10a2 2 0 002 2h5v2h6v-2h5a2 2 0 002-2V6a2 2 0 00-2-2zm0 12H4V6h16v10z"
  />
);

export const FullscreenIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
);

export const FullscreenExitIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
);

export const CheckIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" />
);

export const CloseIcon = (p: IconProps): JSX.Element => (
  <Icon
    {...p}
    d="M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"
  />
);

export const ChevronUpIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M7.4 15.4L12 10.8l4.6 4.6L18 14l-6-6-6 6z" />
);

export const ChevronRightIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M10 6L8.6 7.4l4.6 4.6-4.6 4.6L10 18l6-6z" />
);

export const BackIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20v-2z" />
);

export const SendIcon = (p: IconProps): JSX.Element => (
  <Icon {...p} d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
);
