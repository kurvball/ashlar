# Releasing Ashlar

Ashlar releases with [Changesets](https://github.com/changesets/changesets). Each pull request carries a small
file saying what it changes and how much; a release gathers those files into a version and a changelog
section. Nobody edits the version in `package.json` or `CHANGELOG.md` by hand.

**Why changesets, and not a changelog edited in each pull request:** several agent sessions work on Ashlar at
once. When each one adds its line under the same `## [Unreleased]` heading, every merge after the first
conflicts. A changeset is a file of its own in `.changeset/`, so parallel pull requests never touch the same
lines.

## What a release is

- **A version** follows [semantic versioning](https://semver.org/spec/v2.0.0.html): `major.minor.patch`.
- **A tag** `vX.Y.Z` on the commit that holds that version.
- **A GitHub Release** for the tag, its notes the version's section of `CHANGELOG.md`, with the package's
  tarball (`kurvball-ashlar-X.Y.Z.tgz`, what `pnpm pack` makes) attached.
- **The docs** at https://ashlar.kurvball.ca, on GitHub Pages, built from the release's tag.
- **npm**: the same version of `@kurvball/ashlar`, published through npm's trusted publishing with
  provenance, while the `NPM_PUBLISH` switch is on; see [Switches](#switches).

The private docs package, `ashlar-docs`, is never versioned or tagged (`ignore` in `.changeset/config.json`).

## What counts as breaking

Other tools, such as [Rehearse](https://github.com/kurvball/rehearse), read Ashlar only through what it prints
and how it exits, so these are Ashlar's public API:

- **The commands and their options**: `ashlar check`, `affected`, `move`, `ledger`, `map`, `drive`,
  `onboard`, `brief`, `snapshot`, `dependents`, `rehearse`, `skill` and `mcp`, and every flag each one takes.
- **The MCP tools** `ashlar mcp` serves, and their arguments.
- **The exit codes**: 0 when all is well, 1 when a check, a drive or the guide fails, 2 when a command or
  the config is wrong.
- **The JSON outputs**, as `schema/*.v1.json` describes them. Each is a contract scenario in `contracts/`,
  which CI compares with the base on every pull request: a change to what a command prints fails unless the
  changeset announces it, with an `announce` block below its summary naming the scenario
  (`rehearse: contracts/check.rehearse.yaml`). Each scenario is marked `contract: true`, so an edit to it, a
  new `setAside` rule, or a scenario renamed or deleted needs the same announcement. The release drops that block
  from `CHANGELOG.md` and the release notes: it is for Rehearse, not for readers.
- **The config**: the keys `ashlar.config.ts` takes and what each one means.
- **The exports** of `@kurvball/ashlar`, `@kurvball/ashlar/reach`, `@kurvball/ashlar/drive` and `@kurvball/ashlar/map`.

| Change                                                                                                                                                                      | Bump      |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| A command, flag, config key, export or output field removed or renamed; an exit code that means something else; a field's type or meaning changed; a new rule on by default | **major** |
| A new command, flag, MCP tool or argument, config key, export or optional output field                                                                                      | **minor** |
| A fix that keeps every shape and meaning                                                                                                                                    | **patch** |

A JSON shape that changes is a major release **and a new schema file**: `dependents.v1.json` stays as it is,
and the new shape is `dependents.v2.json`, with the output's `version` (or `v`) raised. Never edit a v1 schema
to change a shape; adding an optional field is the only edit a v1 schema takes.

A new rule on by default is major because it can fail a project's `ashlar check` on code that passed the day
before: a rule's existing breaks are a rise until the project takes them into its baseline.

## Upgrade guides

Each major version gets an upgrade guide, `docs/src/content/docs/upgrade/vN.mdx`, written in the pull request
that makes the breaking change. It opens with the one command that upgrades. Each breaking change gets an entry:
a short heading naming it, its pull request (`<SourcePR number={…} />`), what it did before and does now, and
what to do, worded "If your project uses…". CI fails a pull request with a `major` changeset that changes
nothing in `docs/src/content/docs/upgrade/` (`scripts/upgrade-guide.ts`).

## Every pull request

1. Make the change on its own branch.
2. Add a changeset. Without prompts, as an agent does:

   ```bash
   pnpm changeset add --patch @kurvball/ashlar -m "ashlar brief names the owner of every file it is given."
   ```

   `--minor` or `--major` instead of `--patch`, as [What counts as breaking](#what-counts-as-breaking) says. The
   message is what users read in the changelog: say what changed for them. It writes
   `.changeset/<random-name>.md`, which you commit with the change. A person can run `pnpm changeset` and answer
   its questions instead.

   A change no user would notice (tests, CI, the release machinery) still needs one, empty:

   ```bash
   pnpm changeset --empty
   ```

   A pull request that touches only `docs/` needs none: the docs package is never released.

   An empty changeset changes no version. While only empty ones are waiting, the Release workflow opens no
   Version Packages pull request and releases nothing (its log says "All changesets are empty. Not creating
   PR"); they stay in `.changeset/` until the next real release deletes them.

3. Open the pull request. CI runs `changeset status --since=origin/<base>` and fails when the pull request
   has no changeset. It also fails when a word in a tracked file is a name reserved for a private project
   (`scripts/private-names.ts`; AGENTS.md says why).

You can also write the file by hand:

```markdown
---
'@kurvball/ashlar': minor
---

`ashlar brief` names the owner of every file it is given.
```

## Release from `main`

1. **Merge pull requests into `main` as usual.** On every push to `main`, the Release workflow
   (`.github/workflows/release.yml`) looks at `.changeset/`. While changesets are waiting, it opens or updates
   one pull request, **Version Packages (main)**, from the branch `changeset-release/main`. That pull request
   runs `pnpm release:version`: `changeset version` raises `package.json`, writes the new section into
   `CHANGELOG.md` and deletes the changesets, then `scripts/changelog.ts` puts the section under the
   changelog's introduction, adds its release date beneath its `## X.Y.Z` heading, and replaces every
   `unreleased` "Added in" in `docs/since.json` and the docs with the new version.
2. **Read the Version Packages pull request.** Its diff is the release: the new version and its changelog
   section. Edit the changelog wording on that branch if it needs it. Check that GitHub doesn't call it
   behind `main`: the workflow rebuilds it on every push to `main`, so a pull request that is behind means
   that run is still going or failed. Wait for it, or re-run it, rather than merging a release that lacks the
   newest changes.
3. **Wait for its checks.** GitHub doesn't run CI by itself for a pull request that a workflow opens or
   updates with `GITHUB_TOKEN`: it holds that `pull_request` run for approval (`action_required`, no jobs).
   The ruleset on `main` counts only that run's checks (**Node 22**, **Node 24**), so the Release workflow
   approves it right after it opens or updates the pull request, and it runs. No personal token is needed. If
   the workflow couldn't (it says so in a warning), approve it yourself: **Approve and run workflows** on the
   pull request, or `gh api -X POST repos/kurvball/ashlar/actions/runs/<run id>/approve`. A run started with
   `gh workflow run ci.yml` shows on the commit too, but doesn't satisfy the ruleset. A commit you push to the
   branch yourself, such as a wording fix, runs CI as usual.
4. **Merge it** with a merge commit. The push to `main` runs the Release workflow again. With no changesets
   left, it runs `pnpm release:publish` (`scripts/release.ts`), which:
   - stops with an error if the tag `vX.Y.Z` exists on another line (a release branch already shipped that
     version): add a changeset so this branch gets the next one;
   - packs the tarball;
   - tags the commit `vX.Y.Z` and pushes the tag, unless it is there;
   - creates the GitHub Release with the version's changelog section as its notes and the tarball attached,
     marked as the latest release, unless it exists;
   - publishes to npm only when that switch is on, under the dist-tag `latest`, with provenance, unless that
     version is there;
   - writes the tag to the file `CHANGESETS_OUTPUT` names, as a `git-tag` event, which is how the Changesets
     action learns that something was released (its `published` output);
   - then, from `main` and while `DOCS_PAGES` is `true`, the Release workflow's `docs` job calls
     `docs.yml` with the new tag, which builds the docs from it and deploys them to GitHub Pages.

Each step skips only itself when it is already done, so **a release that fails halfway is finished by
re-running the Release workflow** on the Version Packages merge commit (Actions › Release › Re-run jobs). Do
the same if a run on that commit was cancelled.

To see what a release would do without doing it, from a checkout of the merged commit:

```bash
node scripts/release.ts --dry-run
```

## Hotfix

**If `main` holds nothing you need to hold back**, a hotfix is an ordinary patch release: fix it on a branch,
add a `patch` changeset, merge, then merge the Version Packages pull request. Done.

**If `main` holds unreleased work that mustn't ship yet** (a major change waiting, for instance), fix the
released line on its own branch:

1. Branch from the last tag of that line, named for its major version:

   ```bash
   git fetch --tags
   git switch -c release/1.x v1.1.0
   git push -u origin release/1.x
   ```

   If `release/1.x` already exists, use it: `git switch release/1.x && git pull`.

2. Fix it on a branch off `release/1.x`, with a `patch` changeset, and open the pull request **into
   `release/1.x`**. CI runs on it, and checks the changeset against `release/1.x`.
3. Merge it. The Release workflow runs on `release/1.x` as it does on `main`: it opens **Version Packages
   (release/1.x)** from `changeset-release/release/1.x` into `release/1.x`, and starts CI on it.
4. Merge that pull request. The workflow tags `v1.1.1` and creates its GitHub Release, **not** marked as the
   latest (`--latest=false`), so `main`'s newest release keeps that place. When npm is on, it publishes under
   the dist-tag `release-1.x`, never `latest` (npm refuses a dist-tag such as `v1` that reads as a version
   range).
5. Bring the fix forward to `main`: open a pull request from a branch off `main` that cherry-picks the fix's
   commit (not the version commit):

   ```bash
   git switch -c forward/fix-name main
   git cherry-pick <the fix's commit>
   ```

   Keep the changeset the cherry-pick brought with it; add one only if it brought none.

   Changesets makes one bump from every changeset waiting, so two patches still make one patch. If `main` has
   not released since the line was cut and everything waiting on it is a patch, its next Version Packages
   pull request shows the very version the hotfix took (`1.1.1`), and the release would stop with the "exists
   on another line" error. Before merging that pull request, raise one waiting changeset to `minor` (edit its
   front matter on `main`), so `main` ships `1.2.0`. If it was merged anyway, nothing was tagged: add a
   changeset and the next Version Packages pull request moves past the taken version.

   `main` then ships the fix in its next release, and `CHANGELOG.md` on `main` gains that release's section;
   the hotfix's own section stays on `release/1.x` and in its GitHub Release.

## Switches

Each is written into the Release workflow and off until its repository variable says otherwise.

### npm

Ashlar publishes through npm's [trusted publishing](https://docs.npmjs.com/trusted-publishers). The release job
proves which workflow it is with GitHub's OIDC token (`id-token: write`), so no npm token is kept anywhere, and
npm attaches provenance naming the commit and the run. The job runs Node 24, whose npm knows how (11.5.1 or
later); `scripts/release.ts` stops before tagging when the npm it finds is older. It runs
`npm publish <tarball> --tag latest --access public --provenance`, or `--tag release-<major>.x` from a
`release/*` branch. The job restores no cache, as npm advises for a job that publishes.

npm links a trusted publisher only to a package that exists, so the first version goes out with a token, once:

1. Make sure the `kurvball` organization on npm owns the `@kurvball` scope, and that your account may publish
   to it.
2. Create a granular access token on npmjs.com that may read and write packages (all packages, or the
   `@kurvball` scope), with **Bypass two-factor authentication** on and the shortest expiry. Add it as the
   repository secret `NPM_TOKEN`.
3. Add the repository variable `NPM_PUBLISH` = `true`.
4. Merge the waiting Version Packages pull request. The release publishes `@kurvball/ashlar` with the token,
   still with provenance.
5. On npmjs.com, open `@kurvball/ashlar` › **Settings** › **Trusted publishing**, choose **GitHub Actions**, and
   enter the organization `kurvball`, the repository `ashlar` and the workflow filename `release.yml`, with no
   environment. Under **Allowed actions**, allow **npm publish**: the workflow publishes directly, and staged
   publishing is always allowed.
6. Delete the token on npmjs.com, and the `NPM_TOKEN` secret. Then choose **Require two-factor authentication
   and disallow tokens** in the package's **Settings** › **Publishing access**.
7. Release again within two days. npm drops a trusted publisher whose first publish doesn't come within two
   days of linking it.

From then on each release publishes through trusted publishing alone. A user pins a release with
`pnpm add -D @kurvball/ashlar@1.3.0`, or a line with `@kurvball/ashlar@^1`.

While `NPM_TOKEN` is unset, the release log warns `Failed to replace env in config: ${NODE_AUTH_TOKEN}`:
`setup-node` writes an `.npmrc` that reads the token, and there is none. Trusted publishing doesn't need it.

### The docs on GitHub Pages

They are on: https://ashlar.kurvball.ca, GitHub Pages under a custom domain (a DNS `CNAME` record `ashlar` →
`kurvball.github.io`, the domain set in **Settings › Pages**, and **Enforce HTTPS** on). Pages needs a public
repository, or GitHub Pro for a private one. To switch them on elsewhere:

1. Turn Pages on with GitHub Actions as its source: `gh api -X POST repos/<owner>/<repo>/pages -f
build_type=workflow` (or **Settings › Pages › Source: GitHub Actions**).
2. Add the repository variable `DOCS_PAGES` = `true`.

`.github/workflows/docs.yml` deploys them. It builds the docs from a tag, a branch or a commit (its `ref`
input; empty means the latest release), with the Pages address (`DOCS_SITE`) and path (`DOCS_BASE`, empty at a
domain's root), and deploys `docs/dist`. Two things run it:

- **A release from `main`**: the Release workflow's `docs` job calls it with the new tag, so the site always
  shows what was last released.
- **You, at any time**, to deploy without a release, for a fix to the docs alone or after switching Pages on:

  ```bash
  gh workflow run docs.yml
  gh workflow run docs.yml -f ref=v1.1.1
  ```

  Run it from `main` (the default): the `github-pages` environment deploys only from the default branch.

It builds in one job and deploys in another. If the deploy fails, re-run the failed jobs: the deploy runs
again on the build's one artifact (re-running a job that uploads it again would leave two, which the deploy
refuses).

With its own domain, Pages serves the site at the root: `configure-pages` gives no path, and the deploy builds
the site just as CI does, with Starlight's link validator on. Without a domain, Pages serves a repository's
site under a path (`<owner>.github.io/<repo>/`), which a copy of this setup gets until it has one. Then
`DOCS_BASE` is that path, and `docs/scripts/build.ts` moves every root link under it once the site is built,
Starlight's pages, the Markdown and the components alike. Every docs build, with a path or without, then
checks every internal link and asset of the built site: each must lead to a file, and each `#anchor` to an id
on its page, or the build fails. CI builds the docs at the root, as Pages serves them.

## Repository settings the workflow needs

- **Settings › Actions › General › Workflow permissions: "Allow GitHub Actions to create and approve pull
  requests"**, so the Release workflow can open the Version Packages pull request. Turn it on for every
  repository that runs this workflow. In an organization, the organization's own Actions settings must allow
  it first.
- A ruleset on `main` with no bypass: a pull request with its review threads resolved, the checks **Node 22**
  and **Node 24**, merge commits only, and no force-push or deletion. With it, the Version Packages pull
  request needs its held CI run approved, which the Release workflow does (step 3 of the release).
- Nothing else: the workflow uses `GITHUB_TOKEN` only.

## Copying this setup to another repository

[Rehearse](https://github.com/kurvball/rehearse) and other projects can take this pipeline as it is. What to
change:

- `.changeset/config.json`: the `ignore` list (private packages that are never released) and `baseBranch`.
- `pnpm-workspace.yaml`: list `'.'` when the released package is the workspace's root, or Changesets won't see
  it.
- `release.yml`: the branches it runs on, if the default branch isn't `main`, and its `docs` job, or drop that
  job if there is no docs site.
- `docs.yml`: the docs' build command and output folder; `docs/scripts/build.ts` for the base path and the
  link check. Which branch is the main line (the latest
  release, the `latest` dist-tag, the docs) comes from the repository's default branch, which the workflow
  passes to `scripts/release.ts` as `RELEASE_MAIN_BRANCH`.
- `ci.yml`: a `workflow_dispatch` trigger, the changeset check, and `fetch-depth: 0`.
- `package.json`: the `changeset`, `release:version` and `release:publish` scripts, Prettier, and Node 22.18 or
  later to run the `.ts` scripts directly.
- `CHANGELOG.md`: a title line, an introduction paragraph and at least one older `## ` version section;
  otherwise `scripts/changelog.ts` leaves the new section where Changesets put it.
- The repository setting below. And tag the current version (`vX.Y.Z`) before the pipeline's first run, or
  the first push releases that version straight away.

## Without the workflow

If the workflow can't run, a person can do the same by hand from a clean checkout of the branch:

```bash
pnpm release:version
git commit -am "Version Packages (main)" && git push
pnpm release:publish
```

`release:publish` needs `gh` signed in, with the right to push tags and create releases.
