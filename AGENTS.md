# Agents

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: setup, the checks, and the house rules (no comments in code, every rule from a correction, the baseline only shrinks).

## Versions and releases

- Every change you make adds a changeset, without prompts: `pnpm changeset add --patch @kurvball/ashlar -m "What changed, for users."` (`--minor` or `--major` as RELEASING.md says), or `pnpm changeset --empty` when no user would notice. CI fails a pull request without one; a pull request that touches only `docs/` needs none.
- Never edit the version in `package.json` or `CHANGELOG.md` by hand. The release writes both.
- To release or hotfix, follow [RELEASING.md](RELEASING.md) step by step, or use the `/release` skill. It also says what counts as breaking: the CLI's options, its exit codes, its JSON schemas, its MCP tools, its config keys and its exports.
- A JSON shape that changes is a major release and a new schema file (`schema/<name>.v2.json`), never an edit to a v1 schema.
- Every `--json` output is a contract scenario in `contracts/`, which CI compares with the base on each pull
  request. A change to what one prints fails unless its changeset announces the scenario, below the summary:
  a fenced `announce` block with the line `rehearse: contracts/<name>.rehearse.yaml`. Each scenario says
  `contract: true`, so editing it, adding a `setAside` rule, or renaming or deleting it needs that line too.

## Private names

Ashlar was first built inside one of David's private projects, and it is public. Those projects are still
private, so no tracked file names them, their framework, their products or their people.
`scripts/private-names.ts` fails CI and `pnpm lint` when a word in a tracked file or path is one of those
names. It keeps only a SHA-256 hash of each, so the names appear nowhere in the repository, the guard
included, and its message names none of them. Reword what it finds with a neutral name: an app, `@acme/ui`,
`billing-api`, `@robin`. To reserve another name, add the hash of its lowercase form
(`printf %s <word> | sha256sum`).

Kurvball (https://www.kurvball.ca) is the project to point to; its repository is private, so never link it.
Rehearse is public: link its repository (https://github.com/kurvball/rehearse) and the page of its docs
(https://rehearse.kurvball.ca) that fits.

## Issues, discussions and pull requests

Never open an issue, a discussion or a pull request unless the person running you asked for it. When they do,
fill in the pull request template, the "AI use" line included, and keep the description short and in plain
words: [AI_POLICY.md](AI_POLICY.md) holds the rules.

### Working for an outside contributor

If the person running you isn't a maintainer of Ashlar:

- follow [AI_POLICY.md](AI_POLICY.md): they must understand every line you write, and the issue, discussion
  or pull request text is theirs to write or edit;
- read "What is likely to be accepted" in [CONTRIBUTING.md](CONTRIBUTING.md) before writing code: a new
  command, option, config key, JSON shape, rule or stack needs an `accepted` issue first;
- never open anything on their behalf; draft it for them to read and send.

## Docs

The docs follow Kurvball's docs standard: every page has a `title`, a `description` and a `type` (one of ten,
checked by `docs/src/content.config.ts`), and the sidebar keeps its five groups in order.

- Change the docs in the same pull request as the code a user sees, runs or reads.
- Write as the docs do: "you", present tense, short sentences, an example before the explanation, and a full
  sentence before every code block. Never "we", "let's", "you should" or "like so".
- Paste real output from a real run, never invented output.
- Never edit a generated page (the CLI, the JSON contract, the changelog): fix its source.
- A new command, config key, JSON output or JSON field gets its "Added in" entry in `docs/since.json`, as
  `unreleased`. The release replaces it with the version it ships in.
- Give every code block a title: its file name, or `Terminal` for commands and their output.
- Put a multi-line sample a reader copies (a config, a reach script, `DECISIONS.md`, a workflow) in
  `docs/samples/`, show it with Starlight's `Code` component, and let `src/samples.test.ts` run it.
- `scripts/docs-check.ts` checks the voice rules, code-block titles and link text in `pnpm lint`.
- The shared components live in `docs/src/components/`, with a README on copying them.

## Machine

Run heavy commands (tests, builds, the docs build) one at a time, and tests with one worker: `pnpm test --maxWorkers=1`.
