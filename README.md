# Quorumrail

An offline OpenZeppelin Governor proposal inspector. Check the exact last voting tick and diagnose quorum versus majority from a block-number or timestamp snapshot, without a wallet, account, RPC, or build.

![Quorumrail showing an active proposal at its last voting block, with quorum met but For trailing Against](assets/quorumrail-demo.jpg)

## Quick start

[Open Quorumrail.html on GitHub](Quorumrail.html), choose **Download raw file**, and open the downloaded file in a current browser. The examples are synthetic and the app works offline. No setup step is required.

In the **Block example**, block **22,610,640** is still active because the deadline is inclusive. Click **After deadline** to advance to 22,610,641. The tally then fails: For plus Abstain clears quorum, but For does not beat Against. Before close, the tool shows the exact minimum additional For weight needed if the other counts do not change.

## Inspect a real proposal snapshot

1. Choose the proposal's clock from the Governor's public `CLOCK_MODE()`. Use raw block numbers or Unix seconds, not a date picked from a block-time estimate. Read `clock()`, `proposalSnapshot(id)`, and `proposalDeadline(id)` together.
2. Use `quorum(proposalSnapshot(id))` and `proposalVotes(id)` from the same observation. Enter decimal integers without separators, in the same raw units (for example, the token's smallest vote-weight units). Do not substitute current quorum for snapshot quorum.
3. Inspect the highlighted clock and two independent tally rules. Snapshot/last-vote/after-deadline buttons change the local observation only. Use **Export JSON** to save inputs and results, or **Import JSON** to inspect a prior report. Imported results are always recomputed; the original file is not changed.

For a reproducible review, save your separate source context (network, Governor, proposal ID, and confirmed reading block). This tool does not fetch a proposal or verify what chain any value came from. Inputs stay in the page until closed unless you choose to export.

## Rules and scope

This is a narrowly scoped interpreter of the base OpenZeppelin Governor time boundaries and the GovernorCountingSimple tally rules, pinned to v5.4.0. It is designed for delegates, governance operations, and engineers checking a snapshot or preparing a reproducible bug report.

- **Pending:** observed clock is at or before snapshot. **Active:** strictly after snapshot and at or before deadline. **Closed:** after deadline. With equal snapshot and deadline, there are no active ticks.
- **Quorum:** For plus Abstain must meet or exceed the quorum. **Approval:** For must exceed Against, so a tie fails. The bar for quorum is capped at 100%; the numerical tally uses exact BigInt.
- Only unsigned decimal uint256 weights and uint48 clock values are accepted, including their limits. For plus Abstain must also fit uint256. The clock's marks are approximate pixels; the tick labels are exact.
- No executions, queues, cancellations, timelock, expiry, on-chain balances, wallet actions, live countdown, or custom rules are inferred. A successful tally is not a claim that a proposal can be executed. Read the deployed Governor's `state(id)` and implementation for that. Use the observed effective deadline for late-quorum extensions rather than calculating a standard deadline.
- A timestamp is displayed in UTC when it fits a readable calendar date. Clock changes do not convert values.

Primary references: [EIP-6372: contract clock](https://eips.ethereum.org/EIPS/eip-6372), [OpenZeppelin Governor v5.4.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/governance/Governor.sol#L128-L162), and [CountingSimple v5.4.0](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.4.0/contracts/governance/extensions/GovernorCountingSimple.sol#L30-L61).

## Build and checks

Run `node scripts/build.cjs` to regenerate the single file; `npm test` verifies the bundle and exact core cases without dependencies. To run the optional browser suite, `npm install`, then `npx playwright install chromium` and `npm run test:browser`. Alternatively set `CHROMIUM_PATH` to a compatible Chromium executable. For a downloaded copy, set `QR_ENTRY` to that file before rerunning the browser suite.

The browser suite covers the full standalone workflow from `file:` with networking disabled, including an actual export/import, keyboard and emulated touch, responsive layouts, and axe checks. It does not claim physical-device, Firefox, Safari, or screen-reader verification.

**Share:** Quorumrail is a one-file, offline Governor proposal checker: see the inclusive voting deadline, exact quorum, and why the tally passes or fails.
