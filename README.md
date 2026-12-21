# Trades Reference Assistant v2

Use Home to resume a job, log a weld pass or start a fabrication calculation. In Tools, search for welding, pipefitting and fabrication, welding procedures, automation, material calculators, formulas, codes or job records. Surface speed, torque and shaft power are in Pipefitting & Fabrication. The material shortcuts open the same calculators as Formulas & Reference.

Extract the ZIP. For Android installation, publish all files together on an HTTPS static web host. Open the hosted index.html in Chrome, then menu > Add to Home screen / Install app. Open once online before using offline. For desktop local testing run python -m http.server 8000 in this folder and open http://localhost:8000. Opening index.html directly may work but does not enable service-worker installation.
Records stay in browser storage, not in ChatGPT. Export JSON backups from My Notes regularly. Restore replaces records. Keep the same hosting origin for future updates. Existing file-based records do not automatically migrate to HTTPS. No code text or qualified welding settings are supplied. Calculations are reference only; verify governing WPS, codes and specifications.

Version 2.1: manufacturer chart presets; export existing backup before updating. No automatic migration across hosting origins. Existing keys retained.

Version 2.65: dashboard tool search, favorites, recent tools, local calculation output history (opt-out, clear, JSON export), selected fractional length outputs and keyboard focus indicators. History stores displayed output, including warnings, not validated input records. Existing notes backup remains separate. Android and offline runtime testing pending.

Version 2.66: 34 inline formula calculators with decimal and fractional inputs, explicit units, simplified equations, and fractional length results. Constants remain reference values. Formula arithmetic example tests passed; browser/device testing pending. Formula outputs are not included in automatic history yet.

Version 2.67: 33 nominal material density presets, custom density, shape-specific constants and source links. 308/308L is explicitly an unverified 304-density proxy. Published shape weights remain preferred. Browser testing pending.

Version 2.68: all 34 Formula & Reference calculators have independent input and output unit selectors. Inputs convert to original formula units; material presets retain canonical density, custom density supports metric and US units. Nine conversion tests and syntax checks passed; device testing pending. Other tabs retain their existing unit controls.

## Automated testing
GitHub Actions runs Field app tests on pushes, pull requests and manual dispatch. Playwright runs seven tests in desktop Chromium and Pixel 7 mobile emulation (14 cases), with reports and failure traces retained for 14 days. Local: npm install; npx playwright install chromium; npm test (Python 3 required). This is not physical Android testing or a deployment gate; configure required checks separately. Initial workflow result not verified.

Version 2.69: WPS 1-57-1 Rev. 4 linked production observations for 14 and 16 in STD, separate WPS recommendation and CTWD discrepancy warnings, XMT 400 ArcReach, and rotary speed equivalence calculator. No original WPS photo or signature published. Browser test results pending.

Version 2.70: matching FCAW-G calculator results include both observed production points; rotary calculator can load either point directly. Manufacturer settings remain separate; no generalized prediction from two points. Runtime tests pending.

Version 2.71: removed duplicate standalone production narrative cards from Welding and Automation; matching calculator observations, relevant warnings and rotary presets retained. Runtime verification pending.

Version 2.72: added 12 STD observation (12.750 OD, 190 s/rev, 228 A, 29 V, 405 IPM) to matching welding results and both rotary calculators. Same procedure/setup assumed pending confirmation. Syntax and arithmetic checked; runtime pending.

Version 2.73: continuous duty planning with XMT 400 ArcReach OM-295626 process/supply ratings, ambient and prior arc-on checks, optional accessory limit, complete revolutions and wire usage. No thermal trip prediction. Other model ratings retained pending exact manual review. Syntax checked; runtime pending.

Version 2.74: factory input wiring policy; removed XMT 400 upgraded 6 AWG duty option, default 200–230 V single phase. Exact factory cord and model confirmation still required; other machine rating records need individual factory configuration verification.

Version 2.75: standalone four-input continuous welding planner; wire speed mode restricted to recorded XMT 400 ArcReach FCAW-G setup, otherwise measured amps required. Factory rating planning only; no trip prediction.

Version 2.76: searchable clickable standards access portals; individual editions remain unverified and are not represented as free full text.

Version 2.77: structured preliminary WPS sheet with QW headings, layer table, HTML export and browser print, structured saved records. No qualification implied; unknowns marked to confirm. Browser print and layout testing pending.

Version 2.78: code-guided WPS development checklist, qualification route and evidence fields, missing input review, persisted and printed with draft. Completeness only; no edition-specific compliance engine or qualification certification. Runtime pending.

Version 2.79: WPS reference index with official AWS resources, partial preview, API access portal and federal regulatory references. No unverified numerical qualification rules or third-party code PDF redistribution. Syntax checked; runtime pending.

Version 2.80: 16 qualification cross-reference entries in code library and WPS review, official ASME PQR form, federal pipeline and marine regulatory overlays, AWS/API route references. Not complete code text or numerical compliance engine. Syntax checked.

Version 2.81: three-step plain-language WPS workflow, collapsed advanced code review and paperwork, visible missing-item summary, retained formatted draft and qualification checks. Syntax checked; runtime pending.

Version 2.82: historical GTAW and combination GMAW/FCAW procedure reference ranges, process/pass matching and local saved draft lookup; no automatic qualification transfer. Syntax checked; runtime pending.

Version 2.83: 27 Lincoln published paired points for NR-233 and Lincore 55, seven diameter combinations, CTWD vs ESO distinction; LANL WPS index links. No PQR verification or numerical LANL WPS import. Syntax checked; runtime pending.

Version 2.84: automatic WPS process-prefix numbering in pass order, local sequence ledger reserved on save, separate revision, new-number action. Device-local; no shared registry. Syntax and two numbering checks passed.

Version 2.85: broadened base metal list, second metal, schedule/thickness selection from existing pipe table, progression, advisory filler/gas/thermal matching for limited grades. No universal preheat or qualification claims. Syntax checked, runtime and schedule table verification pending.

Version 2.86: second thickness, one-touch limited filler/gas candidates, IIW carbon equivalent, position screening, separate duplex/superduplex reference temperatures pending supplier verification. Syntax checked; browser tests pending.
