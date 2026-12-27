import type { ReactNode } from 'react';

interface Layer {
  readonly on: boolean;
  readonly onToggle: () => void;
}

const Icon = ({ children }: { readonly children: ReactNode }) => (
  <svg
    viewBox="0 0 24 24"
    width="23"
    height="23"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

/** What the sky shows: lines, names and the ground, each with its icon and its name. */
export function LayerButtons({
  lines,
  names,
  ground,
}: {
  readonly lines: Layer;
  readonly names: Layer;
  readonly ground: Layer;
}) {
  const button = (label: string, { on, onToggle }: Layer, icon: ReactNode) => (
    <button type="button" aria-pressed={on} onClick={onToggle}>
      <Icon>{icon}</Icon>
      {label}
    </button>
  );
  return (
    <div className="toggle-group" role="group" aria-label="Sky layers">
      {button(
        'Lines',
        lines,
        <>
          <path d="M4 17 9 6l7 7 5-9" />
          <g fill="currentColor">
            <circle cx="4" cy="17" r="2" />
            <circle cx="9" cy="6" r="2" />
            <circle cx="16" cy="13" r="2" />
            <circle cx="21" cy="4" r="2" />
          </g>
        </>,
      )}
      {button('Names', names, <path d="M3 8V5h14v3M10 5v14m-4 0h8M17 12h5m-5 4h4" />)}
      {button(
        'Ground',
        ground,
        <>
          <path d="M2 17h20M5 21h14M2 14l6-7 5 6 3-3 6 5" />
          <circle cx="16" cy="5" r="2" />
        </>,
      )}
    </div>
  );
}
