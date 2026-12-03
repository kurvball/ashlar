# Kurvball

[Kurvball](https://www.kurvball.ca) is where a team agrees on what to build. Its repository holds a Tauri
desktop app (`apps/desktop`), a Fastify API (`apps/api`), a worker (`apps/worker`) and shared packages. It has
its own architecture gate (ESLint and `pnpm architecture`), so Ashlar runs beside it here as a read-only
proof: the clone is never pushed, and nothing in Kurvball changes. The repository is private, so the proof
runs only with access to it.

- [`ashlar.config.ts`](ashlar.config.ts): the desktop as a `tauri` app (features in `src/features/*`, the
  client in `src/platform`, primitives in `src/ui`), the API and the worker as `web` apps with no renderer,
  and the domain packages as onboarding areas.
- [`reach/`](reach/): two reach scripts, for the Ideas and Settings features, written from the labels in
  Kurvball's code. Kurvball has no drive command, so they are data the map shows, not walked.
- [`prove.sh`](prove.sh): takes a baseline (`check --shrink`), then runs `check`, `affected`, `map`,
  `onboard`, `brief` and `snapshot`, validating each answer against Ashlar's schemas.

## The API and the worker

They are `web` apps with `renderer: []`: one process, no features, no client and no primitives. So:

- `ashlar map` lists no feature of theirs; the map is the desktop's.
- The rules that are about two processes or about features don't apply to them. A brief for an API file
  carries `public-api-only`, `no-comment`, `no-disable` and `max-lines`, never `no-cross-process-import`.
- `onboard` takes each folder under `apps/api/src` as an area (`areas: ['src/*']`), and the worker, which names no areas (`areas: []`), as none. The domain modules in `packages/modules/*` are areas through
  `onboard.areas`.

## Beside Kurvball's own gate

Kurvball's gate allows what Ashlar counts, so Ashlar takes a baseline first and holds every file to it. Its
first `check` fails, as it should; after `check --shrink` it passes, and from then on no file may get worse.
Ashlar's findings are a second opinion here, not a gate Kurvball runs.

## What the proof shows

At Kurvball's commit `b4a57d57`:

| Command                                                        | Answer                                                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ashlar check --shrink`, then `check`                          | 3,316 files in about 2.3 s; the baseline holds about 439,000 counts (mostly `max-lines` and `no-comment`) and the check passes |
| `ashlar affected` on a desktop feature's file and an API route | 179 tests                                                                                                                      |
| `ashlar map`                                                   | 18 features, 2 with the example's reach scripts, 274 proofs                                                                    |
| `ashlar onboard`                                               | 53 areas, 71 questions: what to know about each area, how to reach 16 features, who owns what, whether the README is current   |
