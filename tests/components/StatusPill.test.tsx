// @vitest-environment jsdom
// Status pills: colour + text + icon, and distinct looks for unknown, unresolved and demo (T-17).
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { STATUS_KINDS, STATUS_STYLE, StatusPill } from '@/components/ui';

afterEach(cleanup);

describe('StatusPill', () => {
  it.each(STATUS_KINDS)('%s shows its text and an icon', (kind) => {
    render(<StatusPill status={kind}>Label {kind}</StatusPill>);
    const pill = screen.getByText(`Label ${kind}`).closest('[data-status]')!;
    expect(pill.getAttribute('data-status')).toBe(kind);
    expect(pill.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('gives unknown, unresolved and demo three different styles and icons', () => {
    const looks = (['unknown', 'unresolved', 'demo'] as const).map((k) => STATUS_STYLE[k]);
    expect(new Set(looks.map((l) => l.className)).size).toBe(3);
    expect(new Set(looks.map((l) => l.Icon)).size).toBe(3);
  });

  it('never styles unknown or unresolved like a pass', () => {
    for (const k of ['unknown', 'unresolved', 'insufficient_information'] as const) {
      expect(STATUS_STYLE[k].className).not.toBe(STATUS_STYLE.meets.className);
    }
  });
});
