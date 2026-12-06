# Changelog

Every change a user would notice is written down here, newest first, and Ashlar uses
[semantic versioning](https://semver.org/spec/v2.0.0.html). From 1.0.2 on, each version's entries are the
changesets merged since the release before it, under its version and release date, grouped as major, minor
and patch changes; see [RELEASING.md](RELEASING.md). Versions up to 1.0.1 follow
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/).

## 1.10.1

_Released 2026-12-06._

### Patch Changes

- A project whose `include` names its root (`'.'`) works as one that names its folders. The guide, `brief`, `snapshot` and `decide` name each folder of the root as `src`, not `/src`, so `snapshot` counts each area's commits again, and an app at the root with `areas: ['*']` gets those folders as its areas. `ashlar affected` follows CSS imports and workspace packages there again, and an app at the root asks about its `README.md` once. `ashlar check` marks the breaks on the lines a change touched and follows renamed files, and `affected` reads a deleted file from git, whatever the root's files are named: git refused the empty path Ashlar gave it for the root.

## 1.10.0

_Released 2026-12-06._

### Minor Changes

- `decide` is exported from `@kurvball/ashlar`, so a program records a decision without the command: it takes the config `settle` builds, or `{ root, decisions }`, the project's root and its decisions file, and returns the object `ashlar decide --json` prints. `ashlar decide --decisions <file>` and the MCP tool's `decisions` name the decisions file, from the folder Ashlar runs in, and need no `ashlar.config.ts`. `decideText` prints a report as the command does.

## 1.9.0

_Released 2026-12-06._

### Minor Changes

- `ashlar decide` records one decision: it adds a well-formed line to the decisions file the config names, so an agent proposes what a person decided in a pull request instead of editing the file by hand. It takes who decided (`--by`), the guide's areas, folders or files (`--areas`), a `--kind` and a `--date`, and refuses an area it can't find, a secret, malformed input and a decision the file already holds. It prints the line it wrote, or with `--json` the new `decide.v1.json`, and `--dry-run` writes nothing. `ashlar mcp` serves it as the `decide` tool, and the Ashlar and onboard skills now record decisions with it. On every command, `--` now ends the options, so what follows is read as it is.

### Patch Changes

- The decisions file and the guide can live together in a folder with other files, through `onboard.decisions` and `onboard.out`, such as `memory/decisions.md` and `memory/guide`. Only the decisions file's lines are read as decisions, and `ashlar onboard` now refuses to write the guide into a folder that doesn't hold it yet over a file it didn't write, such as the folder's own `README.md`, instead of replacing it. Two new contract scenarios prove it on a fixture with such a folder.
- Ashlar runs on Windows, and CI checks it there. A drive command runs through the platform's shell, with each argument quoted for it, and `driveLine` takes the platform to quote for. A skill linked out of the repository is found on any drive.

## 1.8.2

_Released 2026-12-04._

### Patch Changes

- Each contract scenario in `contracts/` is marked `contract: true`, with Rehearse 1.12.0: editing a scenario, setting more aside, or deleting one now fails CI unless a changeset announces it, as a change to a command's JSON output already did.

## 1.8.1

_Released 2026-12-04._

### Patch Changes

- Every command's JSON output is held to its contract on each pull request: a Rehearse scenario runs it on a fixed project, on the base and on the change, and a change to what it prints fails unless a changeset announces it. The changelog and the release notes leave out the `announce` blocks changesets carry for Rehearse.

## 1.8.0

_Released 2026-12-04._

### Minor Changes

- `ashlar check --gate` prints the gate answer a pull request report reads: `ok`, a one-line summary, the rules whose counts moved as Markdown, and each count that rose as an `error` annotation on the lines the change wrote, with an id that stays the same across runs. It exits 0 when no count rose and 1 when one did. Its shape is `https://marquee.kurvball.ca/schema/v1/check.schema.json#/$defs/answer`.

## 1.7.1

_Released 2026-12-04._

### Patch Changes

- What Ashlar says when it refuses carries no home folder, on stderr and in the error object's `says` and `file` alike: a path in the folder it runs in shows from there (the folder itself as "this folder"), a path in the home folder shows from `~`, and any other path stays whole.

## 1.7.0

_Released 2026-12-04._

### Minor Changes

- With `--json`, a command that can't do what it was asked prints the error object on stdout, `{ v: 1, ok: false, error: { code, says, file?, line? } }`, in `schema/error.v1.json`: the same shape as Rehearse's and Marquee's refusals. Its exit code is unchanged, 2. An MCP tool's refusal carries the same object. Without `--json`, the sentence still goes to stderr.

## 1.6.0

_Released 2026-12-04._

### Minor Changes

- `ashlar init` finds a repository's apps, their features and their areas, writes `ashlar.config.ts` (`.mts` in a package that isn't a module) and takes the baseline, where there is no config yet. `--dry-run` prints the config it would write. `--json` answers in `schema/init.v1.json`, and `ashlar mcp` serves it as the `init` tool.

## 1.5.0

_Released 2026-12-04._

### Minor Changes

- `ashlar mcp` serves `brief`, `check`, `affected`, `map` and `onboard` as MCP tools on stdio. Each takes its command's options and answers with the object its command prints with `--json`, with the command's v1 schema as its output schema. The Ashlar skill, `skill/ashlar/SKILL.md` in the package and `/SKILL.md` on the docs site, teaches agents to brief before writing and check before pushing, through the server or the commands.

## 1.4.0

_Released 2026-12-04._

### Minor Changes

- `ashlar check --since <ref>` measures the lines a change wrote, and the files it renamed, from where it left `<ref>` rather than from `main`. A pull request into a release line gives that line, `--since origin/release/1.x`, so the fixes already on the line don't read as new. The JSON output is unchanged.

### Patch Changes

- The docs and README wear Kurvball's open-source brand: the project's mark, Kurvball's colours and type, and code on Deep Forest.

## 1.3.0

_Released 2026-12-04._

### Minor Changes

- Ashlar is on npm as `@kurvball/ashlar`: install it with `pnpm add -D @kurvball/ashlar`. Each version is published by the release workflow through npm's trusted publishing, with provenance naming the commit and the run that built it. Every install instruction in the README and the docs now uses npm.

## 1.2.2

_Released 2026-12-04._

### Patch Changes

- Ashlar's tests check what `ashlar dependents --json` and `ashlar rehearse --json` print against Rehearse 1.2.0's schemas, whose `$id`s are now on `https://rehearse.kurvball.ca/schema/v1/`.
- The docs and README link Rehearse, now public: its repository, and the page of its docs that each mention needs, from the Rehearse guide to the reference.

## 1.2.1

_Released 2026-12-04._

### Patch Changes

- The docs gain Recipes (run the check in GitHub Actions, give a library or a CLI its areas, keep fetch calls in the client), a title on every code block, and samples that a test runs. CI checks the docs' voice rules, and fails a major change that has no upgrade-guide entry.
- The docs follow Kurvball's docs standard: a sidebar in five groups (Start, Learn, Do, Look up, For agents), a short Get started and a Tutorial, an Agent skill page with llms.txt for agents, an Edit page link on every page, the documented version in the header, and a type on every page that the docs build checks.
- Every reference entry in the docs says the version it arrived in: each command, config key, JSON output and later JSON field. A new one reads "unreleased" until the release that ships it.

## 1.2.0

_Released 2026-12-04._

### Minor Changes

- `ashlar --version` prints the version that runs. `ashlar check` warns on stderr when an app's main side has files but none sits in a service area, where public-api-only used to count zero in silence (for example `main: ['.']` with the default areas). The adoption guide installs from the release's address and covers libraries and CLIs, a `fetch` bridge, counts and breaks, which branch a change is compared with, retaking the baseline, and the onboarding guide.

## 1.1.3

_Released 2026-12-04._

### Patch Changes

- The docs moved to https://ashlar.kurvball.ca, and package.json's homepage points there.

## 1.1.2

_Released 2026-12-03._

### Patch Changes

- Ashlar is MIT-licensed, copyright Kurvball. Contributing says what is likely to be accepted and where each request goes (questions and ideas to Discussions), with an AI policy, reply times, a private address for security and conduct reports (oss@kurvball.ca), and a supported-versions rule.

## 1.1.1

_Released 2026-12-03._

### Patch Changes

- The docs are on GitHub Pages at https://kurvball.github.io/ashlar/, and package.json's homepage points there. Every docs build checks each internal link and anchor of the built site.

## 1.1.0

_Released 2026-12-03._

### Minor Changes

- The package is now `@kurvball/ashlar`, made by Kurvball (https://www.kurvball.ca), and its repository is https://github.com/kurvball/ashlar. Import from `@kurvball/ashlar` and `@kurvball/ashlar/reach`, and install the tarball `kurvball-ashlar-<version>.tgz`. The command stays `ashlar`.

### Patch Changes

- The docs, examples and changelog no longer name the private app Ashlar was first built in, and lead with Kurvball (https://www.kurvball.ca). CI fails when a file names a private project.

## 1.0.2

_Released 2026-12-03._

### Patch Changes

- A release pipeline: Changesets, a release workflow that tags, writes the GitHub Release and attaches the packed tarball, and RELEASING.md for releases and hotfixes.

## [1.0.1] - 2026-12-03

### Fixed

- `ashlar drive` through Rehearse sends `rehearse drive start` after its first `stop`, as Rehearse's drive
  needs, and takes a first `stop` that finds nothing driven (`not_running`) as nothing to stop, not as a drive
  Rehearse lacks. A failed `start` says what Rehearse said, gives it three minutes, and stops anything it
  left; a first `stop` that Rehearse answers at all lets the walk go on.
- Checked against Rehearse 0.3.0's own `drive`: a reach walked to its end, a step that failed stopped with
  Rehearse's words, and a project with no service said why `start` couldn't start it.

## [1.0.0] - 2026-12-03

Ashlar fills Rehearse's blocks, and driving moves to Rehearse. Kurvball and a second, private app both run on
this version from scratch clones.

### Added

- `ashlar dependents <files...> --json`: every file that reaches each file through imports, and the reach
  script of each feature those files sit in, in Rehearse's `dependents` contract. Rehearse runs it for
  `rehearse list --affected` whenever a project has `ashlar.config.*` and an `ashlar` binary.
- `ashlar affected --json` lists the features a change reaches (`features`), each with the reach script
  Rehearse runs as its flow.
- `ashlar rehearse [--json]`: the blocks of `rehearse.yaml` Ashlar fills. Each feature's reach script is a
  flow that covers its feature's folder; `--json` adds each flow as Rehearse's flow schema reads it.
- Gotchas guarded by Rehearse: a scenario named `*.guard.flow.yaml` or `*.guard.rehearse.yaml` is a gotcha of
  its folder in the guide and in briefs (`onboard.guards` names other patterns), and a folder rule can point
  at its guard with `guard:` in its frontmatter.
- `onboard.guards` in the config, and `guard` on each folder rule in the `onboard` and `brief` JSON (null when
  there is none).
- `schema/dependents.v1.json` and `schema/rehearse.v1.json`, for the two commands that answer to Rehearse.
- Rehearse's v1 schemas, vendored in `test/fixtures/rehearse/`, and tests that validate both commands'
  output against them.
- A guide, "Use Ashlar with Rehearse".

### Changed

- Driving moves to Rehearse. With a `rehearse.yaml` and no `drive` in the config, `ashlar drive` walks a
  reach through `rehearse drive`, and says plainly when Rehearse can't answer yet; the verify skill gives a
  project that rehearses Rehearse's own drive steps. A `drive` in the config still wins, so a project keeps its
  own until it chooses Rehearse's. Rehearse reads flows and answers `drive` from its 0.3.0; today it reads
  Ashlar's graph for `list --affected`.
- Both examples' `prove.sh` run the adapter and validate its output against Rehearse's schemas, and every
  other answer against Ashlar's own.

## [0.4.0] - 2026-12-03

Kurvball and a second, private app, run on Ashlar and documented.

### Added

- The private app's example says what that app changes to take this version: its imports, its dependency,
  its framework detection, its rule messages, its verify skill's attach section and its onboarding owner.
- `examples/kurvball/README.md` says what the map, `onboard` and briefs show for an API and a worker with no
  renderer, and how Ashlar sits beside Kurvball's own architecture gate.
- The docs' example pages give every command's answer on each clone, onboarding included.
- Both `prove.sh` validate every answer against Ashlar's own schemas (`examples/validate.mjs`), and the
  private app's fails if any rule's count is above zero, as that app keeps no baseline.
- Kurvball's config leaves generated code out (`generated` in `ignore`).

## [0.3.0] - 2026-12-03

The docs site, and the JSON contract every command prints.

### Added

- A docs site in `docs/`, built with Astro Starlight: an overview, a quickstart, concepts (rules, the
  ratchet, the feature map, corrections, onboarding), guides, a reference (the CLI, the config, the JSON
  outputs), the examples, the agent skills and this changelog. `pnpm docs:build` fails on
  any warning or broken link, and CI runs it.
- A JSON Schema for each command's `--json` output in `schema/`, shipped in the package as
  `<package>/schema/<name>.v1.json`. A test runs each command and validates what it prints.
- The CLI reference, the JSON reference and the changelog page are generated from the usage text, the
  schemas and this file, so they can't drift. A test checks that the config reference names every key.

### Changed

- `check`, `affected`, `move` and `drive` now print a `version`, as `ledger` and `map` did. The field is new;
  nothing else in their output changed.

## [0.2.0] - 2026-12-03

Onboarding: the knowledge people and agents need about a codebase, from one source.

### Added

- `DECISIONS.md`: one line per decision a person made, with its date, owner, areas and kind (`decision`,
  `rule`, `trust`, `access`, `owner` or `setup`). A line that doesn't parse is an error naming its line.
- Folder rules in `.claude/rules/*.md`, scoped by Claude Code's `paths:` frontmatter, with an optional
  `gotcha`, `owner` and `date`.
- `ashlar onboard` writes a guide from the map, the decisions and the rules: what the system is, a page per
  area, and every unknown as a `TODO(@owner)` question routed to its owner. `--check` fails when the guide is
  stale or was edited by hand; `--json` prints its model, questions included.
- `ashlar brief <paths...>` prints only what an agent needs for those files: the data rules, the rules that
  apply there, the folder rules and gotchas, the decisions (never `access` lines), the features and the open
  questions.
- `ashlar snapshot` prints where things stand today. It writes nothing.
- `ashlar skill onboard`: read your brief before you change files, and keep what people decide.
- `onboard` in the config: `out`, `decisions`, `rules`, `owner`, `owners`, `areas`, `documents` and
  `dataRules`.
- A knowledge file that holds something shaped like a secret is refused, naming its file and line.
- Ashlar onboards itself: its `DECISIONS.md`, two folder rules and its guide in `onboarding/`, checked by
  `pnpm lint`. Both examples onboard their clones.

## [0.1.0] - 2026-12-03

Ashlar installs and runs on its own, from a packed tarball.

### Added

- The config is checked as it loads: an unknown key or a value of the wrong type gets one line naming the key,
  and every problem is listed at once.
- Ashlar also reads `ashlar.config.mts`, `ashlar.config.js` and `ashlar.config.mjs`.
- `rules` in the config turns a rule off for the whole project, as in `rules: { 'no-comment': 'off' }`. No
  comment in code can.
- `messages` in the config replaces the message a rule prints.
- Each stack names the packages that reach the other side, and `client-only` and `shared-is-pure` use them:
  `electron` for Electron, `@tauri-apps/api` and `@tauri-apps/plugin-*` for Tauri, none for web. An app's
  `bridge.packages` replaces them.
- An app may have no renderer (`renderer: []`), as an API has none.
- `skills.verify.attach` in the config names a file whose text becomes the verify skill's attach section.
  Without one, the skill asks the agent to name its screens and video in its report.
- Ashlar checks its own source with its own rules (`pnpm lint`), and a test keeps the names of the projects
  that use it out of its source.
- A test pins the names each entry point exports.
- `examples/`: two projects' `ashlar.config.ts`, each with a `prove.sh` that runs Ashlar on a scratch clone
  of it. One also seeds one break per rule and checks each fires.
- A smoke test (`pnpm smoke`) packs Ashlar, installs the tarball in a fresh project and runs its commands there.
- Open-source files: this changelog, a README, CONTRIBUTING, a Code of Conduct, a security policy, issue
  templates and a pull request template.
- CI on GitHub Actions.

### Changed

- The package is renamed from its name inside the app it came from to `ashlarjs`. The command stays `ashlar`.
  Imports read `from 'ashlarjs'` and `from 'ashlarjs/reach'`.
- Ashlar builds to `dist/`, JavaScript with type declarations, and the `ashlar` bin and the exports point
  there.
- `ledger.json` moved to the package root, and the package exports it as `<package>/ledger.json`.
- Rule messages no longer name the hooks of the app Ashlar came from.
- The verify skill ends at screens and a video. That app's own attach section moved to its example.
- Where a project has no lockfile Ashlar knows, the skill runs `npx --no-install ashlar`, never a bare
  `npx ashlar`, which would fetch an unrelated package. With Bun it runs `bun run ashlar`.

### Removed

- The Electron stack's default builds (`test/ui/**` and `*.electron.test.ts`). A config states its builds.

## [0.0.0] - 2026-12-03

Extracted, with its history, from the app it was first built in.
