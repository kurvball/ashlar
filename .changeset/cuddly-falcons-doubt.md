---
'@kurvball/ashlar': minor
---

`ashlar check --gate` prints the gate answer a pull request report reads: `ok`, a one-line summary, the rules whose counts moved as Markdown, and each count that rose as an `error` annotation on the lines the change wrote, with an id that stays the same across runs. It exits 0 when no count rose and 1 when one did. Its shape is `https://marquee.kurvball.ca/schema/v1/check.schema.json#/$defs/answer`.
