// @vitest-environment jsdom
// EN | BM switch: same page, query and hash kept, choice remembered in a cookie (T-17).
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/en/results/scorecard',
  useRouter: () => ({ push }),
}));

import { LocaleSwitch } from '@/components/LocaleSwitch';
import { renderIn } from './render';

beforeEach(() => {
  push.mockReset();
  document.cookie = 'pesisir-locale=; max-age=0; path=/';
  window.history.replaceState(null, '', '/en/results/scorecard?site=abc#criteria');
});
afterEach(cleanup);

describe('LocaleSwitch', () => {
  it('links each language to the same page', () => {
    renderIn('en', <LocaleSwitch />);
    expect(screen.getByText('BM').closest('a')?.getAttribute('href')).toBe('/ms/results/scorecard');
    expect(screen.getByText('EN').closest('a')?.getAttribute('aria-current')).toBe('true');
  });

  it('switches to Bahasa Melayu keeping query and hash, and remembers it', () => {
    renderIn('en', <LocaleSwitch />);
    fireEvent.click(screen.getByText('BM'));
    expect(push).toHaveBeenCalledWith('/ms/results/scorecard?site=abc#criteria', { scroll: false });
    expect(document.cookie).toContain('pesisir-locale=ms');
  });

  it('labels the switch in the active language', () => {
    renderIn('ms', <LocaleSwitch />);
    expect(screen.getByRole('group', { name: 'Bahasa' })).toBeTruthy();
    expect(screen.getByLabelText('Tukar ke English')).toBeTruthy();
  });
});
