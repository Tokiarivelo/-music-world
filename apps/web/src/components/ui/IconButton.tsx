import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { DISABLED, FOCUS_RING } from './ui.consts';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'children'> {
  /** Required accessible name, also shown as the native tooltip (add the shortcut: "Play (Space)"). */
  label: string;
  /** An `<Icon>`; decorative, the label names the button. */
  children: ReactNode;
  /** `filled` is the transport play button: the only filled round button of the dock. */
  variant?: 'plain' | 'filled';
  size?: 'md' | 'sm' | 'lg';
  /** For toggles (shuffle, mute): exposes the state to assistive technology. */
  pressed?: boolean;
}

const SIZE = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-12 w-12' } as const;
const VARIANT = {
  plain: 'hover:bg-[var(--mw-surface-2)]',
  filled: 'bg-[var(--mw-primary)] text-[var(--mw-on-primary)] hover:bg-[var(--mw-primary-hover)]',
} as const;

/** Round icon-only button. 40 px by default (44 px target on phones comes from the shell's spacing). */
export function IconButton({ label, children, variant = 'plain', size = 'md', pressed, className = '', type = 'button', ...rest }: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`inline-flex shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--mw-dur-fast)] ${SIZE[size]} ${VARIANT[variant]} ${pressed ? 'text-[var(--mw-primary-text)]' : ''} ${DISABLED} ${FOCUS_RING} ${className}`}
    >
      {children}
    </button>
  );
}
