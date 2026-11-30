# Mirror Ledger

Mirror Ledger helps Python maintainers and CI teams verify that two publication channels describe the same package artifact. Users can inspect the current GenLayer observation, compare historical revisions, verify a downloaded file locally, and request an updated observation through GenLayer consensus.

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
npm test
npm run build
```

## Review the live workflow

1. Open **Inspect**. The reference artifact is `poetry-2.3.2-py3-none-any.whl`. The source digests, sizes, and revision come from the finalized contract state.
2. Paste the fingerprint shown on the evidence card, or choose the matching wheel from a local download. Select **Any age** when reviewing an older reference record. Click **Verify on GenLayer**. The app calls `is_current_match` with the requested revision and freshness threshold. The file stays in the browser.
3. Use **Watch release** to save the artifact in this browser. Open **Watchlist** to see updated finalized state. **Export JSON** downloads the selected evidence revision with its chain and contract identifiers.
4. To refresh the ledger, connect an EIP-1193 browser wallet that can switch to Studio Dev and has test GEN. The Studio account menu has a test faucet. In **Publish an observation**, estimate the fee and inspect the quoted protocol deposit before approving the wallet request. The signed transaction calls `observe` with the last finalized revision as a concurrency guard.
5. The app tracks the hash in **Activity**. Accepted and other intermediate statuses remain provisional. After successful finalization the Inspect page refreshes the evidence. Reloading the app resumes tracked hashes, and a stalled poll can be resumed without resubmitting.

The read-only flow needs no wallet. Inspect also accepts a different Release Mirror Ledger address on the same network. Each instance is bound to a particular GitHub repository and PyPI project, so select the correct instance before inspecting a different package.

### Evidence and network

| Item | Value |
| --- | --- |
| Network | GenLayer Studio Dev, chain ID `61997` |
| RPC | `https://studio-dev.genlayer.com/api` |
| Reference address | `0xC5Ab7F944A7c642Fd620dB8f4D4D96AD4e76dfFd` |
| Contract | [Explorer](https://explorer-studio-next.genlayer.com/address/0xC5Ab7F944A7c642Fd620dB8f4D4D96AD4e76dfFd) |
| Reference `observe` | [Finalized transaction](https://explorer-studio-next.genlayer.com/tx/0xc8ef403385966531f20c3f71177a855551b144242db771365670fd926f362681) |
| App EIP-1193 smoke write | [Finalized source archive observation](https://explorer-studio-next.genlayer.com/tx/0x7a499cf3c35cce4c572ea9cad79502e9bd80820a68720ff84e4bde31bec30bb5) |

The GenLayer leader and validators independently fetch GitHub and PyPI. Consensus compares normalized SHA-256 digests, byte sizes, and the PyPI yank flag. An evidence change appends a revision. An equivalent check refreshes the timestamp. Registry errors leave the check timestamp unchanged, so consumers can enforce freshness. The exported JSON is a portable evidence record that can be checked against the contract address and revision.

The Studio preview may reset. Set `VITE_LEDGER_CONTRACT` before building to update the default wallet and read target. The reference transaction in Activity remains the original example. If the preview no longer retains it, Activity reports the unavailable receipt. A publisher can supply matching bad metadata on both registries. Use the app as a mirror-consistency check alongside publisher and provenance verification.

### Live smoke test

```sh
node scripts/live-smoke.mjs
node scripts/live-smoke.mjs --write
```

The first command reads the live ledger, checks the valid and invalid hashes and the freshness cutoff, and reads the reference transaction. `--write` also funds a disposable, in-memory signer with Studio test GEN, exercises the EIP-1193 transaction path on the Poetry source archive, waits for finalization, and reads the updated state. The write mode uses the preview faucet RPC and leaves a public test transaction. Both commands use the bundled Studio address unless `LEDGER_CONTRACT` is set.

## Deploy to Vercel

Import a Git repository containing this directory and set the Vercel project root to the directory containing `package.json`. Choose **Vite**, use Node.js 22 or later, and build with `npm run build`. The output is `dist`. `vercel.json` handles direct navigation to the four subpages. Optionally set the public `VITE_LEDGER_CONTRACT` environment variable and redeploy. There are no server-side secrets or storage dependencies.

The frontend uses React, Vite, and `genlayer-js`. Wallet signatures stay with the wallet. Watchlist and transaction tracking history use browser storage. The original contract and its independent validator tests are available in the linked repository. [Contract repository](https://github.com/MIKI4222/release-mirror-ledger) · [GenLayerJS](https://docs.genlayer.com/api-references/genlayer-js) · [Studio Dev network](https://docs.genlayer.com/developers/networks#studio-development-preview)
