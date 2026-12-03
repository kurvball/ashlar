---
paths:
  - 'src/plugin/**'
  - 'ledger.json'
owner: '@daguenette'
date: 2026-11-16
---

# Rules come from corrections

Add a rule only for a correction a person made. Give it an entry in `ledger.json`: what it says, where it
applies, what it corrected, the prose it replaces and its case. Its case is a test named after what went
wrong, in the rule's test file, and the ledger names that test. The message tells the agent what to do
instead, in one or two sentences.
