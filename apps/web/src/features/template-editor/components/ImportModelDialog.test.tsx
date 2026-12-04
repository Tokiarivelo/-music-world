import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import { ImportModelDialog } from './ImportModelDialog';

const ID = `a_${'ab'.repeat(16)}`;
const ANSWER = {
  model: { id: ID, name: 'Crate', license: 'CC0-1.0', author: null, sizeBytes: 900, triangles: 12, url: `/api/models/${ID}.glb` },
  report: { trianglesBefore: 9000, trianglesAfter: 5800, verticesBefore: 1, verticesAfter: 1, bytesAfter: 51200, simplified: true },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const onImported = vi.fn();
  const onClose = vi.fn();
  render(
    <I18nProvider locale="en">
      <ImportModelDialog onImported={onImported} onClose={onClose} />
    </I18nProvider>,
  );
  return { onImported, onClose };
}

const pick = (name: string, size = 100): void => {
  const file = new File(['x'], name);
  Object.defineProperty(file, 'size', { value: size });
  fireEvent.change(screen.getByLabelText('Model file'), { target: { files: [file] } });
};

describe('ImportModelDialog (13-authored-models 3.5)', () => {
  it('keeps Import disabled until the file and metadata are valid, and names the file for the user', () => {
    setup();
    const send = screen.getByRole('button', { name: 'Import' });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    pick('crate.stl');
    expect(screen.getByText('This format cannot be imported: use .glb, .fbx, .obj, .usd, .blend or .py.')).toBeTruthy();
    pick('crate.glb');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('crate');
    expect((send as HTMLButtonElement).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText('Licence'), { target: { value: 'CC-BY-4.0' } });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/needs the name of the author/)).toBeTruthy();
  });

  it('uploads, shows the before / after report and hands the model to the caller', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(ANSWER), { status: 201 })));
    const { onImported } = setup();
    pick('crate.glb');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
    expect(screen.getByText(/Simplified from 9.?000 to 5.?800 triangles/)).toBeTruthy();
    expect(onImported.mock.calls[0]![0].id).toBe(ID);
  });

  it('shows the server refusal in words and stays open', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'MODEL_QUOTA_EXCEEDED', message: 'x', details: [] } }), { status: 409 })));
    const { onImported } = setup();
    pick('crate.glb');
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/quota/);
    expect(onImported).not.toHaveBeenCalled();
  });
});
