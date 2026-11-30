import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Check, ChevronLeft, ChevronRight, FileArchive, Fingerprint, Github, RefreshCw, Search, ShieldCheck, Wallet, Star } from 'lucide-react';
import { CHAIN_ID, CONTRACT, EXPLORER, checkMatch, formatFee, getCurrent, getHead, getObservation, getSources, makeWriter, observationCall, quoteObservation, sendObservation, useStudioNetwork } from './chain.js';
import { ADDRESS, DEMO, HASH, TX_HASH, artifactError, artifactId, errorText, formatBytes, formatDate, inspectUrl, shortHex } from './domain.js';
import { Badge, Copy, External, Notice, PageHeader, TransactionBox, useResource } from './components.jsx';

const PAGE_SIZE = 5n;
const MAX_FILE_BYTES = 128 * 1024 * 1024;

export function Inspect(props) {
  const params = new URLSearchParams(window.location.search);
  const initialContract = params.get('contract') ?? CONTRACT;
  const initial = { version: params.get('version') ?? DEMO.version, filename: params.get('file') ?? DEMO.filename };
  const [form, setForm] = useState({ ...initial, contract: initialContract });
  const [request, setRequest] = useState(() => ADDRESS.test(initialContract) && !artifactError(initial.version, initial.filename) ? { ...initial, contract: initialContract } : null);
  const [error, setError] = useState(() => !ADDRESS.test(initialContract) ? 'Enter a valid contract address.' : artifactError(initial.version, initial.filename));
  const [showAddress, setShowAddress] = useState(initialContract.toLowerCase() !== CONTRACT.toLowerCase());

  function search(event) {
    event.preventDefault();
    const clean = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value.trim()]));
    const invalid = !ADDRESS.test(clean.contract) ? 'Enter a 20-byte contract address starting with 0x.' : artifactError(clean.version, clean.filename);
    setError(invalid);
    if (invalid) return;
    window.history.replaceState(null, '', inspectUrl(clean, clean.contract));
    setRequest({ ...clean, requestedAt: Date.now() });
  }

  return <><PageHeader eyebrow="ARTIFACT EVIDENCE" title="Inspect a release" description="Find the exact file, compare its publication fingerprints, and verify the bytes you downloaded." />
    <section className="card pad search-card" aria-label="Artifact search"><form onSubmit={search}>
      <div className="search-fields"><label className="field">Release version<input value={form.version} onChange={event => setForm({ ...form, version: event.target.value })} spellCheck={false} placeholder="2.3.2" /></label>
        <label className="field">Distribution filename<input value={form.filename} onChange={event => setForm({ ...form, filename: event.target.value })} spellCheck={false} placeholder={DEMO.filename} /></label>
        <button type="submit" className="button primary"><Search size={17} />Find evidence</button></div>
      <button type="button" className="text-button advanced" onClick={() => setShowAddress(value => !value)} aria-expanded={showAddress}>{showAddress ? 'Hide' : 'Change'} contract address</button>
      {showAddress && <label className="field advanced-field">Ledger contract on Studio Dev<input className="mono" value={form.contract} onChange={event => setForm({ ...form, contract: event.target.value })} spellCheck={false} /></label>}
    </form>{error && <Notice error>{error}</Notice>}</section>
    {request && <Artifact key={`${artifactId(request.contract, request)}:${request.requestedAt ?? 0}`} request={request} {...props} />}
  </>;
}

function Artifact({ request, saved, toggleSaved, ...props }) {
  const { contract, version, filename } = request;
  const artifact = { version, filename };
  const id = artifactId(contract, artifact);
  const [selected, setSelected] = useState('');
  const current = useResource(() => getCurrent(contract, artifact), id);
  const sources = useResource(() => getSources(contract), contract);
  const head = current.data?.head;
  const observed = current.data?.observation;
  const past = useResource(() => getObservation(contract, artifact, selected), selected && selected !== head?.revision ? `${id}:${selected}` : '');
  const record = selected && selected !== head?.revision ? past.data : observed;
  const revision = selected || head?.revision;
  const pinned = saved.some(item => artifactId(item.contract, item) === id);

  return <section className="section">
    <div className="section-head artifact-head"><div><p className="eyebrow">{sources.data?.pypi_project ?? 'RELEASE LEDGER'} · {version}</p><h2>{filename}</h2><External className="subtle-link mono" href={`${EXPLORER}/address/${contract}`}>{shortHex(contract)}</External></div><div className="actions"><button className="button outline" aria-pressed={pinned} onClick={() => toggleSaved(contract, artifact)}><Star size={17} fill={pinned ? 'currentColor' : 'none'} />{pinned ? 'Watching' : 'Watch release'}</button><button className="icon-button" title="Reload finalized state" aria-label="Reload finalized state" onClick={current.refresh}><RefreshCw size={17} /></button></div></div>
    {current.error && <Notice error>{current.error} <button className="text-button" onClick={current.refresh}>Retry</button></Notice>}
    {sources.error && <Notice error>{sources.error} <button className="text-button" onClick={sources.refresh}>Retry contract bindings</button></Notice>}
    {current.loading && <Notice>Reading finalized evidence…</Notice>}
    {head && !observed && <Notice>This file has no finalized observation. Publish a check to create revision 1.</Notice>}
    {head && observed && <>
      <RevisionPicker key={head.revision} latest={head.revision} selected={revision} onSelect={value => setSelected(value === head.revision ? '' : value)} />
      {past.loading && <Notice>Reading revision {selected}…</Notice>}
      {past.error && <Notice error>{past.error} <button className="text-button" onClick={past.refresh}>Retry</button></Notice>}
      {record && <Evidence {...{ artifact, contract, head, record, revision }} sources={sources.data} />}
    </>}
    {head && <div className="inspect-grid">
      {observed && <Verify key={`${head.revision}:${head.last_checked_at}`} {...{ contract, artifact, head }} />}
      {sources.data && <Publish {...props} {...{ contract, artifact, id, head }} onFinalized={() => { setSelected(''); current.refresh(); }} />}
    </div>}
  </section>;
}

function RevisionPicker({ latest, selected, onSelect }) {
  const max = BigInt(latest);
  const [page, setPage] = useState(0n);
  const newest = max - page * PAGE_SIZE;
  const revisions = Array.from({ length: Number(newest < PAGE_SIZE ? newest : PAGE_SIZE) }, (_, index) => (newest - BigInt(index)).toString());
  return <nav className="revision-bar" aria-label="Observation revisions"><strong>Revisions</strong><div className="revision-list">{revisions.map(revision => <button key={revision} className={`revision ${revision === selected ? 'selected' : ''}`} aria-pressed={revision === selected} onClick={() => onSelect(revision)}>{revision === latest ? `${revision} · Latest` : revision}</button>)}</div><div className="actions"><button className="icon-button" aria-label="Newer revisions" disabled={!page} onClick={() => setPage(value => value - 1n)}><ChevronLeft size={18} /></button><button className="icon-button" aria-label="Older revisions" disabled={newest <= PAGE_SIZE} onClick={() => setPage(value => value + 1n)}><ChevronRight size={18} /></button></div></nav>;
}

function Evidence({ artifact, contract, head, record, revision, sources }) {
  function exportEvidence() {
    const payload = { schema: 'mirror-ledger/evidence-v1', network: 'studio-dev', chainId: CHAIN_ID, contract, artifact, revision, evidence: record };
    if (revision === head.revision) payload.lastCheckedAt = head.last_checked_at;
    const link = document.createElement('a');
    const blob = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' }));
    link.href = blob;
    link.download = `${artifact.filename}.revision-${revision}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(blob), 1000);
  }
  return <div className="card evidence">
    <div className="evidence-head"><div className="actions"><Badge value={record.verdict} /><span className="muted mono">Revision {revision}</span></div><button className="button outline" onClick={exportEvidence}><ArrowDownToLine size={17} />Export JSON</button></div>
    <div className="source-grid">
      <Source title="GitHub Releases" icon={Github} sha={record.github_sha256} size={record.github_size} href={sources && `https://github.com/${sources.github_repo}/releases/tag/${sources.tag_prefix}${artifact.version}`} />
      <Source title="PyPI" icon={FileArchive} sha={record.pypi_sha256} size={record.pypi_size} href={sources && `https://pypi.org/project/${sources.pypi_project}/${artifact.version}/`} detail={record.pypi_yanked === 'true' ? 'Yanked' : 'Not yanked'} />
    </div>
    <div className="evidence-foot"><span>First observed <strong>{formatDate(record.first_checked_at)}</strong></span>{revision === head.revision && <span>Last checked <strong>{formatDate(head.last_checked_at)}</strong></span>}</div>
  </div>;
}

function Source({ title, icon: Icon, sha, size, detail, href }) {
  return <div className="source"><div className="source-title"><span className="metric-icon"><Icon size={19} /></span><h3>{title}</h3>{href && <External className="subtle-link source-external" href={href}>Source</External>}</div><p className="field-label">SHA-256</p><div className="hash-line"><code>{sha}</code><Copy value={sha} /></div><div className="source-meta"><span>{formatBytes(size)}</span>{detail && <span>{detail}</span>}</div></div>;
}

function Verify({ contract, artifact, head }) {
  const [sha, setSha] = useState('');
  const [age, setAge] = useState('24');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const generation = useRef(0);

  async function hashFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const action = ++generation.current;
    setSha(''); setResult(null); setError(''); setFileName('');
    if (file.size > MAX_FILE_BYTES) { setError('Choose a file of 128 MiB or less, or paste an externally computed digest.'); return; }
    setBusy(true);
    try {
      const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      if (action === generation.current) {
        setSha(Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join(''));
        setFileName(file.name);
      }
    } catch (error) { if (action === generation.current) setError(errorText(error)); }
    finally { if (action === generation.current) setBusy(false); event.target.value = ''; }
  }

  async function verify(event) {
    event.preventDefault();
    const digest = sha.trim().toLowerCase();
    setResult(null); setError('');
    if (!HASH.test(digest)) { setError('Enter a 64-character hexadecimal SHA-256.'); return; }
    const minimum = age === '0' ? '0' : String(Math.max(0, Math.floor(Date.now() / 1000) - Number(age) * 3600));
    const action = ++generation.current;
    setBusy(true);
    try { const match = await checkMatch(contract, artifact, digest, head.revision, minimum); if (action === generation.current) setResult({ match, minimum }); }
    catch (error) { if (action === generation.current) setError(errorText(error)); }
    finally { if (action === generation.current) setBusy(false); }
  }
  return <section className="card pad"><div className="metric-icon"><Fingerprint size={21} /></div><h2>Verify a file</h2><p className="muted">Hash a local file or paste a SHA-256 to check against the finalized head.</p>
    <form className="stack" onSubmit={verify}><label className="field">Choose a local file<input type="file" onChange={hashFile} disabled={busy} /></label>{fileName && <span className="muted">Hashed locally · {fileName}</span>}
      <label className="field">SHA-256<input className="mono" value={sha} onChange={event => { setSha(event.target.value); setResult(null); setError(''); }} disabled={busy} placeholder="64-character digest" spellCheck={false} /></label>
      <label className="field">Maximum age<select value={age} disabled={busy} onChange={event => { setAge(event.target.value); setResult(null); }}><option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option><option value="0">Any age</option></select></label>
      <button className="button primary" disabled={busy} type="submit"><Check size={17} />{busy ? 'Checking…' : 'Verify on GenLayer'}</button>
    </form>{result && <Notice error={!result.match}>{result.match ? `Verified against finalized revision ${head.revision}.` : 'The contract could not confirm this hash for the current revision and freshness threshold.'}</Notice>}{error && <Notice error>{error}</Notice>}
  </section>;
}

function Publish({ account, provider, openWallet, addTransaction, transactions, resume, id, contract, artifact, head, onFinalized }) {
  const [phase, setPhase] = useState('');
  const [error, setError] = useState('');
  const [prepared, setPrepared] = useState(null);
  const inFlight = useRef(false);
  const refreshed = useRef('');
  const latest = transactions.find(tx => tx.artifactId === id);
  const pending = latest && !latest.finalized && !latest.canceled;
  const ready = prepared && prepared.account === account && prepared.revision === head.revision;

  useEffect(() => {
    if (latest?.success && refreshed.current !== latest.hash) {
      refreshed.current = latest.hash;
      onFinalized();
    }
  }, [latest?.hash, latest?.success]);

  async function prepare() {
    if (inFlight.current || pending) return;
    inFlight.current = true;
    setError(''); setPrepared(null); setPhase('Preparing fee quote…');
    try {
      const signer = account || await openWallet();
      if (!signer) return;
      await useStudioNetwork(provider);
      const current = await getHead(contract, artifact);
      if (current.revision !== head.revision) { onFinalized(); throw new Error('Stale revision'); }
      const call = observationCall(contract, artifact, current.revision);
      const quote = await quoteObservation(makeWriter(signer, provider), call);
      setPrepared({ call, quote, account: signer, revision: current.revision });
    } catch (error) { setError(errorText(error)); }
    finally { inFlight.current = false; setPhase(''); }
  }

  async function send() {
    if (inFlight.current || pending || !ready) return;
    inFlight.current = true;
    setError(''); setPhase('Approve in your wallet…');
    let trackedHash;
    function track(hash) {
      if (!TX_HASH.test(hash || '') || hash === trackedHash) return;
      trackedHash = hash;
      addTransaction({ hash, artifactId: id, ...artifact, contract });
    }
    try {
      await useStudioNetwork(provider);
      const [signer] = await provider.request({ method: 'eth_accounts' });
      if (signer?.toLowerCase() !== prepared.account.toLowerCase()) throw new Error('The selected wallet account changed. Request a new fee quote.');
      const hash = await sendObservation(makeWriter(prepared.account, provider, track), prepared.call, prepared.quote);
      track(hash);
      setPrepared(null);
    } catch (error) {
      if (trackedHash) setPrepared(null);
      setError(errorText(error));
    }
    finally { inFlight.current = false; setPhase(''); }
  }

  return <section className="card pad"><div className="metric-icon"><ShieldCheck size={21} /></div><h2>Publish an observation</h2><p className="muted">Ask GenLayer validators to read both mirrors again. An accepted change creates a new revision after finalization.</p>
    <p className="call-meta">Expected revision <strong className="mono">{head.revision}</strong></p>
    {!pending && <div className="actions">{ready ? <><button className="button primary" onClick={send} disabled={Boolean(phase)}><Wallet size={17} />{phase || 'Sign & submit'}</button><button className="button outline" disabled={Boolean(phase)} onClick={() => setPrepared(null)}>Cancel quote</button></> : <button className="button primary" onClick={prepare} disabled={Boolean(phase)}><Wallet size={17} />{phase || (account ? 'Estimate fee' : 'Connect & estimate fee')}</button>}</div>}
    {ready && <Notice>Estimated protocol fee deposit <strong>{formatFee(prepared.quote.feeValue)}</strong>. Your wallet shows the transaction before signing.</Notice>}
    {pending && <Notice>An observation for this artifact is already being tracked.</Notice>}
    {error && <Notice error>{error}</Notice>}
    {latest && <TransactionBox tx={latest} resume={resume} />}
  </section>;
}
