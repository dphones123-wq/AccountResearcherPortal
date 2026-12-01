import { useContext, useId, type ReactNode } from 'react';
import type { ProfileValue, VendorProfile } from './api';
import { ValidationIssues, listRows, mapping, rowTitle, title } from './profile-values';

export function Panel({ heading, children }: { heading: string; children: ReactNode }) {
  return <section className="re-panel"><h3>{heading}</h3><div className="re-panel-body">{children}</div></section>;
}

export function Field({ name, path = name, value, change, choices }: { name: string; path?: string; value: ProfileValue; change: (value: ProfileValue) => void; choices?: [string, string][] }) {
  const id = useId();
  const messages = useContext(ValidationIssues).filter(issue => issue.id === 'profile' && issue.path === path).map(issue => issue.message);
  const invalid = messages.length ? { 'aria-invalid': true, 'aria-describedby': id } as const : {};
  const field = (content: ReactNode) => messages.length ? <>
    {content}<div id={id} className="re-field-error">{messages.join(' ')}</div>
  </> : content;
  if (choices && choices.length > 0) {
    const selected = Array.isArray(value) ? value : value ? [value] : [];
    const options = [...choices, ...selected.filter(item => !choices.some(([key]) => key === item)).map(item => [String(item), String(item)] as [string, string])];
    return field(<fieldset className="re-choices" {...invalid}><legend>{title(name)}</legend>{options.map(([id, label]) =>
      <label key={id}><input type="checkbox" checked={selected.includes(id)} onChange={event => change(event.target.checked ? [...selected, id] : selected.filter(item => item !== id))} /> {label}</label>
    )}</fieldset>);
  }
  if (Array.isArray(value) && value.some(item => typeof item === 'object' && item !== null) || Array.isArray(value) && !!listRows[name]) {
    return field(<Panel heading={title(name)}>
      {value.map((item, index) => <div className="re-nested" key={index}>
        <div className="re-row"><strong>{rowTitle(item, index)}</strong><button type="button" onClick={() => change(value.filter((_, i) => i !== index))}>Remove</button></div>
        <Fields path={`${path}.${index}`} item={mapping(item)} change={next => change(value.map((old, i) => i === index ? next : old))} />
      </div>)}
      {listRows[name] && <button type="button" onClick={() => change([...value, structuredClone(listRows[name])])}>Add item</button>}
    </Panel>);
  }
  if (Array.isArray(value)) return field(<label>{title(name)}<textarea {...invalid} rows={Math.min(5, Math.max(2, value.length))} value={value.join('\n')} onChange={event => change(event.target.value.split('\n'))} /><small>One per line</small></label>);
  if (value !== null && typeof value === 'object') return field(<Panel heading={title(name)}><Fields path={path} item={value} change={change} /></Panel>);
  if (typeof value === 'boolean') return field(<label><input {...invalid} type="checkbox" checked={value} onChange={event => change(event.target.checked)} />{title(name)}</label>);
  if (typeof value === 'number') return field(<label>{title(name)}<input {...invalid} type="number" value={value} onChange={event => change(event.target.valueAsNumber || 0)} /></label>);
  if (['not_when', 'feature', 'team_change', 'operational_outcome', 'executive_objective', 'qualifies', 'quote', 'idea', 'why_connected_beats_separate', 'one_liner', 'sells_to', 'calibration'].includes(name)) {
    return field(<label>{title(name)}<textarea {...invalid} rows={2} value={String(value ?? '')} onChange={event => change(event.target.value)} /></label>);
  }
  return field(<label>{title(name)}<input {...invalid} value={String(value ?? '')} onChange={event => change(event.target.value)} /></label>);
}

export function Fields({ path, item, change }: { path?: string; item: VendorProfile; change: (item: VendorProfile) => void }) {
  return <div className="re-fields">{Object.entries(item).map(([name, value]) =>
    <div key={name} className={value !== null && typeof value === 'object' && !Array.isArray(value) || Array.isArray(value) && !!listRows[name] ? 're-wide' : undefined}>
      <Field name={name} path={path ? `${path}.${name}` : name} value={value} change={next => change({ ...item, [name]: next })} />
    </div>
  )}</div>;
}
