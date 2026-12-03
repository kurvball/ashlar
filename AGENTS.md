# Agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: setup, the checks, and the house rules (no comments in code, every rule from a correction, the baseline only shrinks).

## Versions and releases

- Every change you make adds a changeset, without prompts: `pnpm changeset add --patch @kurvball/ashlar -m "What changed, for users."` (`--minor` or `--major` as RELEASING.md says), or `pnpm changeset --empty` when no user would notice. CI fails a pull request without one; a pull request that touches only `docs/` needs none.
- Never edit the version in `package.json` or `CHANGELOG.md` by hand. The release writes both.
- To release or hotfix, follow [RELEASING.md](RELEASING.md) step by step, or use the `/release` skill. It also says what counts as breaking: the CLI's options, its exit codes, its JSON schemas, its config keys and its exports.
- A JSON shape that changes is a major release and a new schema file (`schema/<name>.v2.json`), never an edit to a v1 schema.

## Private names

Ashlar was first built inside one of David's private projects, and it is public. Those projects are still
private, so no tracked file names them, their framework, their products or their people.
`scripts/private-names.ts` fails CI and `pnpm lint` when a word in a tracked file or path is one of those
names. It keeps only a SHA-256 hash of each, so the names appear nowhere in the repository, the guard
included, and its message names none of them. Reword what it finds with a neutral name: an app, `@acme/ui`,
`billing-api`, `@robin`. To reserve another name, add the hash of its lowercase form
(`printf %s <word> | sha256sum`).

Kurvball (https://www.kurvball.ca) is the project to point to; its repository is private, so never link it.
Rehearse may be named, but don't link its repository until it is public.

## Machine

Run heavy commands (tests, builds, the docs build) one at a time, and tests with one worker: `pnpm test --maxWorkers=1`.
