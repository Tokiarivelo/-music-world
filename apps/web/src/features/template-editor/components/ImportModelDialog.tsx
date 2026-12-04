'use client';

import { useId, useRef, useState } from 'react';
import { useT } from '@/i18n';
import { ApiError } from '@/lib/api-error';
import { Button } from '@/components/ui';
import { CONTROL } from '../consts/ui.consts';
import {
  IMPORT_EXTENSIONS,
  MAX_IMPORT_SCRIPT_BYTES,
  isScriptFile,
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

/** Pick a model (GLB, FBX, OBJ, USD, a `.blend` file or a Blender Python script), say who made it and under which licence, send it, and read the before / after report (spec 13, 3.5). */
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
      // MODEL_UNSUPPORTED also answers a script when the server keeps Blender scripts switched off.
      setError(e instanceof ApiError ? (e.code === 'MODEL_UNSUPPORTED' && file && isScriptFile(file.name) ? t('import.scriptsOff') : t.error(e.code)) : t.error('UNKNOWN'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={t('import.title')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-full w-full max-w-md flex-col gap-3 overflow-y-auto rounded-[var(--mw-r-lg)] border border-[var(--mw-border-strong)] bg-[var(--mw-surface)] p-4 shadow-[var(--mw-shadow-2)]">
        <h2 className="text-lg font-semibold">{t('import.title')}</h2>
        {done ? (
          <>
            <p role="status" className="text-sm">
              {t('import.done', { name: done.model.name })}
            </p>
            <p className="text-xs font-medium">
              {done.report.simplified
                ? t('import.reportSimplified', { before: done.report.trianglesBefore, after: done.report.trianglesAfter })
                : t('import.reportKept', { count: done.report.trianglesAfter })}
              {' · '}
              {t('import.reportSize', { kb: Math.max(1, Math.round(done.report.bytesAfter / 1024)) })}
            </p>
            <Button variant="primary" className="self-end" onClick={onClose}>
              {t('import.close')}
            </Button>
          </>
        ) : (
          <>
            <p className="text-xs text-[var(--mw-text-muted)]">{t('import.hint', { mb: MAX_IMPORT_BYTES / 1024 / 1024 })}</p>
            <p className="rounded-[var(--mw-r-sm)] border border-[var(--mw-border)] bg-[var(--mw-surface-2)] p-2 text-xs text-[var(--mw-text-muted)]">{t('import.blenderNote', { kb: MAX_IMPORT_SCRIPT_BYTES / 1024 })}</p>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-file`} className="text-xs font-medium">{t('import.file')}</label>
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
              {showProblems && problems.includes('file') && <p className="text-xs text-[var(--mw-danger)]">{t('import.problem.file')}</p>}
              {problems.includes('extension') && <p className="text-xs text-[var(--mw-danger)]">{t('import.problem.extension')}</p>}
              {problems.includes('size') && <p className="text-xs text-[var(--mw-danger)]">{t('import.problem.size', { mb: MAX_IMPORT_BYTES / 1024 / 1024 })}</p>}
              {problems.includes('scriptSize') && <p className="text-xs text-[var(--mw-danger)]">{t('import.problem.scriptSize', { kb: MAX_IMPORT_SCRIPT_BYTES / 1024 })}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-name`} className="text-xs font-medium">{t('import.name')}</label>
              <input id={`${id}-name`} type="text" maxLength={MAX_IMPORT_NAME} className={CONTROL} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-license`} className="text-xs font-medium">{t('import.license')}</label>
              <select id={`${id}-license`} className={CONTROL} value={license} onChange={(e) => setLicense(e.target.value as ImportLicense)}>
                {IMPORT_LICENSES.map((l) => (
                  <option key={l} value={l}>{t(`import.licenses.${l}`)}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-author`} className="text-xs font-medium">{t('import.author')}</label>
              <input id={`${id}-author`} type="text" maxLength={MAX_IMPORT_AUTHOR} className={CONTROL} value={author} onChange={(e) => setAuthor(e.target.value)} />
              {showProblems && problems.includes('author') && <p className="text-xs text-[var(--mw-danger)]">{t('import.problem.author')}</p>}
            </div>
            {error && <p role="alert" className="text-xs text-[var(--mw-danger)]">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button onClick={onClose}>{t('import.cancel')}</Button>
              <Button variant="primary" busy={busy} disabled={problems.length > 0} onClick={() => void send()}>
                {busy ? t('import.sending') : t('import.send')}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
