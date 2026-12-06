---
name: ashlar
description: Use in a TypeScript repository with an `ashlar.config.ts` at its root, often beside an `ashlar.baseline.json`. Brief before you change files, find the tests a change reaches, and check before you push. Answers "what rules apply to these files?", "which tests should I run?" and "did my change make a file worse?".
---

# Ashlar

Ashlar checks a TypeScript repository against rules that came from corrections, and holds each file to a
baseline that only shrinks: old code stays as it is, and no file gets worse. Each rule's message says what to
do instead.

Every step below works two ways, and both answer with the same JSON object:

- **The MCP server,** when your client has it: call the tool named in the step. The repository's `.mcp.json`
  starts it with `npx --no-install ashlar mcp`.
- **The command,** when it doesn't: run it with `--json` through the package manager, `pnpm exec ashlar`,
  `yarn ashlar` or `npx --no-install ashlar`. Never a bare `npx ashlar`: that package is someone else's.

In a repository with no `ashlar.config.ts` yet, `init` writes one and takes the baseline: the tool `init`, or
`ashlar init --json`. With `{ "dryRun": true }` (`--dry-run`) it answers with the config it would write, and
writes nothing. Show a person the config before you commit it.

## The loop

1. **Brief before you write.** Name the files or folders you will change.
   - Tool: `brief` with `{ "paths": ["src/cart"] }`.
   - Command: `ashlar brief src/cart --json`.

   Read every part of the answer before you write a line:
   - `rules` and `dataRules`: the rules that hold there, each with the `message` that says what to do instead;
   - `folderRules`: the folder's own rules and its gotchas, and a `guard` when a scenario tries one on every
     change;
   - `decisions`: what was decided, by whom, and when;
   - `features`: the feature folders you touch, each with its reach script;
   - `questions`: what nobody has answered yet. Don't guess an answer; ask its `owner`.

2. **Write the change.** Follow the brief. A comment is a break: say it with a name or a test instead.

3. **Run the tests the change reaches.**
   - Tool: `affected` with `{ "since": "origin/main" }`, or `{ "files": [...] }`.
   - Command: `ashlar affected --since origin/main --json`.

   Run each test in `tests`. A file in `unreached` has no test that reaches it: write one, or say so in your
   report. Each entry in `features` names the reach script that walks that feature in the app.

4. **Check before you push.**
   - Tool: `check`, with `{ "since": "origin/release/1.x" }` on a pull request into a release line.
   - Command: `ashlar check --json`, or `ashlar check --since origin/release/1.x --json`.

   `ok: true` means no file got worse. With `ok: false`, each entry in `rises` names the `rule`, the `file`, its
   `count` against the `baseline`, the `breaks` (each `fresh` one is on a line you changed) and the `message`.
   Do what the message says, then check again. A rise is a finding, not an error: the tool answers it with
   `isError: false`.

5. **Lower the baseline when you fixed breaks.** When `slack` is above zero, run `check` with
   `{ "shrink": true }` (`ashlar check --shrink`) and commit `ashlar.baseline.json` with the fix.

## When a person decides something

When a person tells you how something should be done, and it should outlive your task, record it as one
decision, in their words, with their handle:

- Tool: `decide` with `{ "text": "Prices are whole cents.", "areas": ["src/cart"], "by": "@robin", "kind": "rule" }`.
- Command: `ashlar decide "Prices are whole cents." --areas src/cart --by @robin --kind rule --json`.

In a project with no `ashlar.config.ts`, name the decisions file: `"decisions": "memory/decisions.md"` for the tool,
`--decisions memory/decisions.md` for the command.

It adds the line to the decisions file the config names, and answers with the `line` it wrote and where.
Commit it in your pull request, so people review the decision with the change. An area is one of the guide's
areas, a folder or a file, or `*` for everywhere. The `kind` is `decision` unless you give one: `rule` (what an
agent must do there), `trust` (a document is current), `access` (who grants access, never a credential),
`owner` (the text is the owner's handle) or `setup` (how to run something). Record only what a person decided,
never your own guess.

## Rules

- Never raise the baseline yourself. `acceptRise` (`--accept-rise`) takes a rise in for good: ask a person
  first, and say which rule and file.
- Never edit `ashlar.baseline.json` or the onboarding guide by hand. `check --shrink` writes the baseline, and
  `onboard` writes the guide. Add a decision with `decide`, not by editing the decisions file.
- Never turn a rule off with a comment: there is no such comment. A rule is turned off only in
  `ashlar.config.ts`, by a person.
- When `onboard` with `{ "check": true }` answers `ok: false`, the guide is stale: run `onboard` and commit
  what it wrote.
- A refusal comes back with `isError: true` and the error object, `{ "v": 1, "ok": false, "error": { "code",
"says" } }`, also what a command prints with `--json` when it can't run. `says` tells you what was wrong, such
  as a ref git doesn't know. Fix the call; don't retry it unchanged.
