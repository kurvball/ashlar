# Examples

[Kurvball](https://www.kurvball.ca), where a team agrees on what to build, run on Ashlar from a scratch clone.
`prove.sh` clones the project at a pinned commit into a scratch folder, installs Ashlar's packed tarball beside
the clone, and runs Ashlar there. It never pushes and never touches your own checkout of the project.
Kurvball's repository is private, so the script needs access to it to clone it.

| Example                  | What it shows                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`kurvball/`](kurvball/) | A Tauri desktop app, a Fastify API and a worker, with their own architecture gate: Ashlar runs beside it, takes a baseline first, and adds two reach scripts. |

```sh
pnpm install
examples/kurvball/prove.sh
```

`WORK=<folder>` chooses where the clone and its answers go, `REPO=<url or path>` clones another copy, and
`TARBALL=<file>` installs a tarball you already packed. Each command's JSON is kept in `$WORK/out`. The
default `REPO` is an SSH address; with HTTPS or `gh` sign-in, give `REPO` the repository's HTTPS address.

`lib.sh` holds what a `prove.sh` shares, and `validate.mjs` checks an answer against a JSON Schema,
Ashlar's or [Rehearse's](https://rehearse.kurvball.ca/reference/json/).
