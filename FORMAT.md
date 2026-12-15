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

The JSON report contains point coordinates, source line numbers, connectivity and per-route lengths in mm. CSV has one row per link. A leading hyphen in an ID is protected with an apostrophe in CSV. Every link is counted separately even where it overlaps another.

The DXF uses ASCII R12. Set one unit to one millimetre in the receiving application. Walls are centrelines. Dimension marks consist of lines and text. Non-ASCII space names use their IDs in DXF and full labels in SVG. Separate symbols from path geometry when measuring.

| Layer | Geometry |
| --- | --- |
| A-FURN, A-WALL, A-OPEN, A-NOTE | Furniture, wall centrelines, openings and notes |
| E-POWER, P-WATER, P-DRAIN | Route LINE entities only |
| E-POWER-PT, P-WATER-PT, P-DRAIN-PT | Point symbols and identifiers |

The DXF inventory reads up to 250,000 group pairs and four million characters. The browser limits uploads to 4 MB and shows the first 500 layers. No unit conversion is performed. The inventory counts XY LINE segments in ENTITIES and skips other entities and paper-space lines. Use the schedule for route quantities in NudgeCAD plans.

## References

The renderer follows the published [DXF group code conventions](https://help.autodesk.com/cloudhelp/2026/ENU/AutoCAD-DXF/files/GUID-89CB823D-614D-4D1E-8204-568EC72DF869.htm). The local server implements a subset of [MCP tools over stdio](https://modelcontextprotocol.io/specification/2025-06-18/server/tools).
