/* eslint-disable @typescript-eslint/no-explicit-any */
export const execNameKey = (n: unknown) => String(n || '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Brief executives plus deep-dive execs, in the deep dive's role order first; deep dives with no quote are dropped. */
export function mergeExecutives(pov: any): { exec: any; dive: any | null }[] {
  const executives: any[] = Array.isArray(pov?.executives) ? pov.executives : [];
  const dives: any[] = (Array.isArray(pov?.exec_deep_dive?.execs) ? pov.exec_deep_dive.execs : [])
    .filter((d: any) => Array.isArray(d?.quotes) && d.quotes.length > 0);
  const byName = new Map<string, any>();
  for (const d of dives) {
    const k = execNameKey(d.name);
    const prev = byName.get(k);
    byName.set(k, prev ? { ...prev, role: `${prev.role} / ${d.role}`, quotes: [...prev.quotes, ...d.quotes] } : d);
  }
  const used = new Set<string>();
  const rows = executives.map((e: any) => {
    const d = byName.get(execNameKey(e?.name)) || null;
    if (d) used.add(execNameKey(d.name));
    return { exec: e, dive: d };
  });
  const extra = [...byName.entries()].filter(([k]) => !used.has(k)).map(([, d]) => d).map((d: any) => ({ exec: { name: d.name, title: d.title }, dive: d }));
  const withDive = [...rows.filter(r => r.dive), ...extra];
  const order = (r: { dive: any }) => ['CEO', 'CPO', 'CTO', 'CISO'].indexOf(String(r.dive?.role).split(' / ')[0]);
  withDive.sort((a, b) => order(a) - order(b));
  return [...withDive, ...rows.filter(r => !r.dive)];
}

