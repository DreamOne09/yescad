# Inspect a drawing and fix wiring

[Open the four-bay example](https://dreamone09.github.io/yescad/?example=audit) · [Input DXF](examples/audit.dxf) · [Review PDF](examples/Audit-review.pdf) · [Completed set](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Audit.zip)

> X13 is the equipment footprint. Check the whole plan. Fix the wire to P04 first and leave the other three runs alone.

## Try it in the browser

1. Open the synthetic example. Four red pins mark wire paths through columns. Click E24 on the drawing or its entry in **Wiring review**. Select the same entry again to return to the full view.
2. Under **Layer roles**, set **X13** to **Obstacle**. This example has a second obstacle in bay 4. YesCAD now detects five conflicts on four wires. Custom assignments stay in this session. They never rename a DXF layer. When reopening the file, supply the same assignments.
3. Choose **Fix wire** on either E24 entry. Both obstacles affect the same run. Compare **Conflict** and **Changes** at the same location. E6, E12 and E18 retain their vertices. Three open conflicts remain.
4. Choose **Fix wiring** to fix the rest, or use it from the start to repair the entire drawing in one turn. The final DXF is identical. Each issue report covers the current turn. The linked ZIP was built in one turn with X13 assigned.
5. Check **Review** and **Unchecked** before handing off the files. P05 has no coincident wire endpoint. The arc E28 is outside this check. Both remain on the drawing. The clean **Revised** view and drawing downloads omit interactive markers.

## What each result means

| State | Meaning |
| --- | --- |
| Open | A supported object pair intersects or violates the plan-view obstacle envelope. One wire may have several conflicts. |
| Fixed | A pair detected on the proposed path no longer conflicts after reloading the revision. The location identifies the original problem. |
| Review | No recognized wire endpoint exactly coincides with this outlet insertion point. Other representations may be intentional. YesCAD does not infer a circuit or connect the nearest line. |
| Unchecked | A recognized object was excluded from the geometry scan. Check it manually in the original CAD system. |

**Layer roles** lists unclassified model geometry separately from the issue counts. Assign known layers to a solid obstacle, wall segments or wire paths. Existing recognized roles cannot be replaced. Some geometry can remain unsupported after assignment. See [routing limits](ROUTING.md) for supported types and the read-only cases.

**Issues CSV** exports every issue for the displayed check, across all filters and pages. The ZIP carries the final issues.csv and report.json with the layer choices, detected conflicts and repaired paths. Identifiers use the issue kind and current drawing references. They survive a reroute within this session. An external CAD export that changes object order can change identifiers.

Coordinates are in drawing units. Gap is the minimum Euclidean XY distance in millimetres between a wire centreline and the unpadded rectangular representation of a recognized obstacle. Routing expands the rectangle in both axes. A diagonal near a corner may contact this square envelope even when its Euclidean gap exceeds the margin. Contact with the envelope counts as a conflict. The example margin of 50 mm is adjustable. On the [single-column example](https://dreamone09.github.io/yescad/?example=routing), changing it to 125 mm reveals a 74 mm shortfall at the original 51 mm gap. The **Conflict** tab retains the original settings. Re-run **Fix wiring** or restore the saved check to download that revision.

## Connected agent

A connected agent can use the customer's wording and the latest document token. The public browser supports a smaller local grammar, including “Check and fix wiring conflicts” and “檢查並修正整張圖的配線”.

- Call `read_dxf` with the attachment. Examine `routing.unclassified`, `routing.issues` and the units. For this sample, pass `"layerRoles":[{"layer":"X13","role":"solid"}]` to a second read using the document token. Allowed roles are `solid`, `wall` and `wire`. Supply the complete list of up to 64 assignments. Pass an empty list to reset it.
- Use the returned document with `revise_dxf`, the user brief and `"repairRef":"E24"` to fix only the requested run. Use the actual issue's repairRef. Mixing it with other edits or full repair is rejected. A new margin, classification or drawing requires a fresh read before a targeted repair.
- Use the latest document and `"routing":"all"` for whole-drawing repair. Return the DXF, PDF, ZIP and unresolved checks. Never silently choose a different endpoint if the requested path is blocked.

Run `node --test test.mjs` and `node dxf-acceptance.mjs`. Pass the output directory to `python verify_routing.py DIRECTORY` with ezdxf and pypdf installed. The independent check reloads each drawing and verifies all four pairs of wire endpoints, five obstacle clearances, original handles, custom layer names, CSV and PDF.

These checks do not cover design approval, code compliance, vertical separation or electrical continuity.
