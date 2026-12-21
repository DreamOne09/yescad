# Outlet moves with automatic wire detours

[Check a whole drawing](CHECKS.md) for the issue list, custom layers, measured gaps, one-wire repair and the downloadable CSV.

[Try the move](https://dreamone09.github.io/yescad/?example=routing) · [Open a drawing with a conflict](https://dreamone09.github.io/yescad/?example=conflict) · [Inspect the PDF](examples/Routing-review.pdf)

> Move P03 left 160 cm. Keep DB-1 where it is. If the cable would run through the column, take it around the column and send back the drawing.

On the [synthetic workshop drawing](examples/routing.dxf), moving the outlet and the adjacent bend would put a wire through C1. YesCAD detects the intersection, searches for an orthogonal path, writes its vertices into the DXF and checks the reloaded result. The panel and the P01–P02 circuit stay in place.

Select **Conflict** to see the rejected path in red, **Changes** for the detour in green, or **Revised** for a clean copy. **Zoom to edit** keeps the same frame across views. Download [the routed set](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Routing.zip) with the original, final DXF, PDF, SVGs, lengths and machine-readable inspection.

| Measurement | Result |
| --- | --- |
| P03 in mm | (8450, 5200) → (6850, 5200) |
| DB-1 terminal in mm | (1050, 3400) in both files |
| Candidate conflict | E20 crosses E12 on S-COLUMN |
| Final wire vertices in mm | (1050, 3400), (6479, 3400), (6479, 5200), (6850, 5200) |
| Wire centreline to C1 | 51 mm for the 50 mm drawing margin |
| Affected XY length | 9200 → 7600 mm |
| Reported conflicts | 1 in the proposed move, 0 in the exported revision |

## Check an existing drawing

Drop a text DXF into **Revise a DXF**. Review the detected obstacles, conflicts and skipped records. Set **Margin (mm)** to the project preference. The editable default of 50 mm is an example. It is not a code requirement. **Fix wiring** requests a whole-drawing repair. You can try it on [conflict.dxf](examples/conflict.dxf) or inspect the [repaired set](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Repair.zip). In that example, length stays at 7600 mm while the path changes. A clean scan needs no new file.

## With an AI agent

Connect the [local server](README.md#connect-an-ai-agent). The agent interprets the customer's request. The same deterministic Rust and JavaScript implementation handles geometry in the browser and in the MCP process. The public playground uses local commands without a hosted model.

1. Call `read_dxf`. Read `routing` alongside the current units, revision, object list and labels. Check the drawing scale and project margin. Only share drawings you have permission to process.
2. To move an outlet, call `revise_dxf` with the latest `document`, the customer's `brief`, and the requested INSERT translation in `edits`. Only for this fixture, the edit is `[{"ref":"E18","dxMm":-1600}]`. Omit the attached wire from the edit list. The default `routing` mode, `affected`, reroutes connected runs and wires covered by the moved symbol. It reports other detected conflicts without implicitly redesigning unrelated circuits.
3. For a requested whole-drawing repair, use `"routing":"all"`. Supply the move as well when requested, or omit `edits` for repair alone. Set `clearanceMm` in whole mm from 0 to 5000. The last chosen margin follows the document in the same MCP session.
4. Inspect `summary.routing.detected`, `repairs`, `conflicts` and `skipped`. Report unmatched outlets and any remaining conflicts. Deliver the DXF, PDF and ZIP. Use the new document token to continue. A rejected edit leaves the preceding token usable.
5. The report's `changedFields` counts scalar edits before routing. `repairs` records each substituted path, including the candidate and final vertices. `conflict.svg` shows the rejected proposal only. The revised DXF, PDF and clean SVG use the final path.

## What is checked

- **Wires.** The [existing outlet and layer rules](WIRING.md#wire-matching-and-review) apply. Model-space LINE and open, straight LWPOLYLINE runs are considered. The scanner checks wire intersections, self-crossings, symbol overlap and covered outlets. A single shared endpoint between wires is allowed. An XY crossing is treated as a possible clash even if elevations could differ in the field.
- **Obstacles.** Recognized layer families include WALL, PARTITION, COLUMN, COL, PILLAR, EQUIP, OBSTACLE, KEEP-OUT and NO-WIRE. Examples include `A-WALL`, `S-COLUMN`, `牆`, `柱` and `禁佈線`. Solid block names can also match. Wall paths use their segment envelopes. Closed solid paths, circles and supported block geometry use conservative rectangular bounds. This can block a usable diagonal or concave space. Custom names may be unrecognized. Keep-outs must be explicitly drawn on supported layers.
- **Margin.** The XY margin expands obstacle rectangles. It applies to wire centrelines and the visible geometry of supported outlet symbols. It does not specify wire-to-wire spacing, conduit diameter, installation tolerances or vertical separation. Wire crossings are tested separately. Avoiding another wire uses its segment bounds.
- **Routing.** The Rust search uses endpoints and candidate coordinates 1 mm beyond expanded bounds. It minimizes Manhattan length on that grid and breaks ties by bend count. Existing clear routes remain in place. A blocked LINE can become an open LWPOLYLINE with the same handle, layer and owner. Rewriting geometry requires simple records compatible with DXF 2000 or newer. The search accepts up to 128 rectangles per run and 16 replacements per operation. Complex scans have a comparison budget. Isolate a smaller area when a limit is reached.
- **Failure.** A blocked endpoint, locked wire, protected vertex data, ambiguous branch or lack of a validated path can stop the operation. No partial revision is saved. Change the requested location or input drawing if necessary. A clear result is limited to recognized and checked geometry. Review the actual DXF in the originating CAD system. No circuit analysis, material estimate, construction approval or compliance check is performed.

## Reproduce

```sh
node cli.mjs check-dxf examples/conflict.dxf 50
node cli.mjs repair examples/conflict.dxf 50
node cli.mjs revise examples/routing.dxf "Move P03 left 160 cm"
node --test test.mjs
node dxf-acceptance.mjs
```

Use a confirmed unit after the numeric margin for a unitless input. For a custom margin on a move, pass `clearanceMm` in an `apply-dxf` job with `brief` and `edits`. With ezdxf and pypdf available, run `python verify_routing.py PATH` using the directory printed by the acceptance script. This independent check audits the actual DXFs, checks handles, unchanged objects, vertices, spacing and lengths and reads the PDF and overlays.

The two committed [synthetic fixtures](examples/make-routing.py) exercise a newly introduced clash and a pre-existing clash. The tests replay structured agent decisions and local English and Traditional Chinese commands. They do not measure language model accuracy on customer files.
