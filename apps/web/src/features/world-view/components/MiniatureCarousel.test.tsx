import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '@/i18n';
import type { Template } from '@/templates/generated';
import { MiniatureCarousel, type MiniatureItem } from './MiniatureCarousel';

const TEMPLATE = { name: 'T', palette: { background: '#000000' } } as unknown as Template;
const ITEMS: MiniatureItem[] = ['one', 'two', 'three'].map((id) => ({ id, name: `Plan ${id}`, caption: `about ${id}`, template: TEMPLATE }));

function Harness() {
  const [i, setI] = useState(0);
  return <MiniatureCarousel items={ITEMS} index={i} onIndex={setI} what="Plans" actions={(item) => <a href={`#${item.id}`}>use {item.id}</a>} />;
}

afterEach(cleanup);

describe('MiniatureCarousel (14-base-plans 2.3)', () => {
  const renderIt = () => render(<I18nProvider locale="en"><Harness /></I18nProvider>);

  it('shows the first item, its caption, its position and its actions', () => {
    renderIt();
    expect(screen.getByText('Plan one')).toBeTruthy();
    expect(screen.getByText('about one')).toBeTruthy();
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(screen.getByText('use one')).toBeTruthy();
    expect(screen.getByRole('region', { name: /Plans/ })).toBeTruthy();
  });

  it('next, previous and the dots move through the items, wrapping round', () => {
    renderIt();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Plan two')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByText('Plan three')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show Plan two' }));
    expect(screen.getByText('2 of 3')).toBeTruthy();
  });

  it('list mode: every item is a button in a vertical list, one click selects it', () => {
    function ListHarness() {
      const [i, setI] = useState(0);
      return <MiniatureCarousel items={ITEMS} index={i} onIndex={setI} what="Plans" list />;
    }
    render(<I18nProvider locale="en"><ListHarness /></I18nProvider>);
    const list = screen.getByRole('list', { name: /All Plans/ });
    expect(list.querySelectorAll('button')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Show Plan three' }));
    expect(screen.getByText('3 of 3')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show Plan three' }).getAttribute('aria-current')).toBe('true');
  });

  it('without WebGL the miniature says so instead of a blank box', async () => {
    renderIt();
    expect((await screen.findAllByRole('alert'))[0]!.textContent).toMatch(/WebGL/);
  });

  it('an empty list shows a note', () => {
    render(<I18nProvider locale="en"><MiniatureCarousel items={[]} index={0} onIndex={() => undefined} what="x" /></I18nProvider>);
    expect(screen.getByText('Nothing to show yet.')).toBeTruthy();
  });
});
