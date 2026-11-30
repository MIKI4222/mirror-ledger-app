import assert from 'node:assert/strict';
import test from 'node:test';
import { makeWriter, observationCall, formatFee, useStudioNetwork } from '../src/chain.js';
import { DEMO, DEFAULT_CONTRACT, artifactError, inspectUrl, readU64, U64_MAX } from '../src/domain.js';

test('artifact fields enforce the same boundaries as the contract', () => {
  assert.equal(artifactError(DEMO.version, DEMO.filename), '');
  assert.notEqual(artifactError('02.3.2', DEMO.filename), '');
  assert.notEqual(artifactError(DEMO.version, '../unsafe.whl'), '');
  assert.notEqual(artifactError(DEMO.version, 'README.md'), '');
});

test('revisions are encoded losslessly and amounts display without rounding', () => {
  assert.equal(readU64(String(U64_MAX)), U64_MAX);
  assert.throws(() => readU64(String(U64_MAX + 1n)));
  assert.throws(() => readU64('1e2'));
  assert.equal(observationCall(DEFAULT_CONTRACT, DEMO, '9007199254740993').args[2], 9007199254740993n);
  assert.equal(formatFee(1n), '0.000000000000000001 test GEN');
});

test('links preserve the exact artifact and non-default address', () => {
  const address = '0x' + 'a'.repeat(40);
  const url = new URL(inspectUrl(DEMO, address), 'https://example.org');
  assert.equal(url.pathname, '/inspect');
  assert.equal(url.searchParams.get('file'), DEMO.filename);
  assert.equal(url.searchParams.get('contract'), address);
});

test('wallet adds the Studio network only after its unknown-chain response', async () => {
  let configured = false;
  const calls = [];
  const provider = { async request({ method }) {
    calls.push(method);
    if (method === 'eth_chainId') return configured ? '0xf22d' : '0x1';
    if (method === 'wallet_switchEthereumChain') throw Object.assign(new Error('Unknown chain'), { code: 4902 });
    if (method === 'wallet_addEthereumChain') configured = true;
  } };
  await useStudioNetwork(provider);
  assert.deepEqual(calls, ['eth_chainId', 'wallet_switchEthereumChain', 'wallet_addEthereumChain', 'eth_chainId']);
});

test('records the Studio hash as soon as the signing provider returns', async () => {
  const hash = '0x' + 'c'.repeat(64);
  const seen = [];
  const writer = makeWriter(DEFAULT_CONTRACT, { request: async () => hash }, value => seen.push(value));
  assert.equal(await writer.request({ method: 'eth_sendTransaction', params: [] }), hash);
  assert.deepEqual(seen, [hash]);
});
