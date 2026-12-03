import type { ButtonHTMLAttributes } from 'react';
import { DISABLED, FOCUS_RING } from './ui.consts';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** `primary` is the one filled call-to-action of a view; destructive actions are never primary. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** A pending async action: the button is disabled and announced as busy. */
  busy?: boolean;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-[var(--mw-primary)] text-[var(--mw-on-primary)] hover:bg-[var(--mw-primary-hover)] font-medium',
  secondary: 'border border-[var(--mw-border-strong)] hover:bg-[var(--mw-surface-2)]',
  ghost: 'hover:bg-[var(--mw-surface-2)]',
};
const SIZE: Record<ButtonSize, string> = { md: 'h-10 px-5 text-sm', sm: 'h-8 px-3 text-sm' };

/** Button classes for a link that must look like a button (`next/link` to a route). */
export function buttonClassName({ variant = 'secondary', size = 'md', className = '' }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}): string {
  return `inline-flex items-center justify-center gap-2 rounded-full transition-colors duration-[var(--mw-dur-fast)] ${VARIANT[variant]} ${SIZE[size]} ${FOCUS_RING} ${className}`;
}

/** Text button (design system § Components). Defaults to `type="button"` so it never submits a form by accident. */
export function Button({ variant = 'secondary', size = 'md', busy = false, className = '', disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${buttonClassName({ variant, size, className })} ${DISABLED}`}
    />
  );
}
