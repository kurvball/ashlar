---
title: Adopt Ashlar in an existing repository
description: Install Ashlar from a tarball, lay out your apps, take a baseline of today's breaks, and fail CI only when a file gets worse.
sidebar:
  order: 1
---

At the end of this guide, `ashlar check` runs in CI and fails only when a file gets worse than it is today.

The examples come from a small repository: a Tauri desktop app in `apps/desktop`, an API in `apps/api`, and a
package in `packages/money`. The outputs are what Ashlar printed there.

1. Build the tarball. Ashlar is not on npm, so you pack it from its repository:

   ```sh
   git clone https://github.com/kurvball/ashlar.git
   cd ashlar
   pnpm install
   pnpm pack
   ```

   `pnpm pack` builds `dist/` and writes `kurvball-ashlar-<version>.tgz`: put the version it prints in place of
   `<version>` below. Ashlar needs Node 22.18 or later, and Git.

2. Install it in your repository as a dev dependency:

   ```sh
   pnpm add -D ../ashlar/kurvball-ashlar-<version>.tgz
   ```

   With npm, `npm install -D ../ashlar/kurvball-ashlar-<version>.tgz`. Your `package.json` now names the tarball's path,
   so CI needs the tarball too: keep it in the repository, for example as `vendor/kurvball-ashlar-<version>.tgz`, and add
   it from there.

   Run Ashlar with `pnpm exec ashlar`, `yarn ashlar` or `npx --no-install ashlar`. Never run a bare
   `npx ashlar`: a package named `ashlar` on npm is someone else's, and `npx` would download and run it.

3. Write `ashlar.config.ts` at the root, with one app for each app in the repository:

   ```ts
   import { defineConfig } from '@kurvball/ashlar';

   export default defineConfig({
     include: ['apps', 'packages'],
     apps: [
       { root: 'apps/desktop', stack: 'tauri' },
       { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
     ],
   });
   ```

   `include` names the folders Ashlar checks. Each app names its stack, `electron`, `tauri` or `web`, and the
   stack says where its sides live: for Tauri, the screens in `src/`, the host in `src-tauri/`, features in
   `src/features/*`. The API has no screens, so it has no renderer, and each folder in its `src/` is an area.
   [Config](/reference/config/) lists every key and its default.

4. Run the check once, to see what is there:

   ```console
   $ pnpm exec ashlar check
   Ashlar checked 9 files in 0.2 s: 6 counts rose.

   no-comment in apps/api/src/orders/index.ts: 1, up from 0
     apps/api/src/orders/index.ts:3:1
     Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.

   no-effect in apps/desktop/src/features/cart/Cart.tsx: 1, up from 0
     apps/desktop/src/features/cart/Cart.tsx:6:3
     `useEffect` belongs to `client/` and `primitives/`. A feature that needs one needs a hook in `primitives/`, named for what it does, instead.

   no-timer in apps/desktop/src/features/cart/Cart.tsx: 1, up from 0
     apps/desktop/src/features/cart/Cart.tsx:8:19
     A timer patches over a render you don't control. Use a hook from `primitives/`, named for what it waits on.

   feature-reach in apps/desktop/src/features/cart/reach.ts: 1, up from 0
     apps/desktop/src/features/cart/reach.ts:1:1
     Every feature folder holds a reach script, `reach.ts`: the developer's way to the feature as drive steps, ending on a snapshot of what it reaches. It is plain data that imports only types. Write one, then run it with `ashlar drive <feature>`.

   feature-reach in apps/desktop/src/features/search/reach.ts: 1, up from 0
     apps/desktop/src/features/search/reach.ts:1:1
     Every feature folder holds a reach script, `reach.ts`: the developer's way to the feature as drive steps, ending on a snapshot of what it reaches. It is plain data that imports only types. Write one, then run it with `ashlar drive <feature>`.

   no-comment in packages/money/src/total.ts: 1, up from 0
     packages/money/src/total.ts:1:1
     Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.
   ```

   It exits with 1. With no baseline, every count must stay at zero, and an existing repository has breaks.
   If a break is in the wrong place, the layout is wrong: fix the app's folders in the config and run it again.

5. Take the baseline:

   ```console
   $ pnpm exec ashlar check --shrink
   Ashlar checked 9 files in 0.2 s and took the baseline: 6 breaks in ashlar.baseline.json.
   ```

   The baseline holds each file's count for each rule:

   ```json
   {
     "feature-reach": {
       "apps/desktop/src/features/cart/reach.ts": 1,
       "apps/desktop/src/features/search/reach.ts": 1
     },
     "no-comment": {
       "apps/api/src/orders/index.ts": 1,
       "packages/money/src/total.ts": 1
     },
     "no-effect": {
       "apps/desktop/src/features/cart/Cart.tsx": 1
     },
     "no-timer": {
       "apps/desktop/src/features/cart/Cart.tsx": 1
     }
   }
   ```

   Commit `ashlar.baseline.json`. From now on, `check` passes while no file's count rises above it:

   ```console
   $ pnpm exec ashlar check
   Ashlar checked 9 files in 0.1 s: no count rose.
   ```

6. Run the check in CI. Give it a script in `package.json`:

   ```json
   {
     "scripts": {
       "check": "ashlar check"
     }
   }
   ```

   Then run `pnpm check` in your CI job. On GitHub Actions:

   ```yaml
   steps:
     - uses: actions/checkout@v4
       with:
         fetch-depth: 0
     - uses: pnpm/action-setup@v4
     - uses: actions/setup-node@v4
       with:
         node-version: 22
         cache: pnpm
     - run: pnpm install --frozen-lockfile
     - run: pnpm check
   ```

   `fetch-depth: 0` gives the job the `main` branch. Ashlar compares against it to tell which lines a change
   wrote: a comment on those lines fails even when another comment in the file went, so the count stayed the
   same.

   ```console
   $ pnpm check
   Ashlar checked 12 files in 0.2 s: 1 count rose.

   no-comment in apps/api/src/sales/index.ts: 1 new one on lines changed since main. None may be added, even where others went.
     apps/api/src/sales/index.ts:4:3
     Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.
   ```

   A change that adds a break fails the same way, with the message the agent reads:

   ```console
   $ pnpm check
   Ashlar checked 9 files in 0.2 s: 1 count rose.

   no-comment in apps/api/src/db/index.ts: 1, up from 0
     apps/api/src/db/index.ts:2:3
     Comments go stale and nothing checks them. Rename it, or write a test. Git leads from any line to the item or task that wrote it.
   ```

7. Lower the baseline as breaks go. When a fix takes a count down, as a reach script for the cart feature
   does here, `check` says so:

   ```console
   $ pnpm check
   Ashlar checked 10 files in 0.2 s: no count rose.
   1 break in the baseline is gone: `ashlar check --shrink` lowers it.
   ```

   ```console
   $ pnpm check --shrink
   Ashlar checked 10 files in 0.2 s: no count rose.
   The baseline now holds 5 breaks.
   ```

   `--shrink` only ever lowers a count. Commit the baseline with the fix.

8. Turn a rule off, if it is wrong for the whole project. No comment in code can turn a rule off, so it goes
   in the config:

   ```ts
   import { defineConfig } from '@kurvball/ashlar';

   export default defineConfig({
     include: ['apps', 'packages'],
     apps: [
       { root: 'apps/desktop', stack: 'tauri' },
       { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
     ],
     rules: { 'no-timer': 'off' },
   });
   ```

   ```console
   $ pnpm check
   Ashlar checked 9 files in 0.2 s: no count rose.
   1 break in the baseline is gone: `ashlar check --shrink` lowers it.
   ```

   The rule's counts in the baseline are now gone, and `pnpm check --shrink` takes them out.

9. Replace a rule's message with your own words, such as the name of your own hook:

   ```ts
   import { defineConfig } from '@kurvball/ashlar';

   export default defineConfig({
     include: ['apps', 'packages'],
     apps: [
       { root: 'apps/desktop', stack: 'tauri' },
       { root: 'apps/api', stack: 'web', main: ['src'], renderer: [], shared: [], areas: ['src/*'] },
     ],
     messages: {
       'no-timer':
         'A timer patches over a render you don’t control. Wait with `useDebounced` from `primitives/`.',
     },
   });
   ```

   ```console
   $ pnpm check
   Ashlar checked 9 files in 0.2 s: 1 count rose.

   no-timer in apps/desktop/src/features/search/Search.tsx: 1, up from 0
     apps/desktop/src/features/search/Search.tsx:4:36
     A timer patches over a render you don’t control. Wait with `useDebounced` from `primitives/`.
   ```

   The same words reach `ashlar ledger`, `ashlar brief` and the onboarding guide.

## Related

- [The ratchet](/concepts/ratchet/)
- [Rules](/concepts/rules/)
- [Config](/reference/config/)
- [Write a reach script](/guides/reach-scripts/), for the `feature-reach` breaks the baseline now holds
- [Move files without losing the ratchet](/guides/move-files/)
- [Kurvball](/examples/kurvball/), a real repository that took its baseline this way
