---
'@kurvball/ashlar': patch
---

A project whose `include` names its root (`'.'`) works as one that names its folders. The guide, `brief`, `snapshot` and `decide` name each folder of the root as `src`, not `/src`, so `snapshot` counts each area's commits again, and an app at the root with `areas: ['*']` gets those folders as its areas. `ashlar check` marks the breaks on the lines a change touched and follows renamed files there, and `ashlar affected` reads a deleted file from git: git refused the empty path Ashlar gave it for the root.
