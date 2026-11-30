export const DEFAULT_CONTRACT = '0xC5Ab7F944A7c642Fd620dB8f4D4D96AD4e76dfFd';
export const DEMO = { version: '2.3.2', filename: 'poetry-2.3.2-py3-none-any.whl' };
export const DEMO_TX = '0xc8ef403385966531f20c3f71177a855551b144242db771365670fd926f362681';
export const DEPLOY_TX = '0x2f39ae845993284ce412166bdefce39bba4ce47b6ab24d65a316498ea80c80db';
export const ADDRESS = /^0x[0-9a-f]{40}$/i;
export const TX_HASH = /^0x[0-9a-f]{64}$/i;
export const HASH = /^[0-9a-f]{64}$/i;
export const U64_MAX = 18446744073709551615n;

export function artifactError(version, filename) {
  if (!/^(?:0|[1-9][0-9]{0,5})(?:\.(?:0|[1-9][0-9]{0,5})){1,3}$/.test(version)) {
    return 'Enter a final release version such as 2.3.2.';
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(filename) || !/\.(whl|tar\.gz)$/.test(filename)) {
    return 'Enter the exact .whl or .tar.gz filename, including its extension.';
  }
  return '';
}

export function readU64(value) {
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value) || BigInt(value) > U64_MAX) {
    throw new Error('Expected a nonnegative integer within the contract’s uint64 range.');
  }
  return BigInt(value);
}

export function inspectUrl(artifact, contract = DEFAULT_CONTRACT) {
  const query = new URLSearchParams({ version: artifact.version, file: artifact.filename });
  if (contract.toLowerCase() !== DEFAULT_CONTRACT.toLowerCase()) query.set('contract', contract);
  return `/inspect?${query}`;
}

export function artifactId(contract, artifact) {
  return `${contract.toLowerCase()}/${artifact.version}/${artifact.filename}`;
}

export function readStorage(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(`mirror-ledger:${key}`));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(`mirror-ledger:${key}`, JSON.stringify(value));
  } catch {
    // The app remains usable if browser storage is restricted.
  }
}

export function formatDate(seconds) {
  if (!seconds || seconds === '0') return '—';
  return new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC',
  }).format(new Date(Number(seconds) * 1000)) + ' UTC';
}

export function formatBytes(value) {
  return `${new Intl.NumberFormat('en-US').format(BigInt(value))} B`;
}

export function shortHex(value, start = 8, end = 5) {
  return `${value.slice(0, start)}…${value.slice(-end)}`;
}

export function errorText(error) {
  const short = error?.shortMessage || error?.message || String(error);
  if (error?.code === 4001 || /user rejected|user denied/i.test(short)) return 'Wallet request was declined.';
  if (/stale revision/i.test(short)) return 'The revision changed. Reload the finalized record before submitting again.';
  if (/fetch|network|timed out|timeout/i.test(short)) return short.slice(0, 360);
  return short.split('\n').slice(0, 2).join(' ').slice(0, 360);
}
