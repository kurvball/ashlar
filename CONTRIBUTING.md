# Contributing to Ashlar

Thank you for helping. This file says what is likely to be accepted, where each kind of request goes, how to
set up, the house rules, and how a change gets merged. By taking part, you agree to the
[Code of Conduct](CODE_OF_CONDUCT.md) and the [AI policy](AI_POLICY.md). For a security problem, don't open an
issue: see [SECURITY.md](SECURITY.md).

## What is likely to be accepted

- A fix for a bug that has an issue, with a test that fails without the fix.
- A rule from a correction: a real case where an agent did something wrong and a person corrected it. Start
  with the **Rule from a correction** form.
- A docs fix: a wrong command, a broken example, a typo. It needs no issue.
- Support for a project layout Ashlar misreads, with the smallest repository that shows it.

These need an issue labelled `accepted` before any code, because they change what every project gets:

- a new command or option, or a new key in the config;
- a change to a JSON output (a new shape is a major release: see [RELEASING.md](RELEASING.md));
- a new rule, or a rule's default (a rule on by default can fail a check that passed the day before);
- a new stack.

Not accepted: a rule with no correction behind it, a rewrite for style alone, and a large generated change its
author can't explain.

## Where each request goes

- **A question:** [Discussions › Q&A](https://github.com/kurvball/ashlar/discussions/categories/q-a).
- **An idea:** [Discussions › Ideas](https://github.com/kurvball/ashlar/discussions/categories/ideas). When the
  maintainer agrees, they open an issue labelled `accepted`.
- **A bug:** the [bug form](https://github.com/kurvball/ashlar/issues/new?template=bug_report.yml). It is
  labelled `needs-triage` until the maintainer looks at it.
- **A rule from a correction:** its
  [form](https://github.com/kurvball/ashlar/issues/new?template=rule_from_a_correction.yml).
- **A security problem:** privately, as [SECURITY.md](SECURITY.md) says. Never in a public thread.
- **A pull request:** it links the bug's issue, or an `accepted` issue. A docs fix or a typo links nothing.

To take an `accepted` issue, say so in a comment on it. If no pull request follows within 14 days, anyone may
take it.

## Reply times

One maintainer keeps these:

- an issue or a pull request gets a first reply within 7 days;
- an issue labelled `needs-info` closes after 14 days without an answer, and you can reopen it at any time;
- a pull request closes after 30 days without an answer to a review;
- no bot closes an accepted issue for its age;
- a security report is acknowledged within 3 business days.

## Set up

You need Node 22.18 or later, Git, and pnpm (the version `packageManager` names in `package.json`).

```sh
git clone https://github.com/kurvball/ashlar.git
cd ashlar
pnpm install
```

| Command           | What it does                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm build`      | Builds `dist/`: JavaScript and type declarations.                                                                                                      |
| `pnpm test`       | Runs the tests with Vitest.                                                                                                                            |
| `pnpm lint`       | Checks no file uses a reserved private name and the docs keep their voice rules, then runs Prettier, oxlint and `ashlar check` on Ashlar's own source. |
| `pnpm typecheck`  | Runs `tsc --noEmit`.                                                                                                                                   |
| `pnpm smoke`      | Packs Ashlar, installs the tarball in a fresh project and runs its commands there.                                                                     |
| `pnpm docs:build` | Builds the docs site, and fails on any warning or on any internal link or anchor of the built site that leads nowhere.                                 |
| `pnpm contracts`  | Runs each `--json` command on a fixed project, on `main` and on your work, and fails on a change to what one prints that no changeset announces.       |

All seven pass before a pull request is merged. CI runs them on Node 22 and 24, and compares the contracts once,
on Node 24. It runs them on Windows too, with Node 24, all but the docs build and the contracts. A change that means to change a JSON output says so in its changeset, below the summary:

````md title=".changeset/check-counts-files.md"
---
'@kurvball/ashlar': minor
---

`ashlar check --json` says how many files it checked.

```announce
rehearse: contracts/check.rehearse.yaml
```
````

Each scenario says `contract: true`, so editing one, adding a `setAside` rule, or renaming or deleting a scenario
needs the same announcement, even when what the command prints stays the same.

`pnpm exec rehearse down --all` stops what a comparison left running; `.rehearse/` holds its checkouts.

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

- Everything goes through a pull request, the maintainer's own changes included. A ruleset on `main`, with
  no bypass, requires a pull request with every review thread resolved and the checks **Node 22** and
  **Node 24** passing, and blocks force-pushes and deleting `main`.
- One pull request per change, from its own branch off `main`.
- The pull request template asks for the linked issue, what changed and why, how it was checked, what a
  person tries, how AI was used, and the changeset. Fill it in.
- The changeset says what users will notice, and thanks an outside contributor by handle ("Thanks @name.").
- Leave "Allow edits by maintainers" on, so the maintainer can finish your branch.
- A pull request is merged with a merge commit: squash and rebase are off, so every commit keeps its message.
  Its branch is deleted on merge.
