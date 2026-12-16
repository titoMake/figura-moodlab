import type { ReactElement } from 'react';
import { assertOneOf } from '../lib/guards';

export type IconName =
  | 'plus'
  | 'folder'
  | 'upload'
  | 'download'
  | 'play'
  | 'search'
  | 'moon'
  | 'sun'
  | 'terminal'
  | 'clock'
  | 'loop'
  | 'chevron-right'
  | 'check'
  | 'info'
  | 'cube'
  | 'bolt'
  | 'alert'
  | 'copy'
  | 'timeline'
  | 'pause'
  | 'trash'
  | 'undo'
  | 'redo';

const PATHS: Record<IconName, ReactElement> = {
  plus: <path d="M8 3v10M3 8h10" />,
  folder: <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.7l1.4 1.8h4.9A1.5 1.5 0 0 1 14 6.3v6.2A1.5 1.5 0 0 1 12.5 14h-9A1.5 1.5 0 0 1 2 12.5z" />,
  upload: <path d="M8 11V3M5 6l3-3 3 3M3 13h10" />,
  download: <path d="M8 3v8M5 8l3 3 3-3M3 13h10" />,
  play: <path d="M5 3.5v9l7-4.5z" />,
  search: (
    <>
      <circle cx="7" cy="7" r="4" />
      <path d="M10.2 10.2L13.5 13.5" />
    </>
  ),
  moon: <path d="M13 9.6A5.6 5.6 0 0 1 6.4 3 5.1 5.1 0 1 0 13 9.6z" />,
  sun: (
    <>
      <circle cx="8" cy="8" r="3" />
      <path d="M8 1.5v1.8M8 12.7v1.8M1.5 8h1.8M12.7 8h1.8M3.4 3.4l1.3 1.3M11.3 11.3l1.3 1.3M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3" />
    </>
  ),
  terminal: (
    <>
      <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
      <path d="M5 7l2 1.8L5 10.6M8.6 10.6h2.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="8" cy="8" r="5.5" />
      <path d="M8 5v3.2l2.3 1.4" />
    </>
  ),
  loop: (
    <>
      <path d="M4.2 6.2A4 4 0 0 1 11.8 6M11.8 9.8A4 4 0 0 1 4.2 10" />
      <path d="M11.8 2.8V6H8.6M4.2 13.2V10h3.2" />
    </>
  ),
  'chevron-right': <path d="M6 4l4 4-4 4" />,
  check: <path d="M3.5 8.6l2.8 2.7 6.2-6.6" />,
  info: (
    <>
      <circle cx="8" cy="8" r="5.8" />
      <path d="M8 7.2v3.6M8 4.9v.6" />
    </>
  ),
  cube: (
    <>
      <path d="M8 2.2l5 2.7v5.9l-5 2.7-5-2.7V4.9z" />
      <path d="M3.2 5.1L8 7.7l4.8-2.6M8 7.7V13.2" />
    </>
  ),
  bolt: <path d="M9.2 2L4.5 8.8h3.1L7 14l5-7H8.7z" />,
  alert: (
    <>
      <path d="M8 2.6l5.6 10H2.4z" />
      <path d="M8 6.4v3M8 11.1v.5" />
    </>
  ),
  copy: (
    <>
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.3" />
      <path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
    </>
  ),
  timeline: (
    <>
      <path d="M2 8h12" />
      <path d="M4 5.6V8M7.2 6.8v2.4M10.4 4.8v6.4M13 6.8v2.4" />
    </>
  ),
  pause: <path d="M5.5 3.5v9M10.5 3.5v9" />,
  trash: (
    <>
      <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8h5.8l.6-8M6.8 7v3.2M9.2 7v3.2" />
    </>
  ),
  undo: (
    <>
      <path d="M3 6.5h6.2a3.3 3.3 0 0 1 0 6.6H6.5" />
      <path d="M5.6 4.2 3 6.5l2.6 2.3" />
    </>
  ),
  redo: (
    <>
      <path d="M13 6.5H6.8a3.3 3.3 0 0 0 0 6.6h2.7" />
      <path d="M10.4 4.2 13 6.5l-2.6 2.3" />
    </>
  ),
};

export interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

/** Zweckgebautes 16px-Linien-Icon-Set (stroke: currentColor). */
export function Icon({ name, size = 16, className }: IconProps) {
  assertOneOf('Icon name', name, Object.keys(PATHS) as IconName[]);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
