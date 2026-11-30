import { useEffect, useState } from 'react';
import { CircleCheck, Clipboard, Link2 } from 'lucide-react';
import { EXPLORER } from './chain.js';
import { errorText, shortHex } from './domain.js';

export const POLL_LIMIT = 3 * 60_000;

export function useResource(load, key) {
  const [reload, setReload] = useState(0);
  const [state, setState] = useState({ key: null, data: null, error: '' });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    Promise.resolve().then(() => { if (active) return load(); }).then(
      data => { if (active) setState({ key, data, error: '' }); },
      error => { if (active) setState({ key, data: null, error: errorText(error) }); },
    );
    return () => { active = false; };
  }, [key, reload]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : '', loading: Boolean(key && state.key !== key), refresh: () => setReload(value => value + 1) };
}

export function Badge({ value }) {
  const name = value === 'matched' ? 'Matched' : value === 'divergent' ? 'Divergent' : value === 'yanked' ? 'Yanked' : 'Not observed';
  return <span className={`badge ${value || 'neutral'}`}><span className="dot" />{name}</span>;
}

export function Notice({ children, error = false }) {
  return <div className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{children}</div>;
}

export function External({ href, children, className = '' }) {
  return <a className={className} href={href} target="_blank" rel="noreferrer">{children}<Link2 size={14} aria-hidden /></a>;
}

export function Copy({ value }) {
  const [label, setLabel] = useState('Copy');
  return <button className="icon-button copy" title={label} aria-label={label} onClick={async () => {
    try { await navigator.clipboard.writeText(value); setLabel('Copied'); } catch { setLabel('Copy unavailable'); }
    window.setTimeout(() => setLabel('Copy'), 1800);
  }}>{label === 'Copied' ? <CircleCheck size={16} /> : <Clipboard size={16} />}</button>;
}

export function PageHeader({ eyebrow, title, description }) {
  return <div className="page-head"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>;
}

export function TransactionBox({ tx, resume }) {
  const settled = tx.finalized || tx.canceled;
  const paused = !settled && Date.now() - tx.trackFrom >= POLL_LIMIT;
  const status = tx.finalized ? tx.success ? 'Finalized · succeeded' : 'Finalized · execution unsuccessful' : tx.canceled ? 'Canceled' : (tx.status || 'PENDING').replaceAll('_', ' ').toLowerCase();
  const stages = ['Submitted', 'Consensus', 'Finalized'];
  const level = tx.finalized ? 2 : tx.status && !['PENDING', 'UNINITIALIZED'].includes(tx.status) ? 1 : 0;
  return <div className="tx-box">
    <div className="tx-head"><strong>{tx.filename || 'GenLayer transaction'}</strong><span className={`badge ${tx.success ? 'matched' : settled ? 'divergent' : 'neutral'}`}><span className="dot" />{status}</span></div>
    <ol className="steps" aria-label="Transaction progress">{stages.map((name, index) => <li key={name} className={!tx.canceled && index <= level ? 'reached' : ''}>{name}</li>)}</ol>
    {tx.outcome && settled && !tx.success && <p className="muted">{tx.outcome}</p>}
    {tx.pollError && !settled && <p className="muted">RPC poll delayed. {tx.pollError}</p>}
    {paused && <p className="muted">Automatic polling paused. This transaction may still be processing.</p>}
    <div className="actions"><External className="subtle-link mono" href={`${EXPLORER}/tx/${tx.hash}`}>{shortHex(tx.hash, 10, 6)}</External>{paused && <button className="text-button" onClick={() => resume(tx.hash)}>Resume tracking</button>}</div>
  </div>;
}

