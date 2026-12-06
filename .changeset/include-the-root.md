---
'@kurvball/ashlar': patch
---

A project whose `include` names its root (`'.'`) works as one that names its folders. The guide, `brief`, `snapshot` and `decide` name each folder of the root as `src`, not `/src`, so `snapshot` counts each area's commits again, and an app at the root with `areas: ['*']` gets those folders as its areas. `ashlar affected` follows CSS imports and workspace packages there again, and an app at the root asks about its `README.md` once. `ashlar check` marks the breaks on the lines a change touched and follows renamed files, and `affected` reads a deleted file from git, whatever the root's files are named: git refused the empty path Ashlar gave it for the root.
