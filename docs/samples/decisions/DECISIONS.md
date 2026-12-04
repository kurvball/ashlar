# Decisions

- 2026-12-01 @sam [*] owner: @sam
- 2026-12-01 @sam [apps/api] owner: @lee
- 2026-12-01 @sam [apps/api] setup: `pnpm --filter api dev` starts it on port 3000, on the seeded database.
- 2026-12-02 @lee [apps/api/src/db] rule: Every query goes through `rows`, so a test can swap the database.
- 2026-12-02 @lee [apps/api/src/db] access: @lee grants access to the staging database.
- 2026-12-02 @sam [README.md] trust: Current, and @sam keeps it.
