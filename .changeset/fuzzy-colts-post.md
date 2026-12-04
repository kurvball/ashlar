---
'@kurvball/ashlar': minor
---

With `--json`, a command that can't do what it was asked prints the error object on stdout, `{ v: 1, ok: false, error: { code, says, file?, line? } }`, in `schema/error.v1.json`: the same shape as Rehearse's and Marquee's refusals. Its exit code is unchanged, 2. An MCP tool's refusal carries the same object. Without `--json`, the sentence still goes to stderr.
