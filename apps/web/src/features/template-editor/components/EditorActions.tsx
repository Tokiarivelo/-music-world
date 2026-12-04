'use client';

import Link from 'next/link';
import { Badge, Button, buttonClassName, Icon } from '@/components/ui';
import { AUTH_ROUTES } from '@/features/auth';
import { useT } from '@/i18n';
import { stashTemplate, UNSAVED_KEY } from '@/lib/template-stash';
import type { SaveState } from '../hooks/use-save-template';
import type { DraftState } from '../interfaces/template-editor.types';
import { downloadTemplate } from '../lib/download-template';

interface EditorActionsProps {
  state: DraftState;
  signedIn: boolean;
  saver: SaveState;
  onReset(): void;
}

/**
 * The sticky bottom actions of the editor. Saving keeps the template private ("Only you can see it"); "Share in the
 * store" publishes it. Signed-out visitors can edit and download, and sign in to save.
 */
export function EditorActions({ state, signedIn, saver, onReset }: EditorActionsProps) {
  const t = useT('editor');
  const invalid = state.errors.length > 0;
  const shared = saver.status === 'published';
  return (
    <div className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone={shared ? 'secondary' : 'neutral'}>
          {shared ? t('action.visibility.shared') : signedIn ? t('action.visibility.private') : t('action.visibility.local')}
        </Badge>
        <div role="status" className="text-xs text-[var(--mw-text-muted)]">
          {saver.status === 'saved' && t('action.saved')}
          {shared && (
            <>
              {t('action.published')} ·{' '}
              <Link className="underline" href="/templates">
                {t('action.viewStore')}
              </Link>
            </>
          )}
          {saver.status === 'idle' && state.dirty && t('action.unsaved')}
        </div>
      </div>
      {invalid && <p className="text-xs text-[var(--mw-danger)]">{t('action.invalid')}</p>}
      <div className="grid grid-cols-2 gap-2">
        {signedIn ? (
          <>
            <Button variant="primary" size="sm" disabled={invalid} busy={saver.status === 'saving'} onClick={saver.save} title={t('action.saveHelp')}>
              {saver.status === 'saving' ? t('action.saving') : t('action.save')}
            </Button>
            <Button size="sm" disabled={invalid} busy={saver.status === 'publishing'} onClick={saver.publish} title={t('action.publishHelp')}>
              <Icon name="store" size={14} />
              {saver.status === 'publishing' ? t('action.publishing') : t('action.publish')}
            </Button>
          </>
        ) : (
          <Link className={`${buttonClassName({ variant: 'primary', size: 'sm' })} col-span-2`} href={AUTH_ROUTES.signIn} onClick={() => stashTemplate(state.draft, UNSAVED_KEY)}>
            {t('action.signIn')}
          </Link>
        )}
      </div>
      {signedIn && <p className="text-xs text-[var(--mw-text-muted)] [@media(max-height:820px)]:hidden">{t('action.saveHelp')} {t('action.publishHelp')}</p>}
      <div className="flex gap-1">
        <Button variant="ghost" size="sm" disabled={invalid} onClick={() => downloadTemplate(state.draft)}>
          {t('action.download')}
        </Button>
        <Button variant="ghost" size="sm" onClick={onReset}>
          {t('action.reset')}
        </Button>
      </div>
      {saver.status === 'error' && (
        <p role="alert" className="text-xs text-[var(--mw-danger)]">
          {t.error(saver.errorKey)}
        </p>
      )}
    </div>
  );
}
