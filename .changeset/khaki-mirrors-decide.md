---
'@kurvball/ashlar': patch
---

Every command's JSON output is held to its contract on each pull request: a Rehearse scenario runs it on a fixed project, on the base and on the change, and a change to what it prints fails unless a changeset announces it. The changelog and the release notes leave out the `announce` blocks changesets carry for Rehearse.
