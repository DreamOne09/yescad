# NudgeCAD

**Move a point. Measure the change.** A small, local 2D CAD tool for people and AI agents working on floor plans, power, water and drainage.

[**Open the playground →**](https://dreamone09.github.io/nudgecad/) · [Download the offline app](https://github.com/DreamOne09/nudgecad/releases/latest/download/NudgeCAD.html) · [Connect an AI agent](#connect-an-ai-agent) · [繁體中文](README.zh-TW.md)

[![Drag E04 right by 1.2 m and watch the power route grow while the water and drain totals stay fixed](examples/nudge.gif)](https://dreamone09.github.io/nudgecad/)

Try dragging **E04** or press **Move E04 right 1.2 m**. The power route grows from **17.41 m to 18.61 m**. Water stays at 3.66 m and drainage at 2.44 m. Undo the edit or export a layered DXF to check the result in another tool.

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

Try asking your agent

> Move E04 1200 mm right in the NudgeCAD example. Report the length change for each system. Use the revised plan to produce an SVG and a route schedule.

| Tool | What it returns |
| --- | --- |
| `draft_plan` | A report, editable plan, SVG, R12 DXF or CSV from plan text. Omit `source` to try the office. |
| `move_point` | New plan, coordinates and length deltas. Try `{"id":"E04","dx":1200,"dy":0}`. |
| `inspect_dxf` | Layer inventory and model-space LINE lengths from text DXF. |

Calls are stateless. Pass `move_point`'s returned `plan` as the next call's `source`. The [agent guide](AGENTS.md) describes how to check an edit. The MCP server takes text, has no tool for accessing arbitrary files, and does not call a model. An external AI client may send your plan to its provider. Only share authorized drawings.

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

Community v0.1.0 · Public preview. See [contribution notes](CONTRIBUTING.md).
