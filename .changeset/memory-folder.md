---
'@kurvball/ashlar': patch
---

The decisions file and the guide can live together in a folder with other files, through `onboard.decisions` and `onboard.out`, such as `memory/decisions.md` and `memory/guide`. Only the decisions file's lines are read as decisions, and `ashlar onboard` now refuses to write the guide into a folder that doesn't hold it yet over a file it didn't write, such as the folder's own `README.md`, instead of replacing it. Two new contract scenarios prove it on a fixture with such a folder.
