---
'@kurvball/ashlar': patch
---

What Ashlar says when it refuses carries no home folder, on stderr and in the error object's `says` and `file` alike: a path in the folder it runs in shows from there (the folder itself as "this folder"), a path in the home folder shows from `~`, and any other path stays whole.
