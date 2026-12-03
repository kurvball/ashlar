# Rehearse's contract, vendored

These are Rehearse's v1 JSON Schemas, copied from Rehearse's `schema/v1/` at commit
`f2ad907e146ca3c1b9e5f6ae05ea3b3836499694` (2026-12-03, "Merge phase 1: the contract"), and still the same at `e3c23a4` ("Merge phase 2: run and compare"). Ashlar's tests validate
what `ashlar dependents` and `ashlar rehearse` print against them, so CI needs no copy of Rehearse.

A few `description` texts here are reworded where they named a private project, as no file in this
repository may (see AGENTS.md); every other key is as Rehearse publishes it, so validation is the same.

Rehearse promises that within v1 its schemas only gain optional fields. When Rehearse publishes a new version,
copy the files again and say so here.
