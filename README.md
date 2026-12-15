# NudgeCAD

**Give your agent a brief. Get a drawing set.** NudgeCAD creates a PDF, layered DXF and schedules for a floor plan in one local operation. Built with Rust and WebAssembly. [MIT licensed](LICENSE).

[**Open the playground →**](https://dreamone09.github.io/nudgecad/) · [Download the offline app](https://github.com/DreamOne09/nudgecad/releases/latest/download/NudgeCAD.html) · [Connect an AI agent](#connect-an-ai-agent) · [繁體中文](README.zh-TW.md)

> Finish a concept plan for a 12-person office. Include a meeting room, a pantry and power at every desk. Give me the PDF and editable files for my client.

[![12 workstations with individual power points, a meeting room, a pantry and route lengths on a single A3 sheet](examples/office-sheet.png)](examples/office-sheet.pdf)

[View the A3 PDF](examples/office-sheet.pdf) · [Download the eight-file example](https://github.com/DreamOne09/nudgecad/releases/download/v0.3.0/Office-12.zip)

Try **Create drawing set** in the [playground](https://dreamone09.github.io/nudgecad/). The offline template reads a desk count and optional dimensions from an English or Traditional Chinese office brief. It uses a rectangular footprint, one meeting room, one pantry and a power point at every workstation. No model is running on the website. For other room types, special constraints or an existing plan, use a connected agent.

The **complete_project** tool gives the agent paths to a PDF and ZIP, along with a summary to check. In the archive you get the A3 overview, editable .plan, DXF, SVG, a route CSV, a point CSV, JSON and notes. It checks the DXF path lengths against the Rust report before saving. The example assumes 12 × 8 m. It is a schematic for review, not an approved installation design.

Try **Review a 3-point example** in the [playground](https://dreamone09.github.io/nudgecad/). Compare the original and proposed drawings, inspect the route deltas, then apply or discard all three changes. The public demo is scripted. A connected AI agent uses the same review flow through a private local session.

## Revising an existing drawing

> Move E03 and E04 right by 600 mm. Lower W03 by 300 mm. Leave the drains alone and show me what changes before applying anything.

![Live review showing the proposed positions and all three route deltas](examples/review.png)

| System | Original | Proposed | Change |
| --- | ---: | ---: | ---: |
| Power | 17.41 m | 18.01 m | +0.60 m |
| Water | 3.66 m | 3.36 m | −0.30 m |
| Drain | 2.44 m | 2.44 m | 0 m |

The agent proposes a list of moves. Only the browser reviewer can accept or discard them. The server refuses stale revisions and keeps the last 30 accepted drawings for undo. [How we measured this example](COMPARISON.md).

## Why a text file?

A drawing revision can be one line in a pull request. Routes refer to point IDs, so the same edit changes the drawing and the schedule. The Rust core runs as WebAssembly in your browser and in Node. No account, network service, API key or third-party runtime package is needed for drafting.

```diff
-point E04 power 4600 1700
+point E04 power 5800 1700
```

Compare the [original plan](examples/office.plan), [original DXF](examples/office.dxf), [revised DXF](examples/revision.dxf) and [revised SVG](examples/revision.svg).

## Run locally

Open [the single HTML file](docs/index.html) from a downloaded copy, or use Node.js 20+ for the CLI. The repository includes the compiled WebAssembly module.

```sh
git clone https://github.com/DreamOne09/nudgecad.git
cd nudgecad
node cli.mjs move example E04 1200 0
node cli.mjs examples/office.plan report
node cli.mjs inspect examples/revision.dxf
node cli.mjs deliver "Finish a 12-person office layout with one meeting room and a pantry"
node cli.mjs deliver "Prepare a client drawing set" examples/office.plan
```

The first command after `cd` returns the edited plan and a machine-readable change summary in millimetres. To save revised files in a POSIX shell or PowerShell 7.4+ run

```sh
node cli.mjs move example E04 1200 0 plan > revised.plan
node cli.mjs revised.plan dxf > revised.dxf
node cli.mjs revised.plan csv > routes.csv
```

Use `-` for standard input. The CLI also accepts `svg`, `plan` and `report`. Invalid plans return a nonzero exit code and a JSON error on stderr. See [the plan language](FORMAT.md) for every instruction, unit and output layer.

## Connect an AI agent

Use the local stdio MCP server with a compatible client. Replace the path with your checkout. On Windows, a path such as `C:/projects/nudgecad/mcp.mjs` works.

```json
{
  "mcpServers": {
    "nudgecad": {
      "command": "node",
      "args": ["/absolute/path/to/nudgecad/mcp.mjs"]
    }
  }
}
```

After connecting, ask for the finished drawing in your own words. The agent can use the office template or write a custom plan and pass it as `source`. No browser review is required to create new files. For an interactive revision, try

> Use open_workspace and give me the local link. In that workspace, propose moving E03 and E04 right by 600 mm and W03 down by 300 mm. Report all three length deltas. Wait for my review.

Open the returned address on the same machine as the MCP server. Review the proposed drawing, or load your own .plan when no review is pending. Browser edits are visible to the agent. After approving, ask the agent to read the accepted revision and export its DXF or CSV.

| Tool | What it returns |
| --- | --- |
| `complete_project` | Pass a brief to generate the office template, add custom `source`, or provide an accepted `workspaceRevision`. Returns local paths to the PDF, ZIP and individual files. |
| `open_workspace` | A private local review URL, drawing report and revision. Optionally initialize with a plan. |
| `read_workspace` | Current accepted report and review status, or the plan, DXF, SVG or CSV. |
| `propose_edit` | A reviewable batch of 1–64 moves. Supply `revision` and `moves` with id, dx and dy in mm. |
| `draft_plan` | A report, editable plan, SVG, R12 DXF or CSV from plan text. Omit `source` to try the office. |
| `move_point` | New plan, coordinates and length deltas. Try `{"id":"E04","dx":1200,"dy":0}`. |
| `inspect_dxf` | Layer inventory and model-space LINE lengths from text DXF. |

The three workspace tools share one in-memory drawing per MCP process. The [agent guide](AGENTS.md) explains how to check the result. The server does not call a language model. An external client may send your drawing to its provider. Only share authorized drawings.

Each delivery writes a fresh folder under the system temp directory. Save your copy before cleanup, or set `NUDGECAD_OUTPUT_DIR` in the host environment to an existing private directory. The agent cannot specify a destination path through the tool. Nothing is sent to a customer automatically.

The local review server starts only on `open_workspace`, listens on 127.0.0.1 and shuts down with the process. Keep the whole URL private. Anyone with local access and this link can read or edit the session. Export a .plan before stopping the MCP server. The hosted playground runs independently and cannot connect to your private session.

## Scope

- **Drafting.** Orthogonal walls, doors, windows, furniture, labels, points and routed links. The editor supports dragging, coordinate entry, changes to the last moved point and 30 undo steps. Export a `.plan` before closing the page.
- **Exchange.** SVG, layered ASCII R12 DXF, route CSV and JSON. Open exported DXFs in millimetres. Use the editable plan for future revisions.
- **Inspection.** Existing text DXFs open as a read-only inventory. It measures the XY length of model-space LINE entities in drawing units, including lines used for symbols. It reports skipped entities. No DWG support, block expansion, polyline measurement or DXF round-trip editing.
- **Engineering limits.** For design conversations only. Lines may overlap or cross walls. No obstacle routing, elevations, slope, clearance, load calculations, material allowances or code checks. Do not use these numbers for procurement or construction.

## Build and verify

```sh
rustup target add wasm32-unknown-unknown
node build.mjs
node --test test.mjs
```

The build uses Rust stable and Node.js 20+. It produces `dist/nudgecad.wasm` and a self-contained `docs/index.html`. There are no Cargo or npm dependencies to install. The [checks](https://github.com/DreamOne09/nudgecad/actions/workflows/checks.yml) exercise the bundled and freshly compiled engines.

If this helped you review a drawing, **star the project** or [share a small, anonymized example](https://github.com/DreamOne09/nudgecad/issues) of a change you want to automate.

Community v0.3.0 · [MIT](LICENSE) · Copyright © 2026 DreamOne09 · [Contribution notes](CONTRIBUTING.md)
