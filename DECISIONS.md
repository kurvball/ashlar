# Decisions

Each line is a decision a person made: its date, its owner, the area it covers, and its kind when it is not a
plain decision. Add a line only on a person's word. `ashlar onboard` reads them into the guide in
`onboarding/`, and `ashlar brief` gives each agent the ones for its area.

- 2026-12-03 @daguenette [*] owner: @daguenette
- 2026-12-03 @daguenette [*] Ashlar is made by Kurvball as open source, at kurvball/ashlar.
- 2026-12-03 @daguenette [*] MIT, copyright Kurvball, as for every Kurvball open-source project.
- 2026-12-03 @daguenette [*] Questions and ideas go to GitHub Discussions, not Discord; issues are for bugs and accepted work.
- 2026-12-03 @daguenette [*] Security escalations and conduct reports go to oss@kurvball.ca; security reports start in GitHub's private vulnerability reporting.
- 2026-12-03 @daguenette [*] The command stays `ashlar`, and the package is not published to npm.
- 2026-12-03 @daguenette [*] Other tools read Ashlar only through commands that print JSON, and never require it.
- 2026-12-03 @daguenette [*] Rehearse never requires Ashlar: Ashlar fills Rehearse's blocks for the projects that use Ashlar.
- 2026-12-03 @daguenette [*] The stacks stay TypeScript (electron, tauri, web) in v1; Python comes in v2.
- 2026-12-03 @daguenette [*] Onboarding knowledge belongs to Ashlar, not to the tools that read it, such as Rehearse.
- 2026-11-16 @daguenette [src/plugin, ledger.json] Every rule comes from a correction, names its replacement, ships with its case as a test, and needs the developer's yes.
