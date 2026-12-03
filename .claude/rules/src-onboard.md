---
paths:
  - 'src/onboard/**'
  - 'src/knowledge/**'
owner: '@daguenette'
date: 2026-12-03
gotcha: no-access-in-briefs
---

# A brief never carries access

A brief gives an agent only its area's rules and decisions. It never carries an `access` line. Knowledge
files never hold a secret at all: `ashlar onboard` and `ashlar brief` refuse a file with a value shaped like
one, naming the file and line. Keep both guards when you change the brief or the readers, and test them.

The guide is generated and deterministic: no dates but the decisions' own, and no names guessed from Git.
