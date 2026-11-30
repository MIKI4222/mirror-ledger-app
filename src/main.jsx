import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, BookOpen, CircleCheck,
  Eye, FileArchive, Fingerprint, GitBranch, Github, Layers2, ListChecks, Radio, ScanLine,
  ShieldCheck, Wallet, X,
} from 'lucide-react';
import { CHAIN_ID, CONTRACT, EXPLORER, connectWallet, getCurrent, getSources, readTransaction } from './chain.js';
import { DEMO, DEMO_TX, TX_HASH, artifactId, errorText, formatBytes, formatDate, inspectUrl, readStorage, shortHex, writeStorage } from './domain.js';
import { Badge, External, Notice, PageHeader, POLL_LIMIT, TransactionBox, useResource } from './components.jsx';
import { Inspect } from './inspect.jsx';
import './style.css';

const LINKS = [['/', 'Overview'], ['/inspect', 'Inspect'], ['/watchlist', 'Watchlist'], ['/activity', 'Activity'], ['/docs', 'Docs']];
const REPO = 'https://github.com/MIKI4222/release-mirror-ledger';
const path = window.location.pathname.replace(/\/$/, '') || '/';


function useLocalList(key) {
  const [list, setList] = useState(() => {
    const stored = readStorage(key, []);
    return Array.isArray(stored) ? stored : [];
  });
  useEffect(() => { writeStorage(key, list); }, [key, list]);
  return [list, setList];
}

function useTransactions() {
  const [transactions, setTransactions] = useLocalList('transactions');
  const pending = transactions.filter(item => !item.finalized && !item.canceled && TX_HASH.test(item.hash));
  const pendingKey = pending.map(item => `${item.hash}:${item.trackFrom}`).join(',');
  useEffect(() => {
    if (!pendingKey) return undefined;
    let closed = false;
    let timer;
    async function poll() {
      const active = pending.filter(item => Date.now() - item.trackFrom < POLL_LIMIT);
      if (!active.length) {
        setTransactions(items => [...items]);
        return;
      }
      const checked = await Promise.all(active.map(async item => {
        try { return [item, { ...await readTransaction(item.hash), pollError: '' }]; }
        catch (error) { return [item, { pollError: errorText(error) }]; }
      }));
      if (closed) return;
      setTransactions(items => items.map(item => {
        const found = checked.find(([past]) => past.hash === item.hash && past.trackFrom === item.trackFrom);
        return found ? { ...item, ...found[1] } : item;
      }));
      timer = window.setTimeout(poll, 4500);
    }
    void poll();
    return () => { closed = true; window.clearTimeout(timer); };
  }, [pendingKey, setTransactions]); // Changes to the tracked ids restart the poll.

  function addTransaction(item) {
    const trackFrom = Date.now();
    const row = { ...item, createdAt: item.createdAt ?? trackFrom, trackFrom, status: item.status || 'PENDING' };
    writeStorage('transactions', [row, ...transactions.filter(entry => entry.hash !== row.hash)]);
    setTransactions(entries => [row, ...entries.filter(entry => entry.hash !== row.hash)]);
  }
  function resume(hash) {
    setTransactions(entries => entries.map(entry => entry.hash === hash ? { ...entry, trackFrom: Date.now(), pollError: '' } : entry));
  }
  return { transactions, addTransaction, resume };
}

function Brand({ small = false }) {
  return <a className={`brand ${small ? 'small' : ''}`} href="/" aria-label="Mirror Ledger home"><img src="/mark.svg" alt="" /><span>Mirror<span className="brand-light">Ledger</span></span></a>;
}

function Shell({ account, openWallet, walletError, children }) {
  return <>
    <a href="#content" className="skip">Skip to content</a>
    <header className="site-header"><div className="wrap header-inner">
      <Brand />
      <nav aria-label="Primary navigation">{LINKS.map(([href, label]) => <a href={href} key={href} aria-current={path === href ? 'page' : undefined}>{label}</a>)}</nav>
      <div className="header-actions"><span className="network"><span className="dot" />Studio Dev</span><button className="button outline wallet" onClick={openWallet}><Wallet size={17} />{account ? shortHex(account, 6, 4) : 'Connect wallet'}</button></div>
    </div></header>
    <main id="content" className="wrap main">{walletError && <Notice error>{walletError}</Notice>}{children}</main>
    <footer><div className="wrap footer-inner"><Brand small /><span>Python release integrity on GenLayer</span><External href={REPO}><Github size={16} />Source code</External></div></footer>
  </>;
}

function HeroArt() {
  return <div className="hero-art" aria-hidden="true">
    <div className="chart-grid" /><div className="orbit orbit-outer" /><div className="orbit orbit-inner" />
    <div className="chart-line one" /><div className="chart-line two" />
    <div className="node github-node"><Github size={25} /><span>GITHUB</span></div>
    <div className="node pypi-node"><FileArchive size={24} /><span>PYPI</span></div>
    <div className="core"><div className="core-inner"><Fingerprint size={43} strokeWidth={1.4} /></div></div>
    <i className="spark spark-a" /><i className="spark spark-b" /><i className="spark spark-c" />
    <span className="diagram-label">SHA–256 / RELEASE EVIDENCE</span>
  </div>;
}

function Overview() {
  const current = useResource(() => getCurrent(CONTRACT, DEMO), `demo:${CONTRACT}`);
  const sources = useResource(() => getSources(CONTRACT), `sources:${CONTRACT}`);
  const record = current.data?.observation;
  return <>
    <section className="hero">
      <div className="hero-content">
        <p className="eyebrow hero-tag"><span className="dot" /> GenLayer release integrity</p>
        <h1>Verify the release<br />you <em>rely on.</em></h1>
        <p className="hero-copy">Compare Python packages across GitHub and PyPI. Review the evidence, check a local file, and publish a fresh observation through GenLayer consensus.</p>
        <div className="actions"><a className="button lime" href={inspectUrl(DEMO, CONTRACT)}>Inspect a release</a><a className="button hero-secondary" href="/docs">How it works</a></div>
      </div>
      <HeroArt />
    </section>
    <section className="metrics" aria-label="Deployment overview">
      <div className="metric"><div className="metric-icon"><Layers2 size={20} /></div><div><p>Publication sources</p><strong>{sources.data ? '2' : '—'}</strong><small>{sources.data ? 'GitHub Releases + PyPI' : sources.loading ? 'Reading contract bindings' : 'Bindings unavailable'}</small></div></div>
      <div className="metric"><div className="metric-icon"><GitBranch size={20} /></div><div><p>Poetry wheel revisions</p><strong>{current.data?.head.revision ?? '—'}</strong><small>Finalized contract state</small></div></div>
      <div className="metric"><div className="metric-icon"><ShieldCheck size={20} /></div><div><p>Consensus network</p><strong className="network-value">Studio Dev</strong><small>GenLayer · chain {CHAIN_ID}</small></div></div>
    </section>
    <section className="section">
      <div className="section-head"><div><p className="eyebrow">Ledger activity</p><h2>Reference observation</h2><p>Read directly from the deployed contract.</p></div><External className="subtle-link" href={`${EXPLORER}/address/${CONTRACT}`}>View contract</External></div>
      {current.error && <Notice error>{current.error} <button className="text-button" onClick={current.refresh}>Retry</button></Notice>}
      <div className="card table-card"><div className="table-wrap"><table><thead><tr><th>Artifact</th><th>Verdict</th><th>Revision</th><th>Last checked</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody><tr>
        <td><span className="file-label"><span className="file-icon"><FileArchive size={21} /></span><span><strong>Poetry {DEMO.version}</strong><small>{DEMO.filename}</small></span></span></td>
        <td>{current.data ? <Badge value={record?.verdict} /> : '—'}</td><td className="mono">{current.data?.head.revision ?? '—'}</td><td>{formatDate(current.data?.head.last_checked_at)}</td><td><a className="text-button" href={inspectUrl(DEMO, CONTRACT)}>Inspect</a></td>
      </tr></tbody></table></div></div>
      {record && <div className="record-foot"><span><CircleCheck size={15} /> {formatBytes(record.github_size)} reported by GitHub</span><span><Radio size={15} /> Live RPC read</span></div>}
    </section>
  </>;
}

function WatchEntry({ item, remove }) {
  const result = useResource(() => getCurrent(item.contract, item), artifactId(item.contract, item));
  return <tr><td><span className="file-label"><span className="file-icon"><FileArchive size={19} /></span><span><strong>{item.filename}</strong><small>{item.version} · {shortHex(item.contract)}</small></span></span></td><td>{result.error ? <button className="text-button" onClick={result.refresh} title={result.error}>Retry read</button> : result.loading ? 'Reading…' : <Badge value={result.data?.observation?.verdict} />}</td><td>{formatDate(result.data?.head.last_checked_at)}</td><td><div className="actions"><a className="text-button" href={inspectUrl(item, item.contract)}>Inspect</a><button className="icon-button" onClick={remove} aria-label={`Remove ${item.filename}`} title="Remove from watchlist"><X size={17} /></button></div></td></tr>;
}

function Watchlist({ saved, toggleSaved }) {
  return <><PageHeader eyebrow="MONITOR" title="Watchlist" description="Keep the releases you depend on in one place. Each row reads the latest finalized evidence." />
    {saved.length ? <div className="card table-card"><div className="table-wrap"><table><thead><tr><th>Artifact</th><th>Verdict</th><th>Last checked</th><th>Actions</th></tr></thead><tbody>{saved.map(item => <WatchEntry key={artifactId(item.contract, item)} item={item} remove={() => toggleSaved(item.contract, item)} />)}</tbody></table></div></div>
      : <div className="card empty"><Eye size={26} /><h2>No saved releases</h2><p>Pin an artifact in Inspect to track its latest revision here.</p><a className="button primary" href={inspectUrl(DEMO, CONTRACT)}>Inspect Poetry</a></div>}
  </>;
}

function ActivityPage({ transactions, addTransaction, resume }) {
  const [hash, setHash] = useState('');
  const [invalid, setInvalid] = useState('');
  const reference = useResource(() => readTransaction(DEMO_TX), DEMO_TX);
  return <><PageHeader eyebrow="CONSENSUS" title="Transaction activity" description="Follow a GenLayer transaction from submission through consensus and finalization." />
    <section className="card pad"><h2>Track a transaction</h2><form className="inline-form" onSubmit={event => {
      event.preventDefault(); const value = hash.trim().toLowerCase();
      if (!TX_HASH.test(value)) { setInvalid('Enter a full 0x-prefixed GenLayer transaction hash.'); return; }
      setInvalid(''); setHash('');
      if (transactions.some(tx => tx.hash === value)) resume(value); else addTransaction({ hash: value });
    }}><label className="field">Transaction hash<input className="mono" spellCheck={false} placeholder="0x…" value={hash} onChange={event => setHash(event.target.value)} /></label><button className="button primary" type="submit"><Activity size={17} />Track</button></form>{invalid && <Notice error>{invalid}</Notice>}</section>
    <section className="section"><div className="section-head"><div><h2>Tracked transactions</h2><p>Stored in this browser and resumed when you return.</p></div></div>{transactions.length ? <div className="tx-list">{transactions.map(tx => <TransactionBox key={tx.hash} tx={tx} resume={resume} />)}</div> : <div className="card empty compact"><ListChecks size={24} /><p>Transactions you submit or track will appear here.</p></div>}</section>
    <section className="section"><div className="section-head"><div><h2>Reference run</h2><p>The Poetry observation submitted in GenLayer Studio.</p></div></div>{reference.data ? <TransactionBox tx={{ ...reference.data, hash: DEMO_TX, filename: DEMO.filename, trackFrom: 0 }} resume={() => { addTransaction({ hash: DEMO_TX, filename: DEMO.filename }); }} /> : <Notice error={Boolean(reference.error)}>{reference.error || 'Reading the reference receipt…'} {reference.error && <button className="text-button" onClick={reference.refresh}>Retry</button>}</Notice>}</section>
  </>;
}

function Docs() {
  return <><PageHeader eyebrow="REFERENCE" title="How evidence works" description="From independent registry reads to a finalized, reusable release record." />
    <div className="docs-grid">
      <article className="card pad"><div className="metric-icon"><ScanLine size={20} /></div><h2>Inspect an artifact</h2><p>Find an exact version and wheel or source archive. Inspect shows registry fingerprints, size, yank status, previous revisions, and the last successful check.</p><a className="text-button" href={inspectUrl(DEMO, CONTRACT)}>Open the Poetry wheel</a></article>
      <article className="card pad"><div className="metric-icon"><Fingerprint size={20} /></div><h2>Verify downloaded bytes</h2><p>Choose a local file or paste its SHA-256. Files are hashed in your browser. The contract checks your fingerprint, the current revision, and the minimum freshness you set.</p></article>
      <article className="card pad"><div className="metric-icon"><ShieldCheck size={20} /></div><h2>Publish a check</h2><p>Connect a browser wallet with Studio Dev test GEN. Request a fee quote, approve the transaction in your wallet, and follow it in Activity. The contract checks the expected revision before fetching either registry.</p><External className="subtle-link" href="https://studio-next.genlayer.com/">GenLayer Studio</External></article>
      <article className="card pad"><div className="metric-icon"><BookOpen size={20} /></div><h2>Understand the verdict</h2><p><strong>Matched</strong> means equal digests and byte sizes. <strong>Divergent</strong> signals a disagreement. <strong>Yanked</strong> means PyPI withdrew the file. The contract attests registry metadata. Assess artifact provenance and publisher identity independently.</p></article>
    </div>
    <section className="card pad section"><h2>Network and contract</h2><p className="muted">The reference instance is on GenLayer Studio Dev, chain {CHAIN_ID}. Preview network state can reset. Inspect can open another Release Mirror Ledger instance on the same network.</p><div className="actions"><External className="subtle-link" href={`${EXPLORER}/address/${CONTRACT}`}>Contract explorer</External><External className="subtle-link" href={REPO}>Contract source</External><External className="subtle-link" href="https://docs.genlayer.com/developers/intelligent-contracts/equivalence-principle">GenLayer consensus</External></div></section>
  </>;
}

function App() {
  const [account, setAccount] = useState('');
  const [walletError, setWalletError] = useState('');
  const [saved, setSaved] = useLocalList('watchlist');
  const activity = useTransactions();
  const provider = window.ethereum;
  useEffect(() => {
    if (!provider?.request) return undefined;
    let active = true;
    const accountsChanged = values => { if (active) setAccount(values?.[0] || ''); };
    provider.request({ method: 'eth_accounts' }).then(accountsChanged).catch(() => {});
    provider.on?.('accountsChanged', accountsChanged);
    return () => { active = false; provider.removeListener?.('accountsChanged', accountsChanged); };
  }, [provider]);
  async function openWallet() {
    setWalletError('');
    try { const address = await connectWallet(provider); setAccount(address); return address; }
    catch (error) { setWalletError(errorText(error)); return ''; }
  }
  function toggleSaved(contract, artifact) {
    const id = artifactId(contract, artifact);
    setSaved(items => items.some(item => artifactId(item.contract, item) === id)
      ? items.filter(item => artifactId(item.contract, item) !== id)
      : [{ ...artifact, contract }, ...items]);
  }
  const page = path === '/inspect' ? <Inspect {...{ account, openWallet, provider, saved, toggleSaved }} {...activity} />
    : path === '/watchlist' ? <Watchlist {...{ saved, toggleSaved }} />
      : path === '/activity' ? <ActivityPage {...activity} />
        : path === '/docs' ? <Docs /> : <Overview />;
  return <Shell {...{ account, openWallet, walletError }}>{page}</Shell>;
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
