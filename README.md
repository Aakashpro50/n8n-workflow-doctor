# n8n Workflow Doctor

[Download ZIP](https://github.com/Aakashpro50/n8n-workflow-doctor/archive/refs/heads/main.zip) · [Open the browser demo](https://aakashpro50.github.io/workflow-doctor/) · [Offline HTML source](https://raw.githubusercontent.com/Aakashpro50/n8n-workflow-doctor/main/index.html)

**Read-only preflight and rename impact preview for one exported workflow.** Unlike FlowBrief (handover documentation) or PayloadShift (payload change analysis), Workflow Doctor focuses on integrity of the workflow graph and literal named-node dependencies before renaming, copying or handing off a workflow.

## Try it in the browser

Download the repository ZIP, extract, and open `index.html`. No install, account, server or API key. The built-in example intentionally contains one dangling connection and two reference review signals.

1. Paste or load one workflow JSON export. Click **Run preflight**.
2. Review structural blockers such as duplicate names/IDs, invalid connection maps, nonexistent nodes and malformed destination socket descriptors.
3. Inspect review signals for stale, ambiguous, disabled, note, dynamic or unsupported named references. You can optionally show original node names on screen.
4. Select a node and propose a new name. The **rename impact** preview checks exact-name collisions, counts resolved incoming/outgoing connection entries and literal named-reference patterns, and lists affected node positions. It never modifies JSON.
5. Copy or download the derived Markdown report. Original names, IDs, parameter values, code, credentials and pinned data are not echoed. Review before sharing.

## Scope and limits

Supported: single n8n workflow JSON object with `nodes` and `connections`; grouped connection types (including AI types), null output slots, numeric input indexes, exact names and IDs. Inspects node parameter strings that look like expressions and top-level JavaScript code in Code nodes; matches simple unescaped literal `$('name')`, legacy `$node['name']` and `$items('name', ...)` patterns. Does not run or parse arbitrary JavaScript/Python or resolve dynamic/escaped names. Comments, quoted examples and template text can cause false positives. Reference findings are **review signals**, not proven runtime errors. A resolved reference may still be unavailable in a specific execution branch.

The tool does not validate current installed node schemas/types/versions, credential validity, actual socket counts, runtime item linking, external API contracts, or reachability across branches. It does not certify import or execution. Structural blockers identify malformed or inconsistent export structure **within the supported scope**. Rename preview counts only resolved graph entries and recognized literal name patterns; missed or unresolved patterns require manual review. It will not fix expressions or update a live workflow.

Limits: 2 MiB UTF-8, 1,000 nodes, 10,000 graph entries, 100,000 parameter values, 5,000 literal references, depth 50, up to 500 displayed issues (extra totals preserved). Node positions are one-based original export order, including sticky notes. Reports omit original strings, but structural details can still be sensitive. The original export can include secrets and pinned data; don't share it publicly. No external network requests, telemetry, storage or automatic mutations.

n8n official references: [workflow export/import](https://docs.n8n.io/build/manage-workflows/export-and-import.md), [other-node output access](https://docs.n8n.io/build/work-with-data/transform-data/expression-reference/nodeoutputdata.md), [expressions vs Code node](https://docs.n8n.io/build/work-with-data/expressions-versus-data-nodes.md). Independently authored utility; not affiliated with n8n.

## CLI

Node.js 22+ recommended. No dependencies.

```sh
node cli.mjs example.json
node cli.mjs example.json --json
node cli.mjs example.json --rename=2 Extracted
node build.mjs
node --test core.test.mjs ui.test.mjs
```

CLI exit codes: 0 = no structural blocker (reviews may remain), 1 = structural blocker, 2 = invalid arguments, input, or limits. Example deliberately exits 1. The JSON output contains only derived summary/findings, not internal raw names or references. The Markdown rename preview also omits the proposed name.

## QA

59 core tests including a 300-case seeded graph test, 9 bundled-script UI wiring checks in a minimal DOM harness, CLI report/rename examples, actual local export smoke test (36 nodes, 29 connections, 8 literal patterns, no structural/review findings in this scope), dependency-free build and bundled JavaScript syntax check. A real browser/mobile rendering test and live n8n import/execution are **not** verified. See QA.txt.

## Contribute

Core logic: `core.mjs`; interface: `app.template.html`; built app: `index.html`. Run tests and rebuild before committing changes. Use only synthetic fixtures in issues/PRs.

© 2027 Akash Das · MIT.
