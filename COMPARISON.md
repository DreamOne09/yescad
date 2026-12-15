# What changes with a live workspace?

We compared a single update on the same [office plan](examples/office.plan). Move E03 and E04 east 600 mm and W03 south 300 mm. Assume both clients already know the starting drawing. The live workspace already has a copy.

| One MCP request | UTF-8 bytes of the compact tools/call params object |
| --- | ---: |
| Send the full revised plan to draft_plan | 1,414 |
| Send three offsets and revision 1 to propose_edit | 148 |

Run `node compare.mjs` for the input sizes and route deltas. The result depends on the exact drawing, line endings, offsets and field names. The example uses LF.

In v0.1.0 the agent could construct the revised plan itself or call the stateless move_point tool once per point. We used a single full-plan request for the baseline. With a live workspace, the agent sends only the moves. The person reviews the changes in the shared browser view without transferring the revised source themselves.

In both cases the proposed geometry has 18,010 mm of power, 3,360 mm of water and 2,440 mm of drain routes. The live workspace continues to report the original lengths until acceptance.

This comparison excludes session startup, initial loading, tool schemas, JSON-RPC envelopes, responses, browser traffic, review time and model usage. It measures one request. It does not establish overall speed, token savings, drawing quality or productivity compared with other CAD software.
