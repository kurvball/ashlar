---
'@kurvball/ashlar': minor
---

`ashlar init` finds a repository's apps, their features and their areas, writes `ashlar.config.ts` (`.mts` in a package that isn't a module) and takes the baseline, where there is no config yet. `--dry-run` prints the config it would write. `--json` answers in `schema/init.v1.json`, and `ashlar mcp` serves it as the `init` tool.
