---
'@kurvball/ashlar': patch
---

Each contract scenario in `contracts/` is marked `contract: true`, with Rehearse 1.12.0: editing a scenario, setting more aside, or deleting one now fails CI unless a changeset announces it, as a change to a command's JSON output already did.

```announce
rehearse: contracts/affected.rehearse.yaml
rehearse: contracts/brief.rehearse.yaml
rehearse: contracts/check.rehearse.yaml
rehearse: contracts/dependents.rehearse.yaml
rehearse: contracts/error.rehearse.yaml
rehearse: contracts/gate.rehearse.yaml
rehearse: contracts/init.rehearse.yaml
rehearse: contracts/map.rehearse.yaml
rehearse: contracts/onboard.rehearse.yaml
rehearse: contracts/rehearse.rehearse.yaml
```
