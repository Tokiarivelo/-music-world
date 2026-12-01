'use client';

import { useId, useRef, useState } from 'react';
import { useT } from '@/i18n';
import { ApiError } from '@/lib/api-error';
import { BUTTON, CONTROL } from '../consts/ui.consts';
import {
  IMPORT_EXTENSIONS,
  IMPORT_LICENSES,
  MAX_IMPORT_AUTHOR,
  MAX_IMPORT_BYTES,
  MAX_IMPORT_NAME,
  importModel,
  importProblems,
  type ImportLicense,
  type ImportReport,
  type ImportedModel,
} from '../lib/model-import';

export interface ImportModelDialogProps {
  /** Called once the server has stored the model; the caller adds the recipe. */
  onImported(model: ImportedModel): void;
  onClose(): void;
}

/** Pick a GLB, say who made it and under which licence, send it, and read the before / after report (spec 13, 3.5). */
export function ImportModelDialog({ onImported, onClose }: ImportModelDialogProps) {
  const t = useT('editor');
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [license, setLicense] = useState<ImportLicense>('CC0-1.0');
  const [author, setAuthor] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ model: ImportedModel; report: ImportReport } | null>(null);

  const problems = importProblems({ name, license, author, file: file && { name: file.name, size: file.size } });
  const showProblems = file !== null || name !== '';

  const send = async (): Promise<void> => {
    if (!file || problems.length > 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await importModel(file, { name, license, author });
      setDone(result);
      onImported(result.model);
    } catch (e) {
      setError(e instanceof ApiError ? t.error(e.code) : t.error('UNKNOWN'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t('import.title')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex w-full max-w-md flex-col gap-3 rounded-lg border border-white/20 bg-[var(--mw-bg)] p-4">
        <h2 className="text-base font-semibold">{t('import.title')}</h2>
        {done ? (
          <>
            <p role="status" className="text-sm">
              {t('import.done', { name: done.model.name })}
            </p>
            <p className="text-xs opacity-80">
              {done.report.simplified
                ? t('import.reportSimplified', { before: done.report.trianglesBefore, after: done.report.trianglesAfter })
                : t('import.reportKept', { count: done.report.trianglesAfter })}
              {' · '}
              {t('import.reportSize', { kb: Math.max(1, Math.round(done.report.bytesAfter / 1024)) })}
            </p>
            <button type="button" className={`${BUTTON} self-end`} onClick={onClose}>
              {t('import.close')}
            </button>
          </>
        ) : (
          <>
            <p className="text-xs opacity-70">{t('import.hint', { mb: MAX_IMPORT_BYTES / 1024 / 1024 })}</p>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-file`} className="text-xs opacity-80">{t('import.file')}</label>
              <input
                ref={input}
                id={`${id}-file`}
                type="file"
                accept={IMPORT_EXTENSIONS.join(',')}
                className={CONTROL}
                onChange={(e) => {
                  const picked = e.target.files?.[0] ?? null;
                  setFile(picked);
                  if (picked && name === '') setName(picked.name.replace(/\.[^.]*$/, '').slice(0, MAX_IMPORT_NAME));
                }}
              />
              {showProblems && problems.includes('file') && <p className="text-xs text-[var(--mw-accent)]">{t('import.problem.file')}</p>}
              {problems.includes('extension') && <p className="text-xs text-[var(--mw-accent)]">{t('import.problem.extension')}</p>}
              {problems.includes('size') && <p className="text-xs text-[var(--mw-accent)]">{t('import.problem.size', { mb: MAX_IMPORT_BYTES / 1024 / 1024 })}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-name`} className="text-xs opacity-80">{t('import.name')}</label>
              <input id={`${id}-name`} type="text" maxLength={MAX_IMPORT_NAME} className={CONTROL} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-license`} className="text-xs opacity-80">{t('import.license')}</label>
              <select id={`${id}-license`} className={CONTROL} value={license} onChange={(e) => setLicense(e.target.value as ImportLicense)}>
                {IMPORT_LICENSES.map((l) => (
                  <option key={l} value={l}>{t(`import.licenses.${l}`)}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-author`} className="text-xs opacity-80">{t('import.author')}</label>
              <input id={`${id}-author`} type="text" maxLength={MAX_IMPORT_AUTHOR} className={CONTROL} value={author} onChange={(e) => setAuthor(e.target.value)} />
              {showProblems && problems.includes('author') && <p className="text-xs text-[var(--mw-accent)]">{t('import.problem.author')}</p>}
            </div>
            {error && <p role="alert" className="text-xs text-[var(--mw-accent)]">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON} onClick={onClose}>{t('import.cancel')}</button>
              <button type="button" className={BUTTON} disabled={busy || problems.length > 0} onClick={() => void send()}>
                {busy ? t('import.sending') : t('import.send')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
