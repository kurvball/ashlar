---
'@kurvball/ashlar': minor
---

`ashlar decide` records one decision: it adds a well-formed line to the decisions file the config names, so an agent proposes what a person decided in a pull request instead of editing the file by hand. It takes who decided (`--by`), the guide's areas, folders or files (`--areas`), a `--kind` and a `--date`, and refuses an area it can't find, a secret, malformed input and a decision the file already holds. It prints the line it wrote, or with `--json` the new `decide.v1.json`, and `--dry-run` writes nothing. `ashlar mcp` serves it as the `decide` tool, and the Ashlar and onboard skills now record decisions with it. On every command, `--` now ends the options, so what follows is read as it is.
