import { describe, expect, it } from 'vitest';
import { formatPyramidSource } from './BriefContent';

describe('formatPyramidSource', () => {
  it('formats explicit bracketed citations and bare citation numbers as [n]', () => {
    expect(formatPyramidSource('[4]')).toEqual({ kind: 'citation', number: '4' });
    expect(formatPyramidSource('12')).toEqual({ kind: 'citation', number: '12' });
    expect(formatPyramidSource('FY2026 Annual Report [7]')).toEqual({ kind: 'citation', number: '7' });
  });

  it('does not mistake years or report numbers for citation indices', () => {
    expect(formatPyramidSource('Monzo FY2026 Annual Report')).toEqual({
      kind: 'text',
      label: 'Monzo FY2026 Annual Report',
      full: 'Monzo FY2026 Annual Report',
    });
    expect(formatPyramidSource('Monzo Pillar 3 Report 2025')).toEqual({
      kind: 'text',
      label: 'Monzo Pillar 3 Report 2025',
      full: 'Monzo Pillar 3 Report 2025',
    });
  });

  it('strips trailing raw URLs from descriptive labels while preserving full text for tooltip', () => {
    const raw = 'Monzo FY2026 annual report — https://monzo.com/annual-report/2026?trk=abc';
    expect(formatPyramidSource(raw)).toEqual({
      kind: 'text',
      label: 'Monzo FY2026 annual report',
      full: raw,
    });
  });

  it('truncates long descriptive labels at 40 characters and handles empty inputs', () => {
    const long = 'Barclays Investor Update, February 2024 / FY2025 Annual Report';
    expect(formatPyramidSource(long)).toEqual({
      kind: 'text',
      label: long.slice(0, 40) + '…',
      full: long,
    });
    expect(formatPyramidSource(null)).toBeNull();
    expect(formatPyramidSource('   ')).toBeNull();
  });
});
