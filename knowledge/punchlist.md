# Trades Reference Assistant master punch list

Baseline: December 3, 2026. Status values: pending, implemented, tested, independently validated, blocked. Do not promote without evidence. Integration owns this file; research streams own domain registers.

| ID | Owner | Status | Evidence / next action |
|---|---|---|---|
| P1-001 | All research / integration | pending | Independently verify existing register sources and applicability; defer ESAB CO2 points and other unsupported data. |
| P2-001 | Integration | tested | Optional second thickness review and draft save passed desktop and Android emulation in run 47309962491. |
| P2-002 | Integration | tested | Confirm update of matching WPS number/revision; block ambiguous historical duplicates; preserve revisions. Commit 3343f416; duplicate save regression passed run 47309962491. |
| P2-003 | Integration | tested | Portable numbering ledger and structured backup restore; backup regression passed run 47309962491; cross-device global uniqueness remains pending. |
| P2-004 | Welding research / integration | pending | Verified machine, filler, gas, thermal and technique recommendations; detailed WPS and qualification screening. |
| P3-001 | Fabrication research | pending | Validate schedule dimensions against applicable editions of B36 standards. |
| P3-002 | Fabrication research | pending | Fitting deductions, threaded/socket fittings, flange stud and wrench charts. |
| P3-003 | Integration | tested | Rolling offset shared geometry, advance and invalid-input handling; 8 focused calculation checks, 28/28 Playwright tests in run 47569101343; merged d3558099. Physical device and live deployment verification pending. |
| P4-001 | Fabrication research | pending | Advanced saddles, offsets, laterals, wyes, reducers, miters and developed lengths. |
| P5-001 | Mechanical research | pending | Prioritize commercial HVAC, chillers, boilers, hot/chilled water, radiant heating, hydronic piping, installation and commissioning; retain relevant pump, density and thermal expansion calculations. |
| P6-001 | Code research | pending | Verify lawful full-text access, edition, section and applicability. |
| P7-001 | Integration | tested | Fixed regex escaping in 416f77fe; cache synchronized in 778c0a19; run 47309962491 passed all 24 tests in 10.4 seconds. |
| P7-002 | Integration | pending | Physical Android, offline/cache, deployment, all formula and geometry tests; backup/restore compatibility. |
| P8-001 | Integration | implemented | This shared punch list. |
| P8-002 | Integration / audit | pending | Track consumed register SHAs, handoff latency, successful runs and conflicts; keep forum leads separate until corroborated. |

## Integration queue

No new numerical research integrated in this correction cycle. Verify all register provenance, prioritize pipe schedule validation, inspect new CI results and fix regressions. Keep release and cache identifiers synchronized. Local WPS numbering is not a centralized multi-device allocation service.

## December 4 validation

CI run [47309962491](https://github.com/leroypresley66-droid/trades-reference/actions/runs/47309962491): 24/24 passed, desktop Chromium and Android emulation. Physical Android, independent technical validation and live deployment remain unverified.

## December 5 release

v2.91 merged in d3558099134a0f152c6ec9d02d64c74dddd89e57. [CI 47569101343](https://github.com/leroypresley66-droid/trades-reference/actions/runs/47569101343): 28/28 passed in 14.7 seconds. Next: verify live release, resume ESAB gas-specific evidence, then WPS and pipefitting priorities. No new welding parameters integrated.

## December 6 bounded change (P2-004)

CE screening rejects combined measured chemistry above 100 wt%; six focused logic checks passed. Application commit 2a452bec; browser regression added, v2.92/cache v292 synchronized on isolated branch fix/ce-chemistry-total. No register records consumed. P2-004 remains pending overall; no qualification or preheat claims. Main baseline CI 47580486198: 28/28 passed. Release requires branch CI and deployment verification.

## December 6 v2.92 integration

PR #2 merged in 149ee0fc55b9d1f26e238c519b24a680fb5d3dc3 after exact-head CI 47620344594 passed 30/30 (16.4 s). Current main app v2.92 and cache trades-v292 verified; settings and fabrication register SHAs 58f81bc1325be112f7eb80a69ff8fe2e11e99899 and d0c4913fff45c8a4b1aee239817e4f09a2c86e51 preserved. P2-004 remains pending overall; CE validation subtask tested. Post-merge CI 47677500329 queued at inspection; live deployment and physical Android checks pending. No numerical research consumed. Next: confirm post-merge CI/deployment and continue P1/P2 source verification.

## December 6 deterministic validation (P7-002 / P8-002)

PR [#3](https://github.com/leroypresley66-droid/trades-reference/pull/3) merged in 1d950c3294208661c49e5f4cd68f21301abdce04. Exact-head 8d29f7f3: [reference validation](https://github.com/leroypresley66-droid/trades-reference/actions/runs/47696652564) 8/8 negative tests, 12 records, 20 disclosed legacy missing fields, zero structural errors; [browser regression](https://github.com/leroypresley66-droid/trades-reference/actions/runs/47696652573) 30/30 in 15.8 seconds. No application or register records changed or consumed. Structural checks do not establish technical validity. Parent statuses remain pending.

| Child milestone | Status | Next action |
|---|---|---|
| P7-002a | tested | Register structural validation and version/cache consistency; verify post-merge CI. |
| P7-002b | pending | Live deployment and physical Android/offline checks. |
| P8-002a | pending | Repair 20 legacy metadata omissions using source evidence; retire resolved exceptions. |
| P8-002b | pending | Track consumed record IDs/SHAs and workstream throughput. |
| P8-002c | pending | Confirm required-check branch protection and deployment gate availability. |

Post-merge CI and deployment verification remain outstanding at this entry. No change to technical readiness or parent statuses.
