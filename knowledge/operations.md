# Trades Reference Assistant — operating protocol (December 21, 2026)

This operational file consolidates current instructions; knowledge/README.md remains the research submission gate; knowledge/punchlist.md is the priority and historical evidence register; knowledge/research-sources.md is the candidate source directory. Completed historical release handoffs are evidence, not recurring work. Integration owns these control files. Do not change schedule, domain ownership, weekly audit or unrelated tasks.

## Dispatch and bounded execution

Make the first call to GitHub. Resolve main, read this protocol, the research README, relevant punchlist entries and assigned files, open PRs, Actions and recent issue #20 entries. Retry a transient connector failure once and record each error and actual attempt. Preserve evidence of blocked access. Inspection alone earns no productivity credit.

Convert the occurrence's scheduled timestamp to America/Chicago before selecting the stream or building the ledger key, even if execution begins early or late. Check issue #20 for that date and hour before starting. If the scheduled key exists, link the original and stop. Do not infer a missing hour from the wall clock. For a manual run, handle an open release gate first. Otherwise use the least recently productively completed stream in the ledger, retaining unknown gaps as unknown. Give each manual run its own timestamp and stream key.

Choose one roadmap objective in the assigned stream. Research may report a release issue but must stay in its register. Integration owns app, tests, cache and control files. The depth and breadth table below assigns eight general research hours. These are the remaining Chicago hours.

| Hour | Work |
|---|---|
| 01 / 13 | Regression. Resolve a required release gate or blocker first. Otherwise check one Formulas & Reference calculation against a primary source and the app, including units and a boundary case. |
| 02 / 14 | Research wire, rods or SAW wire/flux pairs in settings. |
| 03 | Verify and integrate a coherent consumables handoff from the latest completed 02, previous 14 and earlier outstanding work. |
| 08 / 12 | Integration-owned development. Build the offline consumables index at 08 and the settings calculator at 12 on isolated branches using the same data. Submit for sequential review. |
| 09 / 21 | General integration. Prioritize corrective releases and backlog at 09. Reserve 21 for verified stand-alone Codes handoffs when available after urgent gates. Keep discretionary usability work behind those priorities. |
| 11 | Integration owns welding calculator and consumables development. Coordinate with 08 and 12 on P2-S-12. Resolve one open blocker or extend verified coverage with tests. |
| 23 | Integration owns fabrication backlog recovery. Resolve a fabrication release or its blocker first, then develop one pipefitting or fabrication improvement when no eligible handoff remains. |
| 10 / 15 | Settings research only. Review SMAW/GTAW at 10 and extract one manufacturer family at 15. |
| 20 | Build one verified stand-alone B31 library handoff in Codes. Integration owns publication. |
| 22 | Validate and release one coherent consumables or calculator handoff. Coordinate with 03 through the ledger. |

At 03, reopen the original manufacturer publications. Record edition or date, page or table, product, classification, process, diameter, polarity, gas or flux, and applicable test conditions. Cross-check earlier handoffs, register records and calculator inputs. Recompute unit conversions and representative outputs. Deduplicate copies, preserve conflicting sources, and exclude unresolved values from guidance. Report each selected record as shipped or held with evidence and the reason for a hold. Test offline use and only extend rotary or duty calculations when supported.

## Queue and release ownership (P8-002b)

1. Check current main, open PR heads, outstanding push/deployment checks and the previous ledger entry. Work within the assigned stream. Handle accuracy, safety and saved-record risks first, then finish an eligible release or fix its blocker. Prioritize verified calculator work, compatible research and the oldest eligible handoffs before discretionary expansion. Record blocked items and their next action so an unrelated blocker does not stall other eligible work.
2. Batch independent source checks, comparisons and tests. Combine only changes that serve one objective. Reconcile overlapping work in isolation on fresh main. Track each originating PR, reviewed head, stable record ID and blob. Preserve distinct evidence, source conflicts, user data and regression coverage. Recheck the current file blobs before writing.
3. Apply the release gate below to each candidate. Release sequentially. Verify the merged commit's push workflows and the public files changed by the release. For app changes, test the affected workflow offline on a phone-sized browser, including saved state and rejection cases as applicable. Record physical device tests separately. A documentation-only release keeps the app version and cache.
4. Before closing an older PR, refresh its head and prove its unique work survives in the verified replacement. Compare data, logic and tests, including changes inherited through stacked branches. Link the replacement, reviewed heads and verification evidence. Keep any uncertain or unmatched work open. Do not delete branches to reduce the count.
5. Update current punchlist evidence during integration. In the same issue #20 entry, distinguish submitted, merged and live work. Record queue size, oldest eligible handoff or unknown eligibility, remaining blockers and next action. Keep pending run IDs visible. Never infer shipment from a green PR.

## Backlog recovery while the queue is above target · P8-002b

The fewer-than-10-open-PR target is a review trigger, never permission to skip a gate. Read the current queue inventory linked from the punchlist and refresh actual GitHub heads/counts before acting. Keep every scheduled hour, stream owner, depth/breadth rotation, weekly audit and December 10 reassessment unchanged.

- Research first checks existing handoffs in its assigned stream for an actionable source, accuracy, applicability or validation gap. When one exists, use the occurrence to repair or verify that handoff instead of duplicating its research or adding a discretionary product. Reuse a valid existing PR when possible; reconcile its register on fresh main and preserve all evidence. If no actionable in-stream handoff exists, continue the normal depth/breadth objective and record that decision. Do not substitute inspection-only work for an executable check or source-backed correction, and do not suppress an urgent accuracy finding or a distinct underserved field need.
- Integration first finishes a pending eligible release or its blocker. Review compatible handoffs as a batch serving one field objective; a common register alone is insufficient. Explicitly list included and held heads with reasons, release the verified subset, and proceed past an unrelated hold. Keep 03/22 consumables-only and 21 Codes priority after urgent corrections. Review stale app branches against current app/test changes even when their earlier CI was green.
- Each integration entry reports arrivals, verified releases, actual queue before/after, oldest reviewed eligible handoff, test/source holds and the next candidate. Update current punchlist labels from confirmed merge/push/live evidence; retain dated history. A candidate is not delivered. Scheduler completion, manual work and scheduled productive outcomes remain separate; do not backfill the manual December 15 09:00 implementation as an additional scheduled release.

The December 15 recovery inventory initially contained 50 heads: 46 had both prior-head CI checks green and 47 were behind reviewed main. These are dated observations, not current eligibility claims. Refresh them rather than repeatedly starting new discretionary branches. Restore normal discretionary expansion as the queue returns below target, subject to the unchanged priority and release rules.

## Accelerated review procedure · P8-002b

Use the existing integration hours. For a ready single PR, keep its branch and finish the gate. For conflicts or potential batches, start with the oldest eligible handoff and write down the one field question the release answers. Check related heads concurrently for compatible evidence. Exclude and log every hold individually. A failed or unrelated item must not keep the verified subset waiting. Never mix stream ownership or weaken a check for speed.

### Prepare a register change

From a clean, isolated checkout of freshly resolved main, use Python 3, Git and Node. Keep the plan outside the checkout. A dry run for one or more additions uses `python3 scripts/reconcile.py /tmp/plan.json`. Example input shape with placeholders to replace from current GitHub reads follows.

```json
{
  "main": "<full current main commit>",
  "domain": "procedures",
  "question": "Which crack measurement and uncertainty control the disposition?",
  "items": [
    {"pr": 139, "head": "<full reviewed PR head>", "id": "phmsa-195230-onshore-crack-disposition"}
  ]
}
```

- The helper reads public GitHub metadata, compares current main to each head, and extracts only the new record from its merge base. It checks the exact head blob, preserves the current register text and validates the complete proposed tree in a temporary clone. A green preview proves structural compatibility only. Review the reverse comparison, all dependencies and any disagreement with GitHub's historical PR file count. For edits, stacked work, changed backlogs, collisions, mixed files or uncertain dependencies, isolate the hold and reconcile manually.
- For each verified item add a `review` object with the same `question`, `approved` set to true, and nonblank `source` (URL, edition and page), `applicability`, `check` (inputs and expected vs actual) and `dependencies` (including inherited changes and conflict disposition). Never mark an unresolved item approved. Use `--export /tmp/reviewed-batch` with a new directory. The proposal and `review.json` map each PR, head, merge base, record and blob to the reviewed result. Nothing is pushed, closed or merged.
- Refresh main, the target blob and every head before applying. Discard stale proposals. Review the exact resulting diff in isolation, preserve distinct sources and conflicts, update the control files and rerun `node scripts/validate-reference.cjs`. Use one isolated combined PR for multiple verified handoffs serving that question. Link proof for each distinct change before any superseded closure under the release gate.

### Finish the same release while checks run

Use `python3 scripts/follow_release.py pull_request HEAD_SHA --minutes 20` or equivalent connector reads. After an expected-head merge, use `python3 scripts/follow_release.py push MERGE_SHA --minutes 20`. These read-only checks stop at the requested bound, a failure or completion. Exit 0 means the selected workflow summaries succeeded, 1 indicates pending or missing results, and 2 flags failed or ambiguous results. Resolve tool errors and unknowns explicitly. Use the printed job IDs for actual log reads. A summary alone never authorizes merge or proves deployment.

Use the waiting time for independent checks and release proof on this same objective. Inspect Reference validation and both Field app tests project logs, counts and the required browser-tests result. Both projects must cover the complete Playwright configuration without skips. For historical unsplit runs inspect the combined log. Refresh both directions and exact refs, then finish an eligible release in this occurrence when possible. Read main push logs and compare deployed HTTP bytes with the merged blobs. Run the affected offline workflow for app releases. If time expires, pass exact IDs and remaining steps to the next eligible slot rather than reopening the PR or restarting green checks.

### Calculator handoff

After required gates, prioritize verified records missing an app consumer. Check existing offline search, charts and calculator behavior first. Record exact IDs, conditions, source-row keys, the gap, a positive case and mismatched-condition controls in the release queue. At 08 extend the shared offline index, at 11 address a verified gap shared with calculator or consumables work, at 12 use the same reviewed data in Welding Settings, and at 03/22 review the coherent consumables release. Preserve input, saved records, exact pairs, separate estimates and the averaging SOP. Extend rotary or duty calculations only with the needed independent evidence. Keep Codes separate.

## Finalize before full CI · P8-002b

Finish source review, compatible-batch reconciliation, version/cache decisions and required control-file updates before launching the final full suite. Run the complete-tree validator and meaningful focused calculations/tests locally when available; correct observed failures before submitting the final candidate. Record unavailable local execution honestly. Avoid small follow-up edits that unnecessarily invalidate a full CI run. A necessary correction still requires a new head and fresh required checks; never reuse a prior head's passing result or weaken either workflow.

Both existing validation workflows run for every pull request, manual dispatch and push to main. A feature-branch push without a PR no longer starts a duplicate full run; open the required isolated PR to obtain the exact-head checks. Keep both workflow/job names, complete validation commands, assertions and post-merge main-push coverage intact. No path filter or successful-job substitution may bypass either required gate.

Integration-owned consumables development should extend reusable normalized data structures and shared matching/rendering adapters rather than add product-specific settings logic for each new record. Keep reviewed-record gating and explicit applicability checks. New data must not become automatic equipment settings merely because it parses. Acceptance includes exact matches, mismatched/unknown-condition rejection, unchanged input/save behavior and phone-sized offline operation. Research supplies the evidence contract in knowledge/README.md; integration supplies the app consumer and its tests in the assigned development/release window.

## Weekly delivery evidence · P8-002b

The existing Monday audit reports the following separately for each stream, using confirmed ledger/PR/deployment evidence and marking missing results unknown:

| Measure | Counting rule |
|---|---|
| Occurrences and productivity | Unique scheduled keys due, attempted and evidenced productive; manual work separate. Scheduler completion alone is not productive output. |
| Inflow and releases | New handoffs, merged handoffs, live publications and unresolved queue count; report net queue change and explicit holds. |
| Waiting time | Oldest reviewed eligible item and elapsed applicable integration windows, with eligibility basis and delay reason. Unknown eligibility is not zero wait. |
| Field availability | Which previously underserved field question became usable, exact app location, release/deployed evidence, offline test and physical-device status separately. |
| Technical integrity | Source conflicts resolved or retained, independent checks, held unsupported data, record-preservation evidence and test failures. |

Use the states submitted, source-verified, merged, live and offline-tested as separate evidence dimensions. A record may be merged without an app consumer, or a source-verified PR may still await release. Do not infer one dimension from another. Keep the December 20 seven-day inflow/release comparison and December 10 historical reassessment in the existing review; create no additional automation.

## Daily depth and breadth

| Research stream | Depth / breadth slots (Central) | Topic families for rotation |
|---|---|---|
| Codes and standards | 04 / 16 | Power and boilers, process piping, pressure vessels, structural welding, pipelines and tanks, building services. Include different job stages. |
| Welding settings | 05 / 17 | Process, base and filler material, position, equipment, manual and mechanized welding. |
| Welding procedures | 06 / 18 | Joint and material combinations, procedure records, qualification, inspection and acceptance. |
| Pipefitting and fabrication | 07 / 19 | Layout, fittings and flanges, valves, supports, material quantities. |

In the morning, resolve one field question with a consequential accuracy, applicability or validation gap. In the evening, compare the roadmap and live app with the previous seven days of issue #20. Pick an actionable question from an underserved family. Favor a never-covered or least recently served family when priorities tie. Move on from a repeated family when another has an actionable gap. If an immediate accuracy defect displaces an evening topic, record the reason and carry the topic into the next breadth slot.

Choose the format that answers the field question on a phone. An original tape-placement sketch, valve identification card, troubleshooting sequence or edition-specific checklist can be a complete deliverable. Record the evidence in the assigned register and use the existing integration and verification gates to publish it. Add the slot purpose, topic family, field question and current availability to the existing ledger entry.

The shared elbow lookup pilot closed with [PR #72](https://github.com/leroypresley66-droid/trades-reference/pull/72). Both calculators agree for the same fitting, and the rolling spool was verified left and right. After any open release gate, choose another trade need for the next discretionary development objective. Continue ordinary catalog research and reopen implementation for a concrete defect or a distinct field requirement.

The Monday audit answers **What got more accurate?** and **Which previously underserved field question can the app now answer?** Summarize each stream with evidence of released improvements, verified work awaiting integration, unresolved conflicts, and missed or unverified runs. Identify the oldest high-priority gap or waiting handoff, its age when known, and the next action. Check whether repeated topics displaced breadth work. Report quiet streams explicitly.

## Research submission
One bounded source-backed record, repair or worked example; settings owns knowledge/settings.json; procedures knowledge/procedures.json; codes knowledge/codes.json; pipefitting and fabrication knowledge/fabrication.json. Read latest register and compare stable IDs, manufacturer/product, edition, applicability, values, units and source section before adding; existing identical evidence is not new research, update only if materially corroborated or repaired; preserve conflicts. Use actual source access, exact URL, edition/date/page/section, access/verification date, units, applicability, limitations, readiness, stable ID, independent check and worked test as appropriate. No restricted/proprietary full text or private user records. Official normative text/authorized edition, exact manufacturer technical publication and controlled evidence take precedence. Forum, instructional and discovery sources lead-only; verify claims independently; no unsupported numeric defaults, inferred qualification or assumed cross-code equivalence. Review only relevant directory entries and document actual access in the assigned record or ledger; integration maintains directory status. After three failed targeted source attempts document exact URLs/errors and actionable gap or independent test within stream. Never invent access dates. Read README submission gate: dedicated branch from fresh main, reconcile current blob SHA, run complete tree validator locally if available; otherwise isolate and require exact-head CI before merge. No app/cache/punchlist changes in research.

## Welding SOP · averaging electrode and wire ranges (P2-S-12)

When two or more publications give comparable ranges, show an **averaged reference range** in the consumables index and Welding Settings. Apply the rule separately to each parameter, including current, voltage and wire feed speed.

1. Match the manufacturer, exact product, classification, process, nominal diameter and polarity. Match applicable gas or flux, position, transfer mode, extension, pass, equipment and test conditions. Confirm nominal metric equivalents from the source. Keep incompatible rows separate. If a required match is uncertain, flag it for review.
2. Normalize units first. Count each distinct publication or edition once per matching range. Equal numbers from separate editions still count. Skip duplicate copies, incomplete ranges, field observations, isolated operating points and estimates. Keep paired data intact. Do not turn separate averages into paired settings.
3. Use the same rows for both means. Divide the sum of all lower endpoints by the count and the sum of all upper endpoints by that count. Retain sums and count for recalculation. Round once for display. With one source show its published range. With none show unavailable.
4. Label the result **Calculated average** with units and count. Show the originals, source links and any conflict. Report the shared interval from the highest low to the lowest high, or **no common range** if they cross. An average can extend outside an individual source. Keep it separate from manufacturer limits, qualified procedure requirements and automatic setpoints.

For Lincoln Fleetweld 5P+ E6010, 1/8 in DCEP, the [2014 guide](https://ch-delivery.lincolnelectric.com/api/public/content/dd6f6e98d1084c66a0189b143079936f?v=a4545fb8#page=37), [2023 catalog](https://ch-delivery.lincolnelectric.com/api/public/content/f5e38ae6ebf441829d73d7b1a404818b?v=84bee2da#page=33) and [2024 European sheet](https://ch-delivery.lincolnelectric.com/api/public/content/13f303e05948499e906a5eb0ae8d63b5?v=323a8e0c#page=1) give 65–130, 75–135 and 65–130 A respectively. The low is 205/3 and the high is 395/3. Display **68.33–131.67 A calculated average** across three publications and **75–130 A shared interval**. Keep the market and revision differences visible.

## Current priorities (use latest punchlist child IDs)

The December 21 owner decision retires P5-001 and P5-M across all slots. Exclude open HVAC/hydronic handoffs from release. Reconcile older PRs on fresh main without reintroducing retired tools, data or tests. Keep pipe capacity and weight, shop calculations, welding material properties and the independent code library. Protect user job data and backups. The existing 11 and 23 hours have the assignments above.

- Settings P2-S-01..11 / P2-A-01..05: ESAB Dual Shield 7100 Ultra original C25 and CO2 tables; visually verify gas assignment, CTWD/TTW, polarity, diameter, paired values; resolve .035 WFS, .045, .052, 1/16, CORE-BRIGHT, NR-233 and MC-6 conflicts; no universal voltage correction. Industrial MIG/FCAW/MCAW, GTAW/SMAW/SAW, materials/grades, filler, gas, thermal/technique; rotary travel/deposition/arc time, explicit pass area and weld-path diameter, no assumed WPS or field defaults. Preserve known field examples and user records.
- Procedures P2-W: lawful historical WPS/PQR with material, thickness, position, filler, joint, variables, heat input and explicit qualification limits. No inference of transferability.
- Codes P6-C: edition-specific ASME BPVC/B31/B16/B36, AWS D1.1, API 1104, inspection and building codes; catalog vs accessible normative text. Do not bypass access controls.
- Fabrication P3-F/P4-F: authorized pipe schedules, OD/ID/wall/weight, fitting deductions/center-to-end, threaded/socket, flanges/studs, valves, saddles/laterals/wyes/reducers/miters/developed lengths, allowances and units. Use verified equal-OD Y quarter-line geometry; keep the conflicting printed 110° example excluded; rolling offset P3-003 already tested.
- Integration/regression P1–P8: open release gate first; then one highest priority actionable defect or independently verified record. WPS numbering/material/thickness/screening/heat input, settings, fabrication, mobile UI, cache/backup compatibility, deterministic validation. Maintain roadmap status and consumed record IDs/blob SHAs. Structural pass is not technical verification. Preserve user records.

## Release gate (integration/regression)
Read live PR, exact head, current main SHA (fetch commit main), exact-head pull_request CI and actual job logs for both Reference validation and Field app tests. Compare main/head both directions and merge base. Refresh false/unknown mergeability once; distinguish conflicts from transient metadata. Non-overlapping research-register-only base changes with green exact-head CI may merge preserving all records; relevant app/test changes or conflict require fresh isolated reconciliation and new exact-head CI. Never use stale successful tests as current. Require matching head and merge-safe paths; fresh main and PR metadata immediately before merge, expected head SHA. No repeat completed merges. Report post-merge CI with event=push (not default pull_request), actual logs/counts where available; deployment only on confirmed host with HTTP evidence, physical device verification owner-dependent. Do not claim branch protection unless verified. If pending CI, record exact run ID and next action; if safe actionable operation available do it. Integration owns app/tests/cache/punchlist/control files; synchronize version/cache on app changes, add focused independent examples and Playwright regressions, preserve user records. Documentation-only changes do not bump app version. Local unrun tests are not passes.

## Evidence and throughput
Append occurrence result as a comment to ledger issue #20 (reporting metadata only, not shared file writes); read existing comments for unique scheduled Chicago date/hour key, prevent duplicate reporting. Manual key timestamp + stream. Include roadmap ID, actual attempted tools/errors, source/test evidence, record ID and blob/commit SHA, PR/CI counts, status, next action. Classify productive, submitted pending CI, gap documented, blocked, unattempted or inspection only. A submitted evidence-backed record counts as research output but not integrated; report both. Missing result is unknown, not success. No secrets/private records. If issue access fails include complete ledger entry in response for later reconciliation. Use same format for scheduled report. Track attempts and productive outcomes against all scheduled occurrences due in the review period. Count at most one outcome per scheduled Chicago date and hour, including missed slots in the denominator. Report manual work separately. Reconcile scheduler history with ledger keys and mark missing evidence unknown. Measure duplicate research against research submissions. Count elapsed applicable integration windows from documented eligibility and record the reason for any delay. Track deployments separately from merges.

Targets are 100% accountability and attempts, at least 95% productive occurrences, at most 5% duplicate research, 100% independently verified releases, zero unsupported numerical data, fewer than 10 open PRs and release within two applicable integration windows of eligibility. Preserve all gates even when a target is missed. At the first existing integration review on or after December 20, 2026, compare the first seven days of arrivals, verified releases, superseded closures, open backlog and oldest eligible wait against the December 13 starting point. Preserve the December 10 reassessment and independent weekly audit. Scheduler completion alone does not demonstrate productive work.

## Historical release facts and current gates
PR #2 v2.92 merged 149ee0fc; push run 47677500329 success. PR #3/#4/#5/#6/#7 completed; see punchlist for evidence. All 20 original legacy omissions retired; do not reopen as active work unless new evidence. PR #18 v2.100 merged 073a4b4d; post-merge push runs 48205006091 and 48205006134 success; live deployment and v2.100 physical Android unverified. PR #19 source directory was tested on v2.99 (28/28 validator, 62/62 browser); current main v2.100 changed app/tests. Reconciled identical directory blob e71b1a2880582c9665e3c978a1f88d30fab91fe1 on fresh main for this documentation PR; require new exact-head CI. Verify live state, never repeat history as a command. Physical Android v2.94 owner-reported 7/7 only; no inference for v2.100.


## Current status and actionable review queue

Use the current delivery summary at the top of knowledge/punchlist.md and the current section of knowledge/release-queue.md before historical candidate entries. Keep submitted, technically reviewed, final candidate, merged evidence, app published and offline tested independent. Each integration review must account for included/held/superseded heads and update concrete blockers/next actions; remove completed releases from current next actions while retaining dated history. Use the queue's oldest in-scope review candidate after urgent gates, preserve21Codes and03/22consumables ownership, and do not interpret behind-main or greenCI alone as a merge decision. Carry forward a valid unchanged PR; finish content/control changes before fullCI; reconcile only evidenced relevant base/conflict changes. Cancelled checks require successful final-head checks, never a pass substitution. This clarifies reporting/review order without changing any schedule, ownership or release gate.
