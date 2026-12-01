import type { ProfileValue } from './api';
import { mapping, profileName, rowTitle, title } from './profile-values';

const references = new Set(['raises', 'solves', 'capability', 'capabilities', 'executive_outcomes', 'business_outcome']);
const chips = new Set([...references, 'owners', 'buyers', 'titles']);

function populated(value: ProfileValue): boolean {
  if (value === null || value === '') return false;
  if (Array.isArray(value)) return value.some(populated);
  if (typeof value === 'object') return Object.values(value).some(populated);
  return true;
}

export default function ProfileSummary({ value, name = '', names, omit = [] }: {
  value: ProfileValue; name?: string; names: ReadonlyMap<string, string>; omit?: string[];
}) {
  if (!populated(value)) return null;
  const labelOf = (item: ProfileValue) => {
    if (typeof item === 'boolean') return item ? 'Yes' : 'No';
    const label = String(item);
    return references.has(name) ? (name === 'raises' || name === 'solves' ? names.get(label) : undefined) ?? profileName(label)
      : name === 'tier' || name === 'type' ? profileName(label) : label;
  };
  const chipList = (items: ProfileValue[]) => <ul className="cc-chips cc-summary-chips">{items.map((item, i) =>
    <li key={i} className="gr-chip">{labelOf(item)}</li>)}</ul>;
  if (Array.isArray(value)) {
    const entries = value.filter(populated);
    return chips.has(name) && entries.every(item => typeof item !== 'object') ? chipList(entries)
      : <ul className="cc-summary-list">{entries.map((item, i) => {
        const row = mapping(item);
        return row === item
          ? <li key={i} className="cc-summary-entry"><strong>{rowTitle(item, i)}</strong>
            <ProfileSummary value={item} names={names} omit={['name', 'customer', 'band', 'type']} /></li>
          : <li key={i}><ProfileSummary value={item} name={name} names={names} /></li>;
      })}</ul>;
  }
  if (value && typeof value === 'object') {
    const fields = Object.entries(value).filter(([key, item]) => key !== 'id' && !omit.includes(key) && populated(item));
    return fields.length ? <dl className="cc-summary">{fields.map(([key, item]) =>
      <div className="cc-summary-field" key={key}><dt>{title(key)}</dt>
        <dd><ProfileSummary value={item} name={key} names={names} /></dd></div>)}</dl> : null;
  }
  return chips.has(name) ? chipList([value]) : <span className="cc-summary-text">{labelOf(value)}</span>;
}
