'use client';

import { create } from 'zustand';

/** What the library shows of an upload in progress ("Analysing now" row). */
export interface UploadStatus {
  title: string;
  phase: 'uploading' | 'analysing' | 'error';
  /** 0–1 while analysing. */
  progress: number;
  /** Server stage name while analysing (`decode`, `separate`, …). */
  stage: string | null;
  /** Analyses ahead of this one while it waits in the server queue; `null` once it runs. */
  queuePosition?: number | null;
  /** Message key of a failure. */
  errorKey: string | null;
}

interface AddSongState {
  open: boolean;
  /** A file dropped on the page, handed to the form when the drawer opens. */
  dropped: File | null;
  status: UploadStatus | null;
  /** Id of the project whose analysis finished last in this session (the editor picks it up as its song). */
  analysedId: string | null;
  openDrawer(file?: File | null): void;
  closeDrawer(): void;
  takeDropped(): File | null;
  report(status: UploadStatus | null): void;
  setAnalysed(id: string | null): void;
}

/** The Add song drawer (open / closed, a dropped file) and the upload it runs; client state only, not persisted. */
export const useAddSong = create<AddSongState>()((set, get) => ({
  open: false,
  dropped: null,
  status: null,
  analysedId: null,
  openDrawer: (file = null) => set({ open: true, dropped: file ?? null }),
  closeDrawer: () => set({ open: false }),
  takeDropped: () => {
    const file = get().dropped;
    if (file) set({ dropped: null });
    return file;
  },
  report: (status) => set({ status }),
  setAnalysed: (analysedId) => set({ analysedId }),
}));
