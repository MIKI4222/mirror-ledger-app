# Mirror Ledger

Mirror Ledger is a multi-page release verification app for engineers who rely on Python wheels and source archives mirrored between GitHub Releases and PyPI. It detects inconsistent publication metadata and helps reviewers verify a local file against finalized evidence before trusting a release in a build pipeline.

The frontend reads the deployed Release Mirror Ledger Intelligent Contract for source bindings, revisions, hashes, sizes, and yank status. Users can hash a local file without uploading it, enforce a freshness threshold through `is_current_match`, export evidence, and watch artifacts. To request a new check, the app estimates the GenLayer fee, asks a browser wallet to sign `observe`, tracks the transaction through consensus, and reads the finalized revision. The leader and each validator independently retrieve both registries. The contract compares digests, sizes, and yank status before accepting any evidence.

Reviewers can open the preloaded Poetry 2.3.2 wheel without connecting a wallet, then verify its published fingerprint or try an incorrect digest. See the README for the Studio Dev write flow, the reference contract and transaction, and the Vercel build configuration.
