# Pipefitting implementation

The user approved the December 13 pipefitting plan. Deliver the work through the existing integration and regression gates. Keep Codes independent and retain saved jobs, spools, marks, favorites and recent tools. The screenshots establish workflow examples. Manufacturer dimensions require their own verified sources.

| Phase | Roadmap | Current delivery | Next acceptance check |
| --- | --- | --- | --- |
| 1. Named ends and allowances | P3-F-07, P4-F-08 | v2.172 candidate adds separate fitting measurement points, connections, port names and gaps. The spool saves both ends. Joint drafts use only that joint's known gap. Older combined totals remain visible with an unknown split. | Exact-head CI, public files and offline reopen. Extend the same model to unequal-gap rolling layouts in a subsequent release. |
| 2. Tee offsets and fit-up | P3-F-02, P3-F-09 | Pending. | Verify actual elbow and tee ports. Implement the planar angle check. Resolve unequal-leg tape contacts before any 90-degree surface correction. |
| 3. Visual tools and field references | P8-U-08, P8-U-09 | Pending. | Keep stable IDs and navigation. Add original named sketches and searchable references. Test favorites, recents and restored backups at 360, 390 and 412 px. |
| 4. Layout choices | P4-001, P7-T-05 | Pending. | Verify mixed angles, obstructions, insulation and any exact bender data before publishing dimensions. |
| 5. Shop sheet and practice | P3-F-07, P7-T-08 | Pending. | Confirm connection topology, fitting counts and piece origins before drawing an isometric. Keep practice records distinct. Export revisioned marks, cuts, materials, weld IDs and unresolved items. |

## First release

In Fitting takeoff and cut length, select Separate End A and End B. Identify the reference point or joint face at each end, the actual connection, and a known gap. Custom takeoffs remain measurements supplied by the operator. Catalog selection retains its existing source. Thread makeup and socket clearance remain in their effective takeoffs. Coupled connections require an effective takeoff at a confirmed reference point.

The breakdown subtracts each named takeoff and gap independently. The pipe mating face contributes zero takeoff, so its unused takeoff may remain unknown. A flange sealing face is a fitting reference point and needs the effective takeoff. A blank gap remains unknown, including when the other end is zero. Incomplete calculations can be saved as job drafts and cannot enter the saw list. Tape graduation changes the displayed fraction while full calculated precision remains saved. The diagram marks the selected tape points without exchanging End A and End B.

Combined allowance mode remains available for existing work. Old snapshots reopen in that mode. The total is never assigned to either joint without a known split. Grooved, threaded and open connections in the new mode are excluded from the weld queue. Existing backups and record status remain intact.

## Independent examples

With measured values only, a 24.5 in span, 2 and 3 in takeoffs, and gaps of 1/8 and 1/4 in produce 19.125 in, or 485.775 mm. Measuring instead from the face at A removes its 2 in deduction and gives 21.125 in. Rounding either result cannot change the saved length.

For the screenshot comparison, hypot(24,12) = 26.832815729997478 in. Measured takeoffs of 5.562 and 9.380 in and two 1/8 in gaps give 11.640815729997478 in when both reference-point deductions apply. Starting at the joint face at A gives 17.20281572999748 in. These are training comparisons and do not identify the actual fittings or authorize either fabrication cut.
