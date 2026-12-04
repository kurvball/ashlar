---
'@kurvball/ashlar': minor
---

`ashlar check --since <ref>` measures the lines a change wrote, and the files it renamed, from where it left `<ref>` rather than from `main`. A pull request into a release line gives that line, `--since origin/release/1.x`, so the fixes already on the line don't read as new. The JSON output is unchanged.
