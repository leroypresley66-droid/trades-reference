# Pipe Trades Pro guide incorporation

Owner request: incorporate the uploaded Model 4095 guide recommendations into the app and lessons, starting with offset-to-cut-length. Preserve a stand-alone Formulas & Reference tab. Source: the owner's photos 25741.jpg through 25770.jpg and cover image-1798777671982.jpg, uploaded in this field-data thread. Reference material, not field-verified operating data. Publication edition/date not established by the cover; do not invent one.

## First delivery: offset to cut length

`offsetCutCard` lives inside `#formulas`. Its script supports simple offsets (roll zero), rolling offsets, known angle or known forward run, inches/fractions/feet notation and decimal mm, independently entered takeouts and unequal end gaps. No dimension is inferred from an LR/SR/field-cut label. Blank allowances remain unknown. Results include geometry, each deduction and reverse closure; display fractions never feed back into arithmetic. Calculator drafts and job copies reuse existing local save/reopen/backup behavior.

The optional handoff sends numeric travel and separate end deductions to the existing custom butt-weld fitter. This preserves the current spool path rather than creating another spool schema. Save the original offset calculation for the complete rise/roll/angle and source record. The fitter stores the numeric travel and deductions in its existing snapshot. These are parallel-terminal, equal-angle layouts; they do not solve unequal fitting angles or combination planes. No shrinkage or kerf deduction is implicit.

`offset-cut-lesson.html` is an original offline-capable teaching supplement with a worked example, defined variables/units, labeled sketches, fitter/QC sequence, ten fresh assessment questions, worked feedback after submission and locally retained practice results. The practice is distinct from Josh's course assessment ledger; it grants no course credit automatically.

## Guide comparisons

Tests use full-precision trigonometry and compare guide-style displayed results at nearest 1/16 inch. Actual field fitting dimensions still require their own evidence. No generic fitting table is imported from this guide.

| Printed page | Given geometry / stated deductions | Display comparison |
| --- | --- | --- |
| 24 | 24 in offset, 45° | Travel 33 15/16 in |
| 25 | 16 in offset, 27 in run | Travel 31 3/8 in; angle 30.65° |
| 26 | 10 in offset, 12 in run; displayed 3 1/4 in takeout at each end, zero gaps | Travel 15 5/8 in; cut 9 1/8 in; angle 39.81° |
| 27 | 24 in rise, 4 in roll, 45° | Travel 34 7/16 in |
| 33 | 10 in offset, 45°; known takeout 2 3/16 in at each end, zero gaps | Travel 14 1/8 in; cut 9 3/4 in |

Page 26 uses the displayed takeout as a supplied comparison value; the guide may retain greater precision internally. Agreement of rounded output does not identify a manufacturer's actual fitting. Every comparison also checks exact inch/mm equivalence. Additional independent test OC-02 uses rise 12, roll 9, run 20, takeouts 2 and 3, gaps 1/8 and 1/4 in: travel 25, cut 19.625 in (498.475 mm).

## Continued incorporation within existing work

Do not create a separate PR or tracker item for every row. Consolidate source-compatible work and verify existing coverage before adding duplicate tools. Existing independent tabs and saved records remain intact. Advance a handoff only after actual tests, checks and deployed-file verification.

| Recommendation | Current coverage / next work |
| --- | --- |
| Cut length, simple/rolling offsets, separate deductions, precision and history | Implemented in this first delivery; existing spool and named-end tools reused. |
| Factory LR/SR and field-cut distinctions | Explicit independent measured takeouts in this workflow; keep source-specific existing fitting catalogs. Extend exact supported automatic selections only with traceable dimensions. |
| Elbow inner/center/outer arcs and cutback | Existing trim/miter tools present. Next compare their definitions and examples with guide pp. 29–33, retaining actual radius and OD assumptions. Add original exercises. |
| Combination-plane entry/exit angles | Guide pp. 34–36. Subsequent geometry work: separate orthographic views, orientation and atan2 conventions, independent worked fixtures before UI. Not delivered by the equal-angle tool. |
| Fraction/metric input and rounding | This workflow supports feet/inches/fractions and mm. Extend consistent parsing to existing tools only with backward-compatibility checks. |
| Pipe properties, capacity and filled weight | Existing capacity, material-density and spool worksheet tools. Reconcile ID/OD/schedule and pipe-versus-content labels against guide pp. 43–48; retain actual material and liquid density. |
| Flow, velocity, pressure/force and pressure loss | Guide pp. 37–44 and 51 identify educational coverage. A later app phase must explicitly resolve the prior removal of mechanical/HVAC screens, navigation and scope; do not silently resurrect retired records. Verify method and temperature-dependent fluid properties and separate straight-pipe/fitting losses. No pressure-design or load approval. |
| Quantity/cost/waste estimating | Guide p. 20. Later optional estimating work: per-piece/length units, explicit kerf and trim convention, actual-versus-planned quantities. |
| Teaching sequence | Integrate measurement, geometry, fitting/gap deductions, rolling/combination layouts, elbow marking, then integrated fitter/QC scenarios into existing lessons, with fresh drawings/values and actual assessment grading. No skipped/repeated numbered lessons or fabricated mastery. |

No photographed manual pages, source artwork, private course ledgers or private learner scores are published in the repository.
