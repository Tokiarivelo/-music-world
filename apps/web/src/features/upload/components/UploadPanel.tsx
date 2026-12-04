'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui';
import { GhostGuide } from '@/features/onboarding';
import { usePlaylist } from '@/features/playlist';
import { useT } from '@/i18n';
import { createProject, getJob } from '../api/projects.api';
import { AUDIO_ACCEPT, AUDIO_EXTENSIONS, CHOOSE_PATH, LRC_ACCEPT, MAX_AUDIO_BYTES, MAX_LRC_BYTES } from '../consts/upload.consts';
import { useUpload, type UploadDeps } from '../hooks/use-upload';
import { checkFiles } from '../lib/stage-progress';
import type { UploadStatus } from '../store/add-song.store';
import { AnalysisProgress } from './AnalysisProgress';

const LIMITS = { maxAudioBytes: MAX_AUDIO_BYTES, maxLrcBytes: MAX_LRC_BYTES, extensions: AUDIO_EXTENSIONS };
const MB = 1024 * 1024;

interface UploadPanelProps {
  deps?: Partial<UploadDeps>;
  /** A file picked elsewhere (dropped on the page). */
  initialAudio?: File | null;
  /** Every change of the upload, for the library row; null once idle or done. */
  onStatus?(status: UploadStatus | null): void;
  /** Called when the analysis is ready, before going to the world choice. */
  onDone?(): void;
  /** When set, the world choice is shown by the caller (the drawer) instead of opening `/choose/<id>`. */
  onAnalysed?(projectId: string): void;
}

/** Pick a song (+ optional .lrc), follow the analysis per stage, then go to `/choose/<id>` to pick the world. */
export function UploadPanel({ deps, initialAudio = null, onStatus, onDone, onAnalysed }: UploadPanelProps) {
  const router = useRouter();
  const playlist = usePlaylist();
  const title = useRef('');
  const onReady = useCallback(
    (projectId: string) => {
      if (title.current) playlist.add(projectId, title.current);
      if (onAnalysed) {
        onAnalysed(projectId);
        return;
      }
      onDone?.();
      router.push(CHOOSE_PATH(projectId));
    },
    [router, playlist, onDone, onAnalysed],
  );
  const t = useT('upload');
  const upload = useUpload(useMemo(() => ({ createProject, getJob, onReady, ...deps }), [onReady, deps]));
  // The file picked in the form wins, until a new file is dropped on the page.
  const [picked, setPicked] = useState<File | null>(null);
  const [lastDropped, setLastDropped] = useState(initialAudio);
  if (initialAudio !== lastDropped) {
    setLastDropped(initialAudio);
    setPicked(null);
  }
  const audio = picked ?? initialAudio;
  const [lrc, setLrc] = useState<File | null>(null);
  const busy = upload.phase.kind === 'uploading' || upload.phase.kind === 'analysing';

  const { phase, job } = upload;
  useEffect(() => {
    if (!onStatus) return;
    if (phase.kind === 'uploading') onStatus({ title: title.current, phase: 'uploading', progress: 0, stage: null, errorKey: null });
    else if (phase.kind === 'analysing') onStatus({ title: title.current, phase: 'analysing', progress: job?.progress ?? 0, stage: job?.stage ?? null, queuePosition: job?.queuePosition ?? null, errorKey: null });
    else if (phase.kind === 'error' && title.current) onStatus({ title: title.current, phase: 'error', progress: 0, stage: null, errorKey: phase.messageKey });
    else onStatus(null);
  }, [phase, job, onStatus]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = checkFiles(audio, lrc, LIMITS);
    if (problem || !audio) upload.fail(problem ?? 'NO_FILE');
    else {
      title.current = audio.name.replace(/\.[^.]+$/, '');
      void upload.submit(audio, lrc);
    }
  };

  return (
    <div className="w-full space-y-4">
      <form onSubmit={onSubmit} className="space-y-4">
        <label className="block space-y-1 text-sm">
          <span>{t('audioLabel')}</span>
          <input
            type="file"
            name="audio"
            accept={AUDIO_ACCEPT}
            disabled={busy}
            onChange={(e) => setPicked(e.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[var(--mw-primary)] file:px-4 file:py-2 file:text-[var(--mw-on-primary)]"
          />
        </label>
        {audio && (
          <p className="truncate rounded-[var(--mw-r-sm)] bg-[var(--mw-surface-2)] px-3 py-2 text-xs" title={audio.name}>
            {t('fileCard', { name: audio.name, size: (audio.size / MB).toFixed(1) })}
          </p>
        )}
        <details className="text-sm">
          <summary className="cursor-pointer text-[var(--mw-text-muted)]">{t('lrcLabel')}</summary>
          <input
            type="file"
            name="lyrics"
            accept={LRC_ACCEPT}
            disabled={busy}
            aria-label={t('lrcLabel')}
            onChange={(e) => setLrc(e.target.files?.[0] ?? null)}
            className="mt-2 block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[var(--mw-surface-2)] file:px-4 file:py-2"
          />
        </details>
        <Button type="submit" variant="primary" busy={busy} className="w-full">
          {phase.kind === 'uploading' ? t('uploading') : t('submit')}
        </Button>
        <details className="text-xs text-[var(--mw-text-muted)]">
          <summary className="cursor-pointer">{t('notesSummary')}</summary>
          <p className="mt-1">{t('royaltyNote')}</p>
          <p className="mt-1">{t('dataNote')}</p>
        </details>
      </form>
      {phase.kind === 'analysing' && (
        <>
          <AnalysisProgress job={job} />
          <p className="text-xs text-[var(--mw-text-muted)]">{t('canLeave')}</p>
        </>
      )}
      {phase.kind === 'ready' && <p role="status">{t('ready')}</p>}
      {phase.kind === 'error' && <GhostGuide variant="alert" message={t.error(phase.messageKey)} action={{ label: t('tryDemo'), href: '/play/demo' }} />}
    </div>
  );
}
