# Marquee's gate answer, vendored

These files are copied as they are from Marquee's `schema/v1/`, at its commit
`3a69cceb2d4fa6b375be720fc01ab0451cc81177`:

- `v1/check.schema.json`, whose `$defs.answer` is the gate answer every Kurvball tool prints with `--gate`. Its
  `$id` is `https://marquee.kurvball.ca/schema/v1/check.schema.json#/$defs/answer`.
- `v1/samples/answer-ashlar.json` and `v1/samples/answer-minimal.json`, two answers that meet it.

Ashlar's tests validate what `ashlar check --gate` prints against it, so CI needs no copy of Marquee. Within v1
the answer only gains optional fields, and a reader ignores fields it doesn't know. When Marquee publishes a new
version, copy the files again and say so here.
