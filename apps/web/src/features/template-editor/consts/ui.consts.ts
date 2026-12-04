export const FOCUS =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-focus)]';
/** Field recipe of the editor (design system v2): token border and surface, 32 px high, visible focus. */
export const CONTROL = `min-h-8 rounded-[var(--mw-r-sm)] border border-[var(--mw-border-strong)] bg-[var(--mw-bg)] px-2 text-sm text-[var(--mw-text)] ${FOCUS}`;
/** Small secondary button of the editor, for places where a `Button` would be too large (card rows, chips). */
export const BUTTON = `inline-flex min-h-8 items-center justify-center gap-1.5 rounded-full border border-[var(--mw-border-strong)] px-3 text-sm hover:bg-[var(--mw-surface-2)] disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;
export const HEX_PATTERN = '^#[0-9a-fA-F]{6}$';
/** Requirement 4.1: the preview follows the last valid change within 500 ms. */
export const PREVIEW_DEBOUNCE_MS = 300;
