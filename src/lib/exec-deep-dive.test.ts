import { describe, it, expect } from 'vitest';
import { mergeExecutives } from './exec-deep-dive';

const q = { quote: 'x', theme: 't', reason: 'r' };

describe('mergeExecutives', () => {
  it('joins deep dives to brief executives by name, role order first, and keeps the rest', () => {
    const rows = mergeExecutives({
      executives: [{ name: 'Ana Chief', title: 'CFO' }, { name: 'Bo Tech', title: 'CTO' }, { name: 'Cy Boss', title: 'CEO' }],
      exec_deep_dive: { execs: [
        { role: 'CTO', name: 'Bo  Tech', quotes: [q] },
        { role: 'CEO', name: 'Cy Boss', quotes: [q, q, q] },
        { role: 'CISO', name: 'Di Secure', title: 'CISO', quotes: [q] },
        { role: 'CPO', name: 'Ed Product', quotes: [] },
      ] },
    });
    expect(rows.map(r => `${r.exec.name}:${r.dive?.role ?? '-'}`)).toEqual(['Cy Boss:CEO', 'Bo Tech:CTO', 'Di Secure:CISO', 'Ana Chief:-']);
  });

  it('merges one person holding two roles and matches names across accent encodings', () => {
    const rows = mergeExecutives({
      executives: [{ name: 'Re\u0301mi Maillard', title: 'EVP Engineering' }],
      exec_deep_dive: { execs: [
        { role: 'CTO', name: 'Rémi Maillard', quotes: [q] },
        { role: 'CISO', name: 'Remi Maillard', quotes: [q, q] },
      ] },
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].dive.role).toBe('CTO / CISO');
    expect(rows[0].dive.quotes).toHaveLength(3);
  });

  it('renders briefs without a deep dive unchanged', () => {
    expect(mergeExecutives({ executives: [{ name: 'A' }] })).toEqual([{ exec: { name: 'A' }, dive: null }]);
    expect(mergeExecutives({})).toEqual([]);
  });
});
