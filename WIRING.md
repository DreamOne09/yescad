# Keep editing the same DXF

[Try the second request](https://dreamone09.github.io/yescad/?example=wiring) · [Open the final comparison](https://dreamone09.github.io/yescad/?example=wiring&step=2) · [Get the source drawing](examples/wiring.dxf) · [View the final PDF](examples/Wiring-review.pdf)

> Move the rightmost outlet 30 cm left.
>
> Move it down another 5 cm.

The rightmost outlet in this example is P03. Its insertion point and MARK attribute move together. The other end of the wire remains at DB-1. The second request continues from the first result and keeps the original offset.

| Drawing | P03 in mm | Bend in mm | DB-1 in mm | Length of the edited path |
| --- | --- | --- | --- | ---: |
| [Original](examples/wiring.dxf) | 10600, 6800 | 10600, 6000 | 8450, 6000 | 2950 mm |
| [R01 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.7.0/Wiring-R01.zip) | 10300, 6800 | 10300, 6000 | 8450, 6000 | 2650 mm |
| [R02 ZIP](https://github.com/DreamOne09/yescad/releases/download/v0.7.0/Wiring-R02.zip) | 10300, 6750 | 10300, 6000 | 8450, 6000 | 2600 mm |

## Use it with an agent

[Connect the local MCP server](README.md#connect-an-ai-agent). Attach the drawing once and keep talking to the same agent. If attachments are unavailable, ask the agent to open a private workspace, drop in the DXF, type the first request and select **Share with local agent**. Ask the agent to finish it in chat. Keep that session open and send subsequent requests through the AI conversation. The browser verifies each returned ZIP and updates the drawing. **Stop sharing** invalidates the shared attachment. Prior exports and data already sent to the provider remain outside that control.

The public demo has no model connection. It can interpret limited English and Traditional Chinese moves and renames on your device. In the [sample](https://dreamone09.github.io/yescad/?example=wiring), click **Try “Move it down 5 cm”** or type the next move and press Enter. Switch between **Previous**, **Changes** and **Revised** with **Zoom to edit** enabled. Download before closing the browser.

## Tool sequence

1. Call `read_dxf` with a single [input](DXF.md#file-access). Inspect units, positions, object names and attributes. A wire candidate indicates the layer and entity family only. Resolve the outlet yourself. Follow `next` to read more objects.
2. Call `revise_dxf` with the returned `document`, the customer's `brief` and `edits`. For this drawing the first edit is `[{"ref":"E31","dxMm":-300}]`. Request only the outlet move. Inspect `summary.wires`, `summary.unmatched` and the change overlay before returning the files.
3. Reuse the **new document** in the response. Read it with `read_dxf` to check `revision`, `focus` and `lastEdit`. Here the second edit is `[{"ref":"E31","dyMm":-50}]`. Send the latest user message as the new brief. An ambiguous reference requires clarification. Refs from this example have no meaning in another drawing.
4. To recover a token in the same process, call `read_dxf` with `{"workspace":"current"}`, or `{"workspace":"shared"}` for the active browser attachment. A failed edit leaves the last successful token in effect. Retrying an old revision cannot overwrite a newer one. Reopening the original attachment as a new input starts over.

One session supports 50 successful revisions. Reopen the latest DXF to start a fresh session. Save outputs before closing. Automatic edits do not modify the supplied file. A separate terminal invocation starts with the file passed to that command.

## Wire matching and review

- A named INSERT containing a socket, outlet, receptacle or 插座 identifier is a candidate. The block insertion point must equal the endpoint of an open wire in model-space XY. Nearby lines and symbols with a connection port away from the insertion point require separate review.
- Supported wires are flat LINEs and open LWPOLYLINEs made of straight segments. Recognized layer examples include `E-WIRE`, `E-POWER`, `EL-WIRING`, `E-CIRCUIT`, `配線` and `電力配線`. The [layer matcher](wiring.js) lists the exact naming patterns. Custom names, closed outlines, arcs, nested geometry and unrelated layers are outside automatic matching.
- The matching endpoint follows the outlet. A free perpendicular elbow on the same layer slides along its other leg. Both representations of a shared LINE endpoint change together. The next node stays fixed. A straight run without a movable elbow can become diagonal. Check the `direct` flag in the report and the browser warning.
- Unmatched outlets are reported and move without a wire update. A recognized locked or hidden wire, ambiguous shared terminal, or collapsed or reversed leg blocks the edit. The engine does not infer circuits, create new bends, calculate cable requirements, prevent all crossings or avoid walls. Verify connections and dimensions in the source CAD application before use.

The [delivery set](DXF.md#deliverables) adds `wiring.csv` when wires change. Lengths are XY lengths of affected entities, in mm. The set of changed entities can differ between turns. Use `report.json` to review their vertices in drawing units. From the second turn, `initial.dxf` preserves the first upload, `original.dxf` holds the immediately preceding drawing and `revised.dxf` holds the latest copy. `history.json` records edits and length deltas without storing the chat transcript.

## Reproduce the example

Run `node --test test.mjs` and `node dxf-acceptance.mjs`. The latter replays two structured agent decisions through the stdio server and compares both ZIPs with the English and Traditional Chinese offline results. It checks the tool workflow independently of language model quality.

For a second check with ezdxf and pypdf installed, run `python verify_wiring.py PATH` with the result directory printed by the acceptance script. It reopens the [synthetic fixture](examples/make-wiring.py) and both outputs, audits the drawings, verifies all 40 model-space handles, measures both wire runs and checks the attribute, PDF, overlays and reports. The separate P01–P02 circuit stays at 4070 mm. Five value lines change in R01 and four in R02.

The R02 ZIP SHA-256 is `4090a4da75b6cb06c0df037ddef364f7b36e222045dc0c87748f589aee1c6d31`.
