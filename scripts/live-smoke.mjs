import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { createAccount } from 'genlayer-js';
import { CONTRACT, CHAIN_ID, reader, checkMatch, connectWallet, getCurrent, getHead, getSources, makeWriter, observationCall, quoteObservation, readTransaction, sendObservation, useStudioNetwork } from '../src/chain.js';
import { DEMO, DEMO_TX } from '../src/domain.js';

const address = process.env.LEDGER_CONTRACT || CONTRACT;
const sources = await getSources(address);
assert.equal(sources.pypi_project, 'poetry');
const { head, observation } = await getCurrent(address, DEMO);
assert.equal(observation?.verdict, 'matched');
assert.equal(await checkMatch(address, DEMO, observation.github_sha256, head.revision, head.last_checked_at), true);
assert.equal(await checkMatch(address, DEMO, '0'.repeat(64), head.revision, '0'), false);
assert.equal(await checkMatch(address, DEMO, observation.github_sha256, head.revision, String(BigInt(head.last_checked_at) + 1n)), false);
const reference = await readTransaction(DEMO_TX);
assert.equal(reference.success, true);
console.log(`Finalized read and digest checks passed for Poetry wheel revision ${head.revision}.`);

if (process.argv.includes('--write')) {
  // An isolated, in-memory test signer exercises the browser EIP-1193 code path.
  const account = createAccount();
  await reader.request({ method: 'sim_fundAccount', params: [account.address, 10] });
  const provider = {
    async request({ method, params }) {
      if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [account.address];
      if (method === 'eth_chainId') return `0x${CHAIN_ID.toString(16)}`;
      if (method !== 'eth_sendTransaction') throw new Error(`Unexpected wallet method ${method}`);
      const [tx] = params;
      const signed = await account.signTransaction({
        type: 'legacy', chainId: CHAIN_ID, to: tx.to, data: tx.data,
        value: BigInt(tx.value), gas: BigInt(tx.gas), nonce: Number(tx.nonce), gasPrice: BigInt(tx.gasPrice),
      });
      return reader.sendRawTransaction({ serializedTransaction: signed });
    },
  };
  const signer = await connectWallet(provider);
  await useStudioNetwork(provider);
  const artifact = { version: '2.3.2', filename: 'poetry-2.3.2.tar.gz' };
  const before = await getHead(address, artifact);
  const call = observationCall(address, artifact, before.revision);
  let walletHash;
  const writer = makeWriter(signer, provider, hash => { walletHash = hash; });
  const quote = await quoteObservation(writer, call);
  console.log(`Estimated protocol deposit ${quote.feeValue} wei.`);
  const hash = await sendObservation(writer, call, quote);
  assert.equal(walletHash, hash);
  console.log(`Submitted: ${hash}`);
  const deadline = Date.now() + 210_000;
  while (Date.now() < deadline) {
    const tx = await readTransaction(hash);
    console.log(`Consensus: ${tx.status}`);
    if (tx.finalized || tx.canceled) {
      assert.equal(tx.success, true, tx.outcome);
      const after = await getCurrent(address, artifact);
      assert.equal(after.observation?.verdict, 'matched');
      assert.ok(BigInt(after.head.revision) >= BigInt(before.revision));
      console.log(`Finalized source archive revision ${after.head.revision}.`);
      process.exit(0);
    }
    await delay(5000);
  }
  throw new Error(`Finalization wait elapsed. Check the submitted hash ${hash}.`);
}
