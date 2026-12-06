<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/brand/readme-dark.png">
    <img alt="Ashlar" src=".github/brand/readme-light.png" width="640">
  </picture>
</h1>

Ashlar is the rules for designing and building software with agents. It lints a TypeScript repository and
reads its import graph, and it keeps a baseline of each file's breaks that may only shrink: old code stays as
it is, and no file gets worse. Every rule comes from a correction a person made, and each tells the agent what
to do instead.

[Docs](https://ashlar.kurvball.ca) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) ·
[Changelog](CHANGELOG.md)

Questions and ideas go to [Discussions](https://github.com/kurvball/ashlar/discussions); bugs go to
[issues](https://github.com/kurvball/ashlar/issues/new/choose).

## An example

`ashlar.config.ts`, at the root of a repository:

```ts
import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['src'],
});
```

Someone adds a comment to `src/total.ts`:

```ts
// Adds up the prices in the cart.
export function total(prices: number[]): number {
  return prices.reduce((sum, price) => sum + price, 0);
}
```

```console
$ pnpm exec ashlar check
Ashlar checked 1 file in 0.1 s: 1 count rose.

no-comment in src/total.ts: 1, up from 0
  src/total.ts:1:1
  Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.
```

The check exits with 1. The last line is the message the agent reads.

The example has no baseline, so every count must stay at zero. In a repository that already has breaks,
`ashlar check --shrink` takes the baseline the first time (`ashlar.baseline.json`). From then on, `check` fails
when a file's count rises above what the baseline holds for it, and `--shrink` only ever lowers it.

## Install

Install Ashlar from npm, as a dev dependency:

```sh
pnpm add -D @kurvball/ashlar
pnpm exec ashlar init
pnpm exec ashlar check
```

`ashlar init` finds the repository's apps, their features and their areas, writes `ashlar.config.ts`, and takes
the baseline.

With npm, `npm install -D @kurvball/ashlar`, then `npx --no-install ashlar check`. Each version is published by
Ashlar's release workflow with [provenance](https://docs.npmjs.com/generating-provenance-statements): its npm
page names the commit and the workflow run that built it. To try an unreleased change, `pnpm pack` this
repository and install the tarball from a folder of your project:
[Adopt Ashlar](https://ashlar.kurvball.ca/guides/adopt/) says how.

Never run a bare `npx ashlar`. A package named `ashlar` on npm is someone else's, and `npx` would download and
run it. Use `pnpm exec ashlar`, `yarn ashlar` or `npx --no-install ashlar`.

Ashlar needs Node 22.18 or later, which reads `ashlar.config.ts` without a build step, and Git, on Linux, macOS
or Windows. It checks TypeScript. Its stacks are `electron`, `tauri` and `web`.

## A config for an app

```ts
import { defineConfig } from '@kurvball/ashlar';

export default defineConfig({
  include: ['apps', 'packages'],
  apps: [{ root: 'apps/desktop', stack: 'tauri' }],
  rules: { 'no-dom-query': 'off' },
  messages: { 'no-timer': 'Use `useClock` from `primitives/` instead of a timer.' },
});
```

Each app names its stack, and the stack says where its sides live, such as `src/` and `src-tauri/` for Tauri.
An app's config can name other folders. `rules` turns a rule off for the whole project, since no comment in
code can. `messages` replaces the message agents read for a rule. A key Ashlar doesn't know, or a value of the
wrong type, gets one line saying which key and what is wrong.

## Commands

| Command                      | What it does                                                                            |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| `ashlar init`                | Finds the apps, writes `ashlar.config.ts` and takes the baseline.                       |
| `ashlar check`               | Fails when a file's count rises above the baseline. `--shrink` lowers it.               |
| `ashlar check --gate`        | Answers a pull request report: a summary, and each rise as an error on its line.        |
| `ashlar affected <files...>` | Lists the tests that reach the files. `--since <ref>` takes a branch's changes.         |
| `ashlar move <from> <to>`    | Moves a file's or a folder's counts in the baseline to its new name.                    |
| `ashlar ledger`              | Lists each rule, the correction it came from, its case and its message.                 |
| `ashlar map`                 | Lists each feature folder, its reach script and its tests.                              |
| `ashlar drive <feature>`     | Walks a feature's reach script through the config's drive command, or `rehearse drive`. |
| `ashlar skill verify`        | Prints the skill an agent follows to check its own work.                                |
| `ashlar onboard`             | Writes the onboarding guide, with every unknown as a question for its owner.            |
| `ashlar brief <paths...>`    | Prints only what an agent needs before it changes those files.                          |
| `ashlar snapshot`            | Prints where things stand today, and keeps nothing.                                     |
| `ashlar skill onboard`       | Prints the skill an agent follows to read its brief and keep decisions.                 |
| `ashlar dependents <files>`  | Lists what reaches each file, for Rehearse's `rehearse list --affected`.                |
| `ashlar rehearse`            | Prints the blocks of `rehearse.yaml` Ashlar fills: each reach script a flow.            |
| `ashlar mcp`                 | Serves `init`, `brief`, `check`, `affected`, `map` and `onboard` as MCP tools.          |

A feature's reach script, `reach.ts` in its folder, lists the steps a person takes to get to it in the running
app. `affected` follows imports, stylesheets, setup files and builds. `skill verify --write` writes the skill
to `.claude/skills/verify/SKILL.md`.

Every command but `skill` takes `--json`, for tools that read Ashlar. `ashlar help` prints the full usage.
Ashlar exits with 0 when all is well, 1 when a check or a drive fails, and 2 when a command or the config is
wrong.

## Who uses it

[Kurvball](https://www.kurvball.ca), where a team agrees on what to build, runs Ashlar on its repository: a
Tauri desktop app, a Fastify API and a worker, beside Kurvball's own architecture gate.
[examples/kurvball/](examples/kurvball/) holds its config, two reach scripts and the script that proves it on a
scratch clone. Kurvball's repository is private, so that script runs only with access to it.

Other tools read Ashlar only through the commands that print JSON.
[Rehearse](https://github.com/kurvball/rehearse), which tries a change on the running product, is one: see
[Use Ashlar with Rehearse](https://ashlar.kurvball.ca/guides/rehearse/), and
[Rehearse's docs](https://rehearse.kurvball.ca/).

## The name

The project is Ashlar, and its command is `ashlar`. Its package is `@kurvball/ashlar`: Ashlar is made by
[Kurvball](https://www.kurvball.ca) and ships under Kurvball's scope. It is not published to npm yet.

## More

- [CONTRIBUTING.md](CONTRIBUTING.md): how to set up, the house rules, and how changes merge.
- [The docs](https://ashlar.kurvball.ca), built from [docs/](docs/) with Astro Starlight and served
  by GitHub Pages. Run `pnpm docs:dev` to read them locally, or `pnpm docs:build` to build them.
- [CHANGELOG.md](CHANGELOG.md): what each version added, changed and removed.
- [RELEASING.md](RELEASING.md): how a change gets its changeset, and how a release and a hotfix go.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), [SECURITY.md](SECURITY.md) and [AI_POLICY.md](AI_POLICY.md).

## Licence

MIT, copyright 2026 Kurvball: see [LICENSE](LICENSE).

The licence covers the code, not the names. A project that uses "Ashlar" or "Kurvball" in its name says that
it isn't made by Kurvball or affiliated with it.
