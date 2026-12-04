// @vitest-environment jsdom
// Explanation card (T-16): the template text is complete without AI; AI text, when it arrives, is
// labelled "AI-generated"; any failure leaves the template; both follow the reader's language.
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider } from '@/components/i18n/I18nProvider';
import { ExplanationToggle } from '@/components/results/ExplanationToggle';
import { getCatalogue } from '@/lib/i18n/catalogues';
import type { FallbackExplanation } from '@/lib/ai/fallback';
import { renderIn } from './render';

const fallback: FallbackExplanation = {
  sections: [
    { id: 'suitability', lines: [{ key: 'ai.fallback.dsi.score', params: { dsi: 56.7, coverage: 78.9 } }] },
    { id: 'notes', lines: [{ key: 'ai.fallback.notes.screening_only' }] },
  ],
};
const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ExplanationToggle', () => {
  it('shows the template text when the endpoint is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    renderIn('en', <ExplanationToggle fallback={fallback} request={{ a: 'share' }} />);
    expect(screen.getByText(/Development Suitability Index \(DSI\): 56\.7%/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText('The AI explanation is not available, so the standard text is shown.')).toBeTruthy());
    expect(screen.getByRole('button', { name: 'AI' }).hasAttribute('disabled')).toBe(true);
  });

  it('keeps the template text when the server falls back', async () => {
    fetchMock.mockReturnValue(json({ source: 'fallback', reason: 'rejected', fallback }));
    renderIn('en', <ExplanationToggle fallback={fallback} request={{ a: 'share' }} />);
    await waitFor(() => expect(screen.getByText(/AI explanation is not available/)).toBeTruthy());
    expect(screen.queryByText('AI-generated from the results above')).toBeNull();
  });

  it('shows AI text labelled AI-generated, and switches back to the template', async () => {
    fetchMock.mockReturnValue(json({ source: 'ai', text: 'The DSI is 56.7%.\n\nThis is a screening result only.', fallback }));
    renderIn('en', <ExplanationToggle fallback={fallback} request={{ saved: 'abc' }} />);
    await waitFor(() => expect(screen.getByText('The DSI is 56.7%.')).toBeTruthy());
    expect(screen.getByText('AI-generated from the results above')).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ locale: 'en', saved: 'abc' });
    fireEvent.click(screen.getByRole('button', { name: 'Standard text' }));
    expect(screen.getByText(/Development Suitability Index/)).toBeTruthy();
    expect(screen.queryByText('The DSI is 56.7%.')).toBeNull();
  });

  it('asks for and shows Bahasa Melayu with BM selected (acceptance criterion)', async () => {
    fetchMock.mockReturnValue(json({ source: 'ai', text: 'DSI ialah 56,7%.', fallback }));
    renderIn('ms', <ExplanationToggle fallback={fallback} request={{ a: 'share' }} />);
    expect(screen.getByText(/Indeks Kesesuaian Pembangunan \(DSI\)/)).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ locale: 'ms', a: 'share' });
    await waitFor(() => expect(screen.getByText('DSI ialah 56,7%.')).toBeTruthy());
    expect(screen.getByText('Dijana oleh AI daripada keputusan di atas')).toBeTruthy();
  });

  it('shows a loading placeholder, without sample figures, while the page loads the result', () => {
    renderIn('ms', <ExplanationToggle placeholder="loading" />);
    expect(screen.getByRole('status').textContent).toBe('Memuatkan penerangan…');
    expect(screen.queryByText(/56\.7/)).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says the explanation is not available when the linked result cannot be loaded, without sample figures', () => {
    renderIn('en', <ExplanationToggle placeholder="failed" />);
    expect(screen.getByRole('status').textContent).toBe('The explanation is not available because this result could not be loaded.');
    expect(screen.queryByText(/56\.7/)).toBeNull();
    expect(screen.queryByText('AI-generated from the results above')).toBeNull();
  });

  it('makes no request and shows no AI notice when AI is not configured', () => {
    renderIn('en', <ExplanationToggle fallback={fallback} request={null} />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Development Suitability Index/)).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'AI' }).hasAttribute('disabled')).toBe(true);
  });

  it('hides AI text in the old language when the reader switches language', async () => {
    fetchMock.mockReturnValueOnce(json({ source: 'ai', text: 'The DSI is 56.7%.', fallback }));
    const view = renderIn('en', <ExplanationToggle fallback={fallback} request={{ a: 'share' }} />);
    await waitFor(() => expect(screen.getByText('The DSI is 56.7%.')).toBeTruthy());
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    act(() => {
      view.rerender(
        <I18nProvider locale="ms" catalogue={getCatalogue('ms')}>
          <ExplanationToggle fallback={fallback} request={{ a: 'share' }} />
        </I18nProvider>,
      );
    });
    expect(screen.queryByText('The DSI is 56.7%.')).toBeNull();
    expect(screen.getByText(/Indeks Kesesuaian Pembangunan/)).toBeTruthy();
    expect(screen.getByText('Menyediakan penerangan AI…')).toBeTruthy();
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ locale: 'ms', a: 'share' });
  });

  it('shows the sample texts and calls nothing without a result', () => {
    renderIn('en', <ExplanationToggle />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByText('AI-generated from the results above')).toBeTruthy();
  });
});
