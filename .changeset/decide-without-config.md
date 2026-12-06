---
'@kurvball/ashlar': minor
---

`decide` is exported from `@kurvball/ashlar`, so a program records a decision without the command: it takes the config `settle` builds, or `{ root, decisions }`, the project's root and its decisions file, and returns the object `ashlar decide --json` prints. `ashlar decide --decisions <file>` and the MCP tool's `decisions` name the decisions file, from the folder Ashlar runs in, and need no `ashlar.config.ts`. `decideText` prints a report as the command does.
