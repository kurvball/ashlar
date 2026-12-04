---
paths:
  - 'apps/desktop/src/features/**'
owner: '@sam'
date: 2026-12-02
gotcha: SHOP-142
---

# Prices are cents

Every price in a feature is a whole number of cents. Show it with `formatPrice` from `packages/money`, never by
dividing by 100 in the feature.
