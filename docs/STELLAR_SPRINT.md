# Stellar 30-Day Sprint Backlog

**Project:** Alpha Shield  
**Target network:** Stellar Testnet  
**Duration:** 30 days  
**Status:** Planning document — tasks are not complete until implementation and evidence are committed.

## Sprint objective

Deliver a reproducible Stellar Testnet proof of concept that accepts a public account address or an unsigned transaction XDR, inspects supported data, and returns an explainable risk report without requesting secrets, signing, or broadcasting transactions.

## Workstream 1 — Network adapter

- [ ] Add an explicit Stellar Testnet network configuration.
- [ ] Connect to Horizon for public account and ledger data.
- [ ] Add bounded request timeouts and clear handling for rate limits, unavailable services, and malformed responses.
- [ ] Keep network identity attached to every retrieved record.
- [ ] Add tests proving Testnet and Public Network configuration cannot be silently mixed.

**Evidence:** adapter tests, sample sanitized responses, and a documented account lookup.

## Workstream 2 — Transaction XDR

- [ ] Select and document the XDR parsing library and supported version.
- [ ] Accept unsigned transaction XDR only for the initial review workflow.
- [ ] Validate decoding, network passphrase/context, envelope type, and supported operation types.
- [ ] Normalize supported operations into Alpha Shield's internal analysis model.
- [ ] Reject malformed, unsupported, or ambiguous inputs with explicit reasons.
- [ ] Never request or persist signing secrets.

**Evidence:** fixtures for valid supported transactions, malformed XDR, unsupported operations, and wrong-network context.

## Workstream 3 — Risk analysis

- [ ] Define a versioned set of Stellar-specific findings and severity levels.
- [ ] Implement account-context checks using public data.
- [ ] Implement transaction-intent explanations for supported operations.
- [ ] Add asset/issuer context where the source data supports it.
- [ ] Preserve source, timestamp, network, and rationale for each finding.
- [ ] Represent unavailable or insufficient evidence as unknown/unassessed.
- [ ] Combine findings through the existing deterministic risk coordinator.

**Evidence:** test cases showing each finding, its evidence, and the final assessment.

## Workstream 4 — Soroban inspection

- [ ] Identify a small set of Soroban Testnet cases suitable for the sprint.
- [ ] Query Soroban RPC for supported transaction or simulation evidence.
- [ ] Record the exact limitations of the available simulation result.
- [ ] Treat simulation output as evidence, not as a safety guarantee.
- [ ] Return an explicit unassessed result when the contract interaction cannot be interpreted.

**Evidence:** at least one documented supported case, if feasible, plus an unsupported/inconclusive case. If no reliable case can be completed, document the blocker rather than claiming coverage.

## Workstream 5 — User experience and demo

- [ ] Add Stellar Testnet as a clearly labeled network option.
- [ ] Provide an account review input.
- [ ] Provide an unsigned XDR review input for supported cases.
- [ ] Display a plain-language operation summary.
- [ ] Display severity, rationale, evidence, and uncertainty.
- [ ] Make unsupported inputs and unavailable sources visible.
- [ ] Prepare a short end-to-end demonstration using public/test data.

**Evidence:** screenshots or recording, demo instructions, and reproducible sample inputs that contain no secrets.

## Suggested delivery sequence

| Period | Delivery |
|---|---|
| Days 1–7 | Testnet adapter, account lookup, XDR parser selection, fixtures |
| Days 8–14 | Supported operation normalization and first risk checks |
| Days 15–21 | Risk coordinator integration, Soroban investigation, review UI |
| Days 22–30 | Reliability tests, documentation, demo, and final evidence |

## Definition of done

A task is done only when:

- Its implementation is committed.
- Automated tests cover normal and failure paths.
- The behavior is documented.
- The result can be reproduced from the repository's instructions.
- Limitations and unsupported cases are explicit.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| Public network data is unavailable or rate-limited | Use bounded retries/timeouts, report unavailable evidence, and keep fixtures for deterministic tests. |
| XDR parsing differs by envelope or operation type | Support a documented subset first and reject unknown cases safely. |
| Soroban simulation does not expose enough information | Limit claims to observed evidence and mark inconclusive cases unassessed. |
| Risk score appears more certain than the evidence | Show individual findings, provenance, and uncertainty alongside any aggregate score. |
| Demo accidentally includes secrets | Use public addresses and unsigned test transactions only; review all artifacts before publishing. |

## Final sprint report checklist

- [ ] Implemented features and commit references
- [ ] Supported operation types and known limitations
- [ ] Test commands and results
- [ ] Stellar Testnet demo instructions
- [ ] Screenshots or demo recording
- [ ] Security boundaries and unresolved risks
- [ ] Clear statement of what remains unimplemented
