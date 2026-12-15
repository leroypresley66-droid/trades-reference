# Shared technical knowledge base

Each research task owns its domain JSON file. Records require stable id, source URL, edition/date, page or section, access and verification date, applicability, units, factual values or original formula, limitations, verification status, and worked tests where applicable. Keep conflicts separate. Do not publish proprietary documents, signatures or restricted text. Only independently verified records may be integrated. Existing app data is not automatically verified by migration. The integration task owns application code, version/cache updates and tests; research tasks do not edit application code. Fetch latest SHA before every write; on conflict re-read and reconcile. Track backlog, source gaps and integration status. Run existing Playwright tests where execution is available; report actual results and never claim unrun tests passed.

## Research submission gate

Prepare each register update on a dedicated research branch from fresh main. Run `node scripts/validate-reference.cjs` against the complete proposed tree before committing when execution is available. If local execution is unavailable, commit only to the isolated branch and require successful Reference validation and Field app tests on the exact PR head before merging. Never push unvalidated research directly to main. Reconcile concurrent register changes using fresh SHAs; retain evidence and limitations. Structural validation is not technical verification. Repository ruleset enforcement remains owner-dependent.

For a local preflight against main, set REFERENCE_BASE to the fetched main commit SHA when running the validator. Pull request CI compares the proposed tree with its base. Keep existing records when adding corrections or conflicting evidence. Independently validated examples must pass the executable check for their record or supply explicit actual and expected outcomes. A register merge is a research handoff. To mark an item delivered, record its source ID and blob, app tab or control, matching browser test, release commit and CI runs in the punchlist or issue #20.

## Required handoff checklist

Include these fields in the PR description or linked register record. Unknown is an explicit value, not a reason to invent a condition. Keep the register's existing schema and stable IDs; this checklist does not authorize research to edit app or control files.

| Field | Evidence required for review |
|---|---|
| Objective | One roadmap ID, field question and intended output; identify an existing handoff being repaired. |
| Source | Original publisher URL, edition/date, exact page/table/section, actual access method/date, applicability and reuse/access limits. |
| Conditions | Product/material, process, nominal size, units and all relevant gas, polarity, position, mode, extension, equipment or jurisdiction conditions. Mark unknowns. |
| Data character | Distinguish paired points, unpaired ranges, calculated averages, interpolation, reported field observations and unknowns. Deduplicate publication copies and preserve conflicts. |
| Independent check | Inputs, formula or document comparison, assumptions, expected/actual outputs, tolerance/rounding, pass/fail and executable command where available. Separate technical checks from structural validation. |
| Preservation | Fresh base/head and register blob, stable IDs changed, prior records/conflicts retained, dependency and overlap with waiting handoffs. |
| Intended consumer | Exact tab/tool/calculator or reference-card use; identify what may be displayed, what remains held, and the matching/rejection/offline tests integration must perform. No supported consumer means evidence only. |
| State and next action | Submitted, source-verified, merged, live and offline-tested evidence tracked separately. Give the specific blocker, owner/stream and next check. Green CI is not source verification or shipment. |

An integration reviewer should be able to assess the handoff without reconstructing the originating conversation. Use existing fields or a scoped review object; do not bulk rewrite unrelated records to satisfy this checklist.
