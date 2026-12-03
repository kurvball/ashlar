# Security

## Supported versions

Before 1.0.0, only the latest minor version gets security fixes.

| Version | Fixed |
| ------- | ----- |
| 0.1.x   | Yes   |
| 0.0.x   | No    |

When 0.2.0 comes out, 0.1.x stops getting fixes, and so on.

## Reporting a vulnerability

Report it privately through GitHub: on the repository's **Security** tab, choose **Report a vulnerability**
([direct link](https://github.com/kurvball/ashlar/security/advisories/new)). Don't open a public issue, a pull
request or a discussion for it.

Say:

- what an attacker can do, and what they need first;
- the steps to reproduce it, with the Ashlar version, Node version and operating system;
- the smallest repository or config that shows it, if you have one.

## What to expect

1. The maintainer answers in the report, says whether it is taken as a vulnerability, and asks what's missing.
2. If it is, the fix is made in private and released as a patch of the latest minor version.
3. The advisory is published with the release. It credits you, unless you'd rather it didn't.

Please keep it private until the advisory is published.

## Ashlar runs a repository's code

Running Ashlar in a repository runs code from that repository:

- it imports `ashlar.config.ts` (or `.mts`, `.js`, `.mjs`) with Node, and a config is a module that runs as it
  loads;
- `ashlar check`, `move`, `map` and `drive` load each feature's reach script with Node;
- `ashlar drive` runs the drive command the config names, through the shell;
- it runs oxlint, with Ashlar's own plugin, on the files the config includes.

So treat a repository's `ashlar.config.ts` and its reach scripts as code. Running Ashlar in a repository you
don't trust is like running its scripts. A config or reach script doing harm when you run Ashlar is not a
vulnerability in Ashlar. A way for a repository to run code through Ashlar when it has no config or reach
script that asks for it is.
