# From a brief to a checked drawing set

Community v0.4.0 · 15 December 2026 · Synthetic examples · [Release downloads](https://github.com/DreamOne09/nudgecad/releases/tag/v0.4.0)

The four tasks below were run in English and Traditional Chinese. Each pair produced identical ZIP bytes. These are reproducibility checks on specific drawings. They do not establish a general language success rate or a time advantage over manual CAD.

## What actually ran

1. The host AI assistant (Codex) read the [six briefs](examples/briefs.json) and supplied [six structured requests](examples/agent-designs.json). The assistant also prepared a [custom drawing](examples/Classroom-storage.plan) from the [two additional briefs](examples/custom-briefs.json). Each call went to the local `complete_project` tool over stdio MCP.
2. The engine built each drawing and checked route lengths. For the revision the input was the saved classroom plan from that language's earlier run. A new directory held each delivery. The comparison checked every source line, affected desk, associated outlet and unchanged record.
3. The first six requests also ran through the limited offline rules. Browser testing in Chromium covered a 1440 px desktop in English and 390 px mobile viewport in Traditional Chinese, including downloading, undoing and loading a saved plan. The offline downloads matched the MCP output. The cabinet request was rejected offline in both languages.
4. Independent Python readers opened the archives, PDFs, DXFs, SVGs, CSVs, JSON and editable plans. All four ZIPs passed CRC checks. All four DXFs passed the ezdxf audit with zero errors and zero fixes. The four PDFs were rendered and visually inspected.

The public replay reads the saved AI decisions. It runs the actual server and renderer without calling a model. A new agent may make other choices. To try its interpretation, connect [your own agent](README.md#connect-an-ai-agent), give it just the original brief and any required original plan, then compare the returned files with the checks below.

## Results

| Task | Footprint | Individual desks | Connected points | Projected power | Water | Drain | DXF entities |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Office](examples/Office-16.pdf) | 14 × 9 m | 16 | 31 | 48.830 m | 3.350 m | 2.660 m | 297 |
| [Classroom](examples/Classroom-18.pdf) | 12 × 9 m | 18 | 24 | 37.246 m | 0 m | 0 m | 255 |
| [Move a row](examples/Classroom-revision.pdf) | 12 × 9 m | 18 | 24 | 35.446 m | 0 m | 0 m | 255 |
| [Custom cabinets](examples/Classroom-storage.pdf) | 12 × 9 m | 18 | 24 | 37.246 m | 0 m | 0 m | 265 |

- **Office.** The meeting room and pantry share a partition. All 16 individual desks have a distinct connected power point. Other points include route junctions and pantry services.
- **Classroom.** Three rows of six desks each leave a centred 1,400 mm gap between desk edges. A teacher table and whiteboard are at the front. There are 18 desk outlets and six routing points.
- **Revision.** The drawing top is the front. The six back-row desk centres moved from Y = 1,800 to 2,100 mm and their outlets from 2,070 to 2,370 mm. Twelve source records changed. The original is preserved byte for byte. The projected total fell by 1,800 mm. Compare [before](examples/Classroom-18.plan) and [after](examples/Classroom-revision.plan).
- **Custom drawing.** Starting again from the original classroom, the assistant placed two 1,800 × 600 mm cabinets symmetrically on the front wall. Their left edges are at X = 900 and 9,300 mm. The existing furniture and outlets stayed fixed. The [source](examples/Classroom-storage.plan) adds only a comment, two boxes and their labels. The original remains available separately.

All examples assume rectangular rooms, schematic furniture, door and window positions and illustrative routes. The drawing uses millimetres. The A3 review sheet is not to scale. Nothing here verifies site conditions, accessibility, electrical suitability, slopes, material quantities, constructability or compliance.

## Repeat the checks

Use Node.js 20 or later in the repository. Choose a new output directory. No API key is required.

```sh
node --test test.mjs
node acceptance.mjs ../nudgecad-results
```

The replay verifies the exact seat count, footprint, expected object locations, power at each desk, projected lengths, revision details and equality across the two languages. It checks the generated plan against the committed example. For each standard case it also compares the offline and MCP files.

Optional independent checks use Python with pypdf and ezdxf. Install them in a disposable virtual environment. Run the last command on the output directory or on a folder holding the four release ZIPs.

```sh
python -m pip install pypdf==6.10.0 ezdxf==1.4.5
python verify_deliveries.py ../nudgecad-results
```

The Python check compares A3 media boxes, visible text, point coordinates, cabinet edges, route totals, SVG markers, original records and difference reports. The runtime itself has no Python dependencies.

## ZIP checksums

```text
03f536fe36499deaf5c26912ceb523b2466b194a9e905498bf72aa94ddb22595  Office-16.zip
33fa4de4c8832c3fd0b338b91da32000915a51153967887815fdc1351925ff0b  Classroom-18.zip
41cb7e3448323aa496bff97bf1ce5e97cfb3baf4209645558296a1a384d7e7ce  Classroom-revision.zip
92051013d0c30df2b87ff82fe67863b99f28bb90d73bfa27408793355941e43a  Classroom-storage.zip
```
