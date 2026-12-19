# Plan format

A UTF-8 file with one instruction per line. Everything after `#` is a comment. Coordinates use integer millimetres with the origin at bottom left. The parser accepts up to 64 KiB and 1,000 lines per plan.

```text
sheet 6000 4000
wall 0 0 6000 0
tag 3000 3200 A01 Studio
point E01 power 500 600
point E02 power 3200 1250
link E01 E02 x
```

This draws one wall and a 3,350 mm power route. The elbow is at (3200, 600). Use `y` instead to place the elbow at (500, 1250).

| Instruction | Meaning |
| --- | --- |
| `sheet width height` | Required first. Both dimensions must be 1000–100000 mm. |
| `wall x1 y1 x2 y2` | Horizontal or vertical centreline. Leave your own gaps for openings. |
| `window x1 y1 x2 y2` | Horizontal or vertical window span. |
| `door x y radius NE` | Hinge and swing radius in the upper right quadrant. NE opens north, EN opens east. |
| `box x1 y1 x2 y2` | Rectangle from bottom left to top right. |
| `desk x1 y1 x2 y2` | Desk group in a rectangle. |
| `seat x1 y1 x2 y2` | One workstation with a seat marker, lower left to upper right. |
| `tag x y ID label` | One word, up to 24 letters or digits including Unicode, hyphens and underscores. |
| `point ID system x y` | An endpoint in power, water or drain. Coordinates must be unique. |
| `link ID1 ID2 axis` | Connect two earlier points in one system. Start horizontally with x or vertically with y. |

Use unique, case-sensitive IDs of 1–12 ASCII letters, digits, underscores or hyphens for tags and points. Repeated links, including reversed duplicates, are rejected.

## Outputs

`complete_project` writes an A3 PDF, the plan, DXF, SVG, two schedules, JSON and a notes file. The PDF uses the ASCII space labels in the DXF. The SVG retains Unicode names. The office template supports 1–40 workstations, widths of 10–24 m and depths of 7–16 m, subject to fitting its grid. Use digits for the seat count and dimensions such as 14 x 9 m. Defaults are 12 workstations and 12 x 8 m. For larger teams it increases the default footprint. This is a fixed layout family. It does not interpret arbitrary design constraints.

The classroom template accepts 8–24 m by 6.5–16 m, up to 48 seats, 1–8 equal rows and a centre aisle of 800–3000 mm. Each side of every row must have the same number of desks. A tight grid is rejected. Defaults are 12 × 9 m, 18 desks, three rows and 1400 mm. Furniture, door and window locations and route geometry are assumptions.

In MCP, send `brief` and a [design object](examples/agent-designs.json) with whole millimetres. The host agent is responsible for checking the interpretation. If you omit both design and source, only the rule-based interpreter runs. To bypass these templates, send the complete `source`. Another option is to export the accepted `workspaceRevision`.

To move a row in a fresh copy send `original` and a design with kind `revision`, row `back` or `front` and signed `shiftMm` in ±5000 mm. The smallest or largest seat centre Y defines the row. Positive moves toward the top. Each desk must contain a single connected power point. The tool checks the swept seat bounds against other furniture, wall and window segments, door boxes and stationary points. This covers only the simple shapes in the plan. Routes, chair clearance and label collisions still need review. The ZIP includes `original.plan`, `changes.txt` and `changes.json`. A workspace export never applies edits to the live plan.

For cabinets, pass `original` and a design such as `{"kind":"storage","cabinetWidthMm":1800,"cabinetDepthMm":600,"seats":18}`. The seat count is optional and checked against the existing drawing. The supported width is 600–5000 mm and depth is 250–1500 mm. Place a single `Whiteboard` or `白板` tag inside one box in the upper half of the drawing. Use horizontal wall records at the top edge. The tool locates the two sides of the board and looks for free spans near their midpoints. It excludes occupied bounds, points, routed segments and tag anchors. It rejects ambiguous boards, existing storage along the front and drawings without two suitable spans. This 2D check does not consider heights, working clearances or actual installation conditions.

Both kinds of revision include a fourth extra file, `changes.svg`. Green outlines mark the new positions. For a move, dashed outlines mark the old desk positions. Markup is separate from the PDF, DXF and editable plan. Each archive preserves the input to that one revision.

The JSON report contains point coordinates, individual seat bounds, other normalized object bounds, label anchors, source line numbers, connectivity and per-route lengths in mm. The route CSV has one row per link and the point CSV one per point. A leading hyphen in an ID is protected with an apostrophe in CSV. Every link is counted separately even where it overlaps another.

DXF generated from a `.plan` uses ASCII R12. Set one unit to one millimetre in the receiving application. Walls are centrelines. Dimension marks consist of lines and text. Non-ASCII space names use their IDs in DXF and full labels in SVG. Separate symbols from path geometry when measuring.

| Layer | Geometry |
| --- | --- |
| A-FURN, A-WALL, A-OPEN, A-NOTE | Furniture, wall centrelines, openings and notes |
| E-POWER, P-WATER, P-DRAIN | Route LINE entities only |
| E-POWER-PT, P-WATER-PT, P-DRAIN-PT | Point symbols and identifiers |

The DXF inventory reads up to 250,000 group pairs and four million characters. The browser limits uploads to 4 MB and shows the first 500 layers. No unit conversion is performed. The inventory counts XY LINE segments in ENTITIES and skips other entities and paper-space lines. Use the schedule for route quantities in YesCAD plans.

## Revising an existing DXF

The [revision workflow](DXF.md) preserves the original DXF version and writes a copy. It reads [drawing units](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-A85E8E67-27CD-4C59-BE61-4DC9FADBE74A.htm) from `$INSUNITS` or requires confirmation before a unitless move. Offsets in whole millimetres are divided by the number of millimetres per source unit.

Each selected object is translated by modifying coordinate values in place. For [INSERT](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-28FA4CFB-9D5E-4880-9F11-36C97578252F.htm), this includes the reference and its following ATTRIB placements. For straight [LWPOLYLINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm) geometry, all vertices move. LINE endpoints and TEXT alignment coordinates move together. MTEXT direction vectors stay fixed. A plain label replacement edits group 1. The Rust writer accepts just the specified value lines, and the caller reparses the result and checks every line against the change list.

For a [verified detour](ROUTING.md), YesCAD replaces only the geometry of selected wire records after normal scalar edits. A simple [LINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-FCEF5726-53AE-4C43-B4EA-C84EB8686A66.htm) may become an open [LWPOLYLINE](https://help.autodesk.com/cloudhelp/2024/ENU/AutoCAD-DXF/files/GUID-748FC305-F3F2-4F74-825A-61F04D757A50.htm) with the same handle, owner and layer. The writer updates the subclass, vertex count and coordinate pairs. It reparses and checks the resulting records and repeats the conflict scan before delivery.

## References

The renderer follows the published [DXF group code conventions](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-89CB823D-614D-4D1E-8204-568EC72DF869.htm). The local server implements a subset of [MCP tools over stdio](https://modelcontextprotocol.io/specification/2025-06-18/server/tools).
