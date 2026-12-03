# Contributing to Ashlar

Thank you for helping. This file says how to set up, the house rules, and how a change gets merged. By taking
part, you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). For a security problem, don't open an issue:
see [SECURITY.md](SECURITY.md).

## Set up

You need Node 22.18 or later, Git, and pnpm (the version `packageManager` names in `package.json`).

```sh
git clone https://github.com/kurvball/ashlar.git
cd ashlar
pnpm install
```

| Command           | What it does                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`      | Builds `dist/`: JavaScript and type declarations.                                                                      |
| `pnpm test`       | Runs the tests with Vitest.                                                                                            |
| `pnpm lint`       | Checks no file uses a reserved private name, then runs Prettier, oxlint and `ashlar check` on Ashlar's own source.     |
| `pnpm typecheck`  | Runs `tsc --noEmit`.                                                                                                   |
| `pnpm smoke`      | Packs Ashlar, installs the tarball in a fresh project and runs its commands there.                                     |
| `pnpm docs:build` | Builds the docs site, and fails on any warning or on any internal link or anchor of the built site that leads nowhere. |

All five pass before a pull request is merged, and CI runs them on Node 22 and 24.

To run Ashlar from source, without a build: `node src/cli.ts check`.

## House rules

### No comments in code

The `no-comment` rule fails on any comment in code, tests included. If a line needs explaining, give it a
better name, or write a test that shows what it does. The reason for a change goes in its commit message and
its pull request, and Git leads from any line to the commit that wrote it.

Not this:

```ts
// 60 seconds, in milliseconds
const wait = 60000;
```

This:

```ts
const minuteInMilliseconds = 60_000;
```

No comment turns a rule off either (`no-disable`). If a rule is wrong for a case, change the rule and record
why in the ledger. A project can turn a rule off for all its code in its config (`rules`), never line by line.

### Every rule comes from a correction

A rule exists because a person corrected an agent's work and didn't want to correct it again. Each rule has an
entry in `ledger.json`, such as:

```json
{
  "id": "no-comment",
  "rule": true,
  "says": "No comments: a name or a test says it, and the history leads to the item that wrote it",
  "applies": "all code, tests included",
  "corrected": "15,875 comment lines, 1,611 of them citing a decision, and agents writing down why a quick fix was justified",
  "by": "developer",
  "replaces": null,
  "case": {
    "file": "src/plugin/text.test.ts",
    "test": "a test's comment citing its decision"
  },
  "message": "Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it."
}
```

To add a rule:

1. Open a "Rule from a correction" issue with the case: what the agent did, a file and the code that shows it,
   and what the rule should say.
2. Write the case as a test first. The rule fires on it, with its message.
3. Write the rule in `src/plugin/`.
4. Add its entry to `ledger.json`: what it says, where it applies, what it corrected (with counts when there
   are some), who corrected it, the prose it replaces (or `null`), its case (the test's file and name) and the
   message agents read. A test checks that each entry's case is a test that is there to run.
5. Run `node src/cli.ts ledger` and read the entry as an agent would.

A rule with no correction behind it isn't taken.

### The baseline only shrinks

Ashlar checks its own source against its baseline, `ashlar.baseline.json`. A change may lower its counts, never
raise them. When you fix breaks, lower the baseline with `node src/cli.ts check --shrink` and commit it with
the fix. A pull request doesn't use `--accept-rise` to make a check pass.

### Commit messages

Say what changed, in plain words, as one sentence. No prefixes such as `feat:`, and no ticket numbers. From the
history:

```text
List the tests a change reaches through the names they take
Build to dist/ as @kurvball/ashlar, and give no stack builds of its own
```

If the title can't say why, the body does.

### Versions and the changelog

Every pull request that changes what a user sees adds a changeset: `pnpm changeset`, which asks for patch,
minor or major and the line the changelog will show (or, without prompts,
`pnpm changeset add --patch @kurvball/ashlar -m "..."`). A change nobody would notice adds an empty one,
`pnpm changeset --empty`. CI fails a pull request that has neither, except one that touches only `docs/`.
Never edit the version in `package.json` or `CHANGELOG.md` by hand: the release does both.
[RELEASING.md](RELEASING.md) says how a release and a hotfix go, and what counts as breaking.

## Branches and pull requests

- One pull request per change, from its own branch off `main`.
- The pull request template asks what changed, why, how it was checked, and what a person tries. Fill it in.
- A pull request is merged with a merge commit: no squash and no rebase, so every commit keeps its message.
