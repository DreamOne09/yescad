# YesCAD

**[Try a wiring check →](https://dreamone09.github.io/yescad/?example=audit)** · [Review a finished set](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Audit.zip) · [Check rules and AI examples](CHECKS.md)

Pick a red marker to inspect a clash. Fix one wire or check the whole plan. Assign the custom layer **X13** to **Obstacle** to reveal a fifth clash. The issue list keeps an unmatched outlet and an unchecked arc visible after the four wires are rerouted.

[![Four wire clashes and a separate endpoint warning on a synthetic workshop plan](examples/audit-preview.png)](https://dreamone09.github.io/yescad/?example=audit)

**Move an outlet. Route the wire around a column. Get an editable DXF back.** YesCAD is an open-source 2D CAD engine for AI agents, built with Rust and WebAssembly. [MIT licensed](LICENSE).

[**Try auto-routing →**](https://dreamone09.github.io/yescad/?example=routing) · [Fix an existing conflict](https://dreamone09.github.io/yescad/?example=conflict) · [Download the offline app](https://github.com/DreamOne09/yescad/releases/latest/download/YesCAD.html) · [Connect an AI agent](#connect-an-ai-agent) · [繁體中文](README.zh-TW.md)

> Move P03 left 160 cm. If the cable runs through the column, take it around the column and send me the new drawing.

[![The wire from DB-1 detours around column C1 to reach the moved outlet](examples/routing-preview.png)](https://dreamone09.github.io/yescad/?example=routing)

[Input DXF](examples/routing.dxf) · [Routed DXF](examples/routed.dxf) · [A3 review PDF](examples/Routing-review.pdf) · [Delivery ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Routing.zip)

Select **Conflict** to see the proposed wire crossing C1. **Changes** shows the detour. In this synthetic workshop, the panel stays fixed and the new path clears the column by 51 mm using a 50 mm example margin. The final DXF was reopened and checked independently.

**Already have a clash?** Open the [second drawing](https://dreamone09.github.io/yescad/?example=conflict) and choose **Fix wiring**. You can also ask a connected agent to check and repair the entire drawing. Ordinary outlet moves automatically repair affected wires. The public demo uses local rules. [How routing works and what it checks](ROUTING.md).

## Keep revising in the same chat

> Move the rightmost outlet 30 cm left.
>
> Move it down another 5 cm.

[![YesCAD showing a shifted outlet, its updated wiring and the change in length](examples/wiring-preview.png)](https://dreamone09.github.io/yescad/?example=wiring)

[Original DXF](examples/wiring.dxf) · [First revision](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Wiring-R01.zip) · [Second revision](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Wiring-R02.zip) · [Final DXF](examples/wiring-revised.dxf) · [A3 review PDF](examples/Wiring-review.pdf)

The second request acts on the same outlet in the latest drawing. Its tag and wire endpoint stay together. The bend slides while the panel stays fixed. The affected run goes from **2,950 to 2,650 to 2,600 mm**. Try **Zoom to edit** to compare the detail across tabs.

**In chat**, attach the file once to an AI agent with YesCAD connected. Continue in the same conversation. **In the browser**, use the suggested second request or type your own. The public demo uses local rules. [See the verified two-turn example and how wire matching works](WIRING.md).

Automatic updates cover exact endpoint connections to named outlet blocks on recognized 2D wire paths. Unmatched outlets and new diagonals are flagged. Verify the drawing in CAD. YesCAD does not infer electrical circuits.

## Revise an existing DXF

> Move the rightmost outlet 30 cm left and rename Meeting to Studio.

[![Original office drawing with the two requested changes highlighted in green](examples/dxf-preview.png)](https://dreamone09.github.io/yescad/?example=dxf)

[Original DXF](examples/retrofit.dxf) · [Revised DXF](examples/revised.dxf) · [A3 review PDF](examples/DXF-review.pdf) · [Download both drawings and changes](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/DXF-revision.zip)

**Try it in your browser.** Compare **Original**, **Changes** and **Revised**, or drop in a text DXF up to 4 MB. Type a move or a simple text change in English or Traditional Chinese. **Download ZIP** includes the untouched original, revised DXF, three SVGs, a PDF and change records. The public page uses local rules and keeps files on your device.

**Working with an AI agent?** Attach the drawing and describe the result in your own words. A connected agent can identify objects by position, layer, block or attribute, then call YesCAD to make a revised copy. The agent handles the conversation. YesCAD checks every edited field. [See the workflow and limitations](DXF.md).

In this [second office example](examples/make-retrofit.py) there are no connected wires. The outlet moves with its tag. Only four values change in the entire file. A second “Meeting” in paper space stays untouched. The A3 review omits one ellipse, which remains in the DXF.

## Create plans and revise layouts

> Add a storage cabinet on each side of the whiteboard. Make each one 1.8 m wide and 60 cm deep. Keep all 18 seats and return the PDF and editable drawings.

[![YesCAD comparing two new storage cabinets with the original 18-seat classroom](examples/compare.png)](https://dreamone09.github.io/yescad/?example=storage)

[Original classroom](examples/Classroom-18.pdf) · [Custom A3 PDF](examples/Classroom-storage.pdf) · [Editable source](examples/Classroom-storage.plan) · [Download the custom ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-storage.zip)

**Try it in your browser.** [Open the cabinet example](https://dreamone09.github.io/yescad/?example=storage) and choose **Preview**. Switch between **Original**, **Changes** and **Final**. The A3 PDF shows the clean drawing. **Download ZIP** gives you both plans, the marked SVG, change summaries and the other drawing files. Closing the preview leaves your work untouched.

**The playground runs local rules** for these four tasks in English and Traditional Chinese. No model runs on the site. You can edit dimensions and counts or load an existing `.plan`. For the storage task, the example uses a front wall with a labelled whiteboard.

**With a connected AI agent**, describe a custom layout in your own words. The agent interprets the brief and supplies a design or writes a complete plan. YesCAD renders it and checks the DXF lengths against the Rust report. The agent verifies the result and hands you the files. You never need to look up a point ID.

| Ask for | What you can check | Download |
| --- | --- | --- |
| A 14 × 9 m office for 16 | Meeting room, pantry and a power point per desk | [PDF](examples/Office-16.pdf) · [ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Office-16.zip) |
| An 18-seat classroom, 12 × 9 m | Three rows, 1.4 m centre aisle, teacher table and whiteboard | [PDF](examples/Classroom-18.pdf) · [ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-18.zip) |
| Move the back row and its outlets forward 30 cm | Six desks and six outlets moved. Projected power routes drop from 37.246 to 35.446 m | [PDF](examples/Classroom-revision.pdf) · [ZIP with original and changes](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-revision.zip) |
| Add cabinets to the classroom | Two 1.8 × 0.6 m cabinets flanking the board, 18 desks and all routes retained | [PDF](examples/Classroom-storage.pdf) · [ZIP with original and changes](https://github.com/DreamOne09/yescad/releases/download/v0.9.0/Classroom-storage.zip) |

[Read the actual briefs, results and verification steps](ACCEPTANCE.md). All drawings are concepts for discussion. Check site dimensions and engineering requirements independently.

Try **Review a 3-point example** in the [playground](https://dreamone09.github.io/yescad/). Compare the original and proposed drawings, inspect the route deltas, then apply or discard all three changes. The public demo is scripted. A connected AI agent uses the same review flow through a private local session.

## Optional live review

The playground also has a review exercise using a different office. Two power points move 600 mm right and a water point moves 300 mm down.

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
git clone https://github.com/DreamOne09/yescad.git
cd yescad
node cli.mjs move example E04 1200 0
node cli.mjs examples/office.plan report
node cli.mjs inspect examples/revision.dxf
node cli.mjs objects examples/retrofit.dxf
node cli.mjs check-dxf examples/conflict.dxf 50
node cli.mjs repair examples/conflict.dxf 50
node cli.mjs revise examples/routing.dxf "Move P03 left 160 cm"
node cli.mjs revise examples/retrofit.dxf "Move the rightmost outlet 30 cm left and rename Meeting to Studio."
node cli.mjs deliver "Finish a 12-person office layout with one meeting room and a pantry"
node cli.mjs deliver "Design a 12 x 9 m classroom for 18 students in 3 rows with a 1.4 m centre aisle"
node cli.mjs revise examples/Classroom-18.plan "Move the back row of desks and outlets forward 30 cm"
node cli.mjs revise examples/Classroom-18.plan "Add a 1.8 x 0.6 m cabinet on each side of the whiteboard"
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

Use the local stdio MCP server with a compatible client. Replace the path with your checkout. On Windows, a path such as `C:/projects/yescad/mcp.mjs` works.

```json
{
  "mcpServers": {
    "yescad": {
      "command": "node",
      "args": ["/absolute/path/to/yescad/mcp.mjs"]
    }
  }
}
```

After connecting, attach your original DXF and ask for the finished files. If your client cannot pass attachments, ask it to open a private workspace. Drop in the drawing, type the request, select **Share with local agent**, then tell the agent to finish the shared DXF. The browser checks the returned ZIP against the agent's SHA-256 digest. A host can also set `YESCAD_INPUT_DIR` to a dedicated folder of approved DXFs. Keep confidential drawings off public issue trackers.

For YesCAD plans, attach your original `.plan` or ask to review changes before they are applied to a live session.

> Show me the office drawing in a private review window. Move the two power points above the meeting table 60 cm to the right. Show me the difference and wait for approval.

Open the returned address on the same machine as the MCP server. Review the proposed drawing, or load your own .plan when no review is pending. Browser edits are visible to the agent. After approving, ask the agent to read the accepted revision and export its DXF or CSV.

| Tool | What it returns |
| --- | --- |
| `read_dxf` | Current revision, last target, wire candidates, object refs, positions, layers, labels, block attributes and units. |
| `revise_dxf` | New document token for the next turn, wire lengths, drawing set and revision history. |
| `complete_project` | Send a brief with a typed `design` or custom `source`. For a desk or cabinet change, include the `original` plan or accepted `workspaceRevision` with the design. Returns the delivery summary and local file paths. |
| `open_workspace` | A private local review URL, drawing report and revision. Optionally initialize with a plan. |
| `read_workspace` | Current accepted report and review status, or the plan, DXF, SVG or CSV. |
| `propose_edit` | A reviewable batch of 1–64 moves. Supply `revision` and `moves` with id, dx and dy in mm. |
| `draft_plan` | A report, editable plan, SVG, R12 DXF or CSV from plan text. Omit `source` to try the office. |
| `move_point` | New plan, coordinates and length deltas. Try `{"id":"E04","dx":1200,"dy":0}`. |
| `inspect_dxf` | Layer inventory and model-space LINE lengths from text DXF. |

The three workspace tools share one in-memory drawing per MCP process. The [agent guide](AGENTS.md) explains how to check the result. The server does not call a language model. An external client may send your drawing to its provider. Only share authorized drawings.

Each delivery writes a fresh folder under the system temp directory. Save your copy before cleanup, or set `YESCAD_OUTPUT_DIR` in the host environment to an existing private directory. The agent cannot specify a destination path through the tool. Nothing is sent to a customer automatically.

The local review server starts only on `open_workspace`, listens on 127.0.0.1 and shuts down with the process. Keep the whole URL private. Anyone with local access and this link can read or edit the session. Export a .plan before stopping the MCP server. The hosted playground runs independently and cannot connect to your private session.

## Scope

- **Drafting.** Orthogonal walls, doors, windows, furniture, labels, points and routed links. The editor supports dragging, coordinate entry, changes to the last moved point and 30 undo steps. Export a `.plan` before closing the page.
- **Exchange.** SVG, layered ASCII R12 DXF, route CSV and JSON. Open exported DXFs in millimetres. Use the editable plan for future revisions.
- **Existing drawings.** Move supported XY objects and rename simple labels in text DXFs. A separate inventory counts model-space LINE lengths in source units. Previews simplify or omit unsupported geometry. No DWG, PDF or scan input. [Supported operations](DXF.md#limits).
- **Engineering limits.** Routing checks recognized 2D DXF objects and layers. Unrecognized obstacles, custom symbols and other views can be missed. No elevation, slope, load, material or code checks. Review drawings and quantities independently before any field use.

## Upgrading from NudgeCAD

YesCAD continues the same repository from v0.4.0. Existing `.plan` files still work. The CLI entry point `cli.mjs` and MCP entry point `mcp.mjs` are unchanged. The server now identifies itself as `yescad`. Update integrations that read the archive path to use `files["YesCAD.zip"]`. The previous `NUDGECAD_OUTPUT_DIR` variable is still accepted when `YESCAD_OUTPUT_DIR` is unset.

## Build and verify

```sh
rustup target add wasm32-unknown-unknown
node build.mjs
node --test test.mjs
node acceptance.mjs
node dxf-acceptance.mjs
```

The build uses Rust stable and Node.js 20+. It produces `dist/yescad.wasm` and a self-contained `docs/index.html`. There are no Cargo or npm dependencies to install. The [checks](https://github.com/DreamOne09/yescad/actions/workflows/checks.yml) exercise the bundled and freshly compiled engines.

If this helped you review a drawing, **star the project** or [share a small, anonymized example](https://github.com/DreamOne09/yescad/issues) of a change you want to automate.

Community v0.9.0 · [MIT](LICENSE) · Copyright © 2026 DreamOne09 · [Contribution notes](CONTRIBUTING.md)
