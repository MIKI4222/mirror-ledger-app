import { createClient, isSuccessful } from 'genlayer-js';
import { studioDevnet } from 'genlayer-js/chains';
import { TransactionHashVariant } from 'genlayer-js/types';
import { ADDRESS, DEFAULT_CONTRACT, readU64 } from './domain.js';

export const CHAIN_ID = studioDevnet.id;
export const RPC = studioDevnet.rpcUrls.default.http[0];
export const EXPLORER = 'https://explorer-studio-next.genlayer.com';
const configuredContract = import.meta.env?.VITE_LEDGER_CONTRACT || DEFAULT_CONTRACT;
export const CONTRACT = ADDRESS.test(configuredContract) ? configuredContract : DEFAULT_CONTRACT;
export const CONFIG_ERROR = ADDRESS.test(configuredContract) ? '' : 'VITE_LEDGER_CONTRACT must be a 20-byte address.';

export const reader = createClient({ chain: studioDevnet });

function read(address, functionName, args = []) {
  if (CONFIG_ERROR) throw new Error(CONFIG_ERROR);
  return reader.readContract({
    address, functionName, args,
    transactionHashVariant: TransactionHashVariant.LATEST_FINAL,
  });
}

export const getSources = address => read(address, 'get_sources');
export const getHead = (address, artifact) => read(address, 'get_head', [artifact.version, artifact.filename]);
export const getObservation = (address, artifact, revision) => (
  read(address, 'get_observation', [artifact.version, artifact.filename, readU64(revision)])
);
export const checkMatch = (address, artifact, sha, revision, minCheckedAt) => (
  read(address, 'is_current_match', [artifact.version, artifact.filename, sha, readU64(revision), readU64(minCheckedAt)])
);

export async function getCurrent(address, artifact) {
  const head = await getHead(address, artifact);
  const observation = head.revision === '0' ? null : await getObservation(address, artifact, head.revision);
  return { head, observation };
}

export async function connectWallet(provider) {
  if (!provider?.request) throw new Error('No browser wallet detected. Install an EIP-1193 wallet to publish an observation.');
  const [account] = await provider.request({ method: 'eth_requestAccounts' });
  if (!ADDRESS.test(account || '')) throw new Error('No wallet account was provided.');
  return account;
}

export async function useStudioNetwork(provider) {
  const chain = await provider.request({ method: 'eth_chainId' });
  if (Number(chain) === CHAIN_ID) return;
  const chainId = `0x${CHAIN_ID.toString(16)}`;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (error) {
    if (error?.code !== 4902) throw error;
    await provider.request({ method: 'wallet_addEthereumChain', params: [{
      chainId, chainName: 'GenLayer Studio Dev',
      nativeCurrency: { name: 'Test GEN', symbol: 'GEN', decimals: 18 },
      rpcUrls: [RPC], blockExplorerUrls: [EXPLORER],
    }] });
    if (Number(await provider.request({ method: 'eth_chainId' })) !== CHAIN_ID) {
      await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    }
  }
}

export function makeWriter(account, provider, onSubmitted) {
  const signingProvider = provider && onSubmitted ? {
    async request(request) {
      const result = await provider.request(request);
      // Studio uses the wallet envelope hash as its GenLayer transaction ID.
      if (request.method === 'eth_sendTransaction') onSubmitted(result);
      return result;
    },
  } : provider;
  return createClient({ chain: studioDevnet, account, ...(signingProvider ? { provider: signingProvider } : {}) });
}

export function observationCall(address, artifact, revision) {
  return { address, functionName: 'observe', args: [artifact.version, artifact.filename, readU64(revision)] };
}

export function quoteObservation(client, call) {
  return client.estimateTransactionFeesForWrite(call);
}

export function sendObservation(client, call, quote) {
  return client.writeContract({
    ...call,
    fees: {
      distribution: quote.distribution,
      messageAllocations: quote.messageAllocations,
      feeValue: quote.feeValue,
    },
  });
}

export async function readTransaction(hash) {
  const receipt = await reader.getTransaction({ hash });
  const state = receipt.lifecycle?.state;
  const status = receipt.statusName || 'PENDING';
  const finalized = state === 'finalized' || status === 'FINALIZED';
  const canceled = state === 'canceled' || status === 'CANCELED';
  return {
    status, finalized, canceled,
    success: finalized && isSuccessful(receipt),
    outcome: receipt.txExecutionResultName || receipt.lifecycle?.outcome || '',
  };
}

export function formatFee(amount) {
  const value = BigInt(amount);
  const unit = 10n ** 18n;
  const decimals = (value % unit).toString().padStart(18, '0').replace(/0+$/, '');
  return `${value / unit}${decimals ? `.${decimals}` : ''} test GEN`;
}
