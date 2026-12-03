import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useAddSong } from '@/features/upload';
import { I18nProvider } from '@/i18n';
import { AnalysingRow } from './AnalysingRow';
import { DropZone } from './DropZone';

beforeEach(() => useAddSong.setState({ open: false, dropped: null, status: null }));
afterEach(cleanup);

const wrap = (node: React.ReactNode) => render(<I18nProvider locale="en">{node}</I18nProvider>);

describe('AnalysingRow', () => {
  it('shows nothing without an upload, then the song, its stage and progress', () => {
    wrap(<AnalysingRow />);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => useAddSong.getState().report({ title: 'My song', phase: 'analysing', progress: 0.42, stage: 'transcribe', errorKey: null }));
    expect(screen.getByText('My song')).toBeTruthy();
    expect(screen.getByText('Detecting notes')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('42');
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(useAddSong.getState().open).toBe(true);
  });

  it('turns into an alert with a retry on failure', () => {
    wrap(<AnalysingRow />);
    act(() => useAddSong.getState().report({ title: 'My song', phase: 'error', progress: 0, stage: null, errorKey: 'NETWORK' }));
    expect(screen.getByRole('alert').textContent).toContain('My song');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('DropZone', () => {
  it('opens the Add song drawer with the dropped file', () => {
    wrap(
      <DropZone>
        <p>Library</p>
      </DropZone>,
    );
    const file = new File(['x'], 'song.mp3', { type: 'audio/mpeg' });
    const zone = screen.getByText('Library').parentElement!;
    fireEvent.drop(zone, { dataTransfer: { types: ['Files'], files: [file] } });
    expect(useAddSong.getState().open).toBe(true);
    expect(useAddSong.getState().dropped).toBe(file);
  });
});
