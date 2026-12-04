---
paths:
  - 'desktop/src/features/settings/**'
owner: '@ana'
date: 2026-12-03
gotcha: scheme-reset
---

# The scheme is saved before the window reloads

Save the colour scheme through `client/`, and wait for it, before the window reloads. A reload that came
first once reset every user's scheme to light.
