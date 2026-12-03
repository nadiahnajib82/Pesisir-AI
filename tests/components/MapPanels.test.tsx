// @vitest-environment jsdom
// Map side panels (T-17): unavailable layers stay listed; the legend explains unclassified UPZPs.
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DrawToolbar } from '@/components/map/DrawToolbar';
import { LayerPanel } from '@/components/map/LayerPanel';
import { Legend } from '@/components/map/Legend';
import { initialDraw } from '@/lib/map/draw';
import type { LayerInfo } from '@/lib/map/api';
import { renderIn } from './render';

afterEach(cleanup);

const erosion: LayerInfo = { layerId: 'erosion', title: 'Erosion', overlayOp: 'distance', dataset: { id: 'erosion', version: '0.1.0-demo', status: 'draft', isDemo: true } };

describe('LayerPanel', () => {
  it('toggles pinned layers and shows unavailable ones disabled with a label', () => {
    const onToggle = vi.fn();
    renderIn('ms', <LayerPanel layers={[erosion]} unavailable={['geology']} visible={new Set()} loads={{}} onToggle={onToggle} />);
    fireEvent.click(screen.getByLabelText(/Hakisan/));
    expect(onToggle).toHaveBeenCalledWith('erosion', true);
    const geology = screen.getByText('Geologi').closest('label')!;
    expect(geology.querySelector('input')?.disabled).toBe(true);
    expect(geology.textContent).toContain('tidak tersedia');
  });
});

describe('Legend', () => {
  it('explains unclassified UPZPs and flags demo data', () => {
    renderIn('en', <Legend overview={{ levels: [], unclassified: true }} layers={['erosion']} site isDemo />);
    expect(screen.getByText('Unclassified (draft method)')).toBeTruthy();
    expect(screen.getByText('Demo').closest('[data-status]')?.getAttribute('data-status')).toBe('demo');
    expect(screen.getByText('Erosion')).toBeTruthy();
  });
});

describe('DrawToolbar', () => {
  it('starts drawing and keeps upload disabled until T-7', () => {
    const dispatch = vi.fn();
    renderIn('en', <DrawToolbar state={initialDraw} dispatch={dispatch} />);
    fireEvent.click(screen.getByText('Draw site'));
    expect(dispatch).toHaveBeenCalledWith({ type: 'start' });
    expect((screen.getByText('Clear') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByText('Upload boundary') as HTMLButtonElement).disabled).toBe(true);
  });
});
