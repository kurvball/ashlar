---
title: Versions and releases
description: What Ashlar promises from one version to the next, what counts as breaking, and how to pin a release.
type: reference
---

Ashlar follows [semantic versioning](https://semver.org/spec/v2.0.0.html). A version is `major.minor.patch`:

- a **patch** release fixes something and changes no shape or meaning;
- a **minor** release adds something: a command, a flag, a config key, an optional field in an output;
- a **major** release may break what worked: it says so in its changelog section.

## What counts as breaking

Tools such as [Rehearse](https://rehearse.kurvball.ca/) read Ashlar only through what it prints and how it
exits. So these are Ashlar's public API, and changing any of them in a way that could break a reader is a
major release:

| Public                                                                                                                | Breaking                                                                       |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| The commands and their flags ([CLI](/reference/cli/))                                                                 | a command or flag removed or renamed, or doing something else                  |
| The exit codes: 0, 1 and 2                                                                                            | a code that means something else                                               |
| The MCP tools and their arguments ([MCP server](/reference/mcp/))                                                     | a tool or argument removed or renamed, or doing something else                 |
| The JSON outputs ([JSON contract](/reference/json/))                                                                  | a field removed, renamed, or of another type or meaning                        |
| The config ([Config](/reference/config/))                                                                             | a key removed or renamed, or meaning something else                            |
| The package's exports: `@kurvball/ashlar`, `@kurvball/ashlar/reach`, `@kurvball/ashlar/drive`, `@kurvball/ashlar/map` | a name removed, or of another type                                             |
| The rules                                                                                                             | a new rule on by default, since it can fail a check that passed the day before |

A new optional field in a JSON output is not breaking: readers ignore what they don't know.

### A JSON shape never changes inside its version

Each output has a schema, `schema/<name>.v1.json`, and prints its `version` (or `v`). A shape that has to
change gets a new file, `schema/<name>.v2.json`, a raised `version`, and a major release. The v1 schema is never
edited to describe another shape, so a tool that validates against v1 never sees v1 change under it.

Every output is held to that on each pull request. A [Rehearse](https://rehearse.kurvball.ca/) scenario in
[`contracts/`](https://github.com/kurvball/ashlar/tree/main/contracts) runs each command on a fixed project, on
the base and on the change, and compares the JSON by path. A field that appears, goes or changes type fails the
pull request, unless its changeset announces it, as
[Protect a command's JSON output](https://rehearse.kurvball.ca/recipes/json-contract/) shows. Each scenario is
marked `contract: true`, so editing a scenario, setting more aside, or deleting one needs the same announcement.

## Pin a release

Each release is a tag, `vX.Y.Z`, a GitHub Release with the package's tarball attached
(`kurvball-ashlar-X.Y.Z.tgz`), and the same version of `@kurvball/ashlar` on npm. Pin one version as you would
any package:

```sh title="Terminal"
pnpm add -D @kurvball/ashlar@1.3.0
```

`@kurvball/ashlar@^1` follows the 1.x line instead. A fix to an older line is published under that line's
dist-tag, such as `@kurvball/ashlar@release-1.x`, never `latest`. Each version is published by the release
workflow with [provenance](https://docs.npmjs.com/generating-provenance-statements): its npm page names the
commit and the workflow run that built it.

A project that installs from a file takes the release's tarball, or builds it from the tag:

```sh title="Terminal"
git clone --branch v1.3.0 https://github.com/kurvball/ashlar.git
cd ashlar
pnpm install
pnpm pack
```

## Where to read what changed

Every version's section is in the [changelog](/changelog/), and in the notes of its GitHub Release.

## Related

- [CLI](/reference/cli/)
- [JSON contract](/reference/json/)
- [Config](/reference/config/)
- [Changelog](/changelog/)
