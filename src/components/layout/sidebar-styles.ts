// Kept apart from components: the build evaluates this module to inline it into other files' CSS.
// It can do that only for plain values

import { hover, hoverAndPress, pressScale } from "../interaction-styles";

/** A square button with only an icon, like the menu and theme buttons */
export const iconButton = `
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-dim);
  cursor: pointer;

  ${hover(`
    background: var(--group-members);
    color: var(--text);
  `)}
  ${pressScale(0.95)}

  @media (prefers-reduced-motion: reduce) {
    &:active {
      background: var(--group-members);
    }
  }
`;

/** A sidebar row, for links and filter buttons alike */
export const sidebarRow = `
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 28px;
  padding: 0 8px 0 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font: inherit;
  font-size: 14px;
  text-align: left;
  text-decoration: none;
  white-space: nowrap;
  color: var(--text-dim);
  cursor: pointer;
  /* Keeps the focus ring inside the pill */
  outline-offset: -2px;
  /* Links too. The pressed background replaces the browser's tap flash */
  -webkit-tap-highlight-color: transparent;

  /* Taller touch targets in the drawer */
  @media (max-width: 767px) {
    height: 36px;
  }

  > svg {
    flex-shrink: 0;
    /* Rounds the game icons' corners */
    border-radius: 3px;
  }

  ${hoverAndPress(`
    background: var(--sidebar-row-hover);
    color: var(--text);
  `)}
`;

/** The game and section being shown, and the show filter that's on */
export const currentRow = `
  font-weight: 600;
  background: var(--group);
  color: var(--text);
`;

/** The row of the page being shown, or a filter that's on */
export const sidebarRowSelected = `
  font-weight: 600;
  background: color-mix(in srgb, var(--highlight) 15%, transparent);
  color: var(--highlight);
`;
