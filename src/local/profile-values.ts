import { createContext } from 'react';
import type { ProfileValue, ResearchIssue, VendorProfile } from './api';

export const ValidationIssues = createContext<ResearchIssue[]>([]);
export const labelOverrides: Record<string, string> = {
  id: 'ID', solves: 'Problems it solves', buyers: 'Likely buyers', evidence: 'Evidence required',
  not_when: 'Do not recommend when', icp: 'ICP signals', source: 'Source URL', proof_library: 'Proof library',
};
export const title = (key: string) => labelOverrides[key] || key.replaceAll('_', ' ').replace(/^[a-z]/, char => char.toUpperCase());
export const mapping = (value: ProfileValue | undefined): VendorProfile =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
export const array = (value: ProfileValue | undefined): ProfileValue[] => Array.isArray(value) ? value : [];
export const rowTitle = (value: ProfileValue, index: number) => {
  const row = mapping(value);
  return String(row.name || row.customer || row.id || row.band || row.type || `Item ${index + 1}`);
};
export const listRows: Record<string, VendorProfile> = {
  problems: { id: '', executive_objective: '', owners: [], observable: [] },
  urgency_drivers: { type: '', qualifies: '', raises: [] },
  segments: { band: '', score_on: '' },
};
