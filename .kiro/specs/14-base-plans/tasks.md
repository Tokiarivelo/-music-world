# Tasks — 14 base plans

One task = one commit (`14-base-plans: <n> <summary>`). One phase = one branch, one PR merged to `main`.

## Phase 1 — Plans (`phase-L01-base-plans`)

- [x] 1.1 `engine/base-plan.ts` table and `buildCity` reading a plan: street thinning, lot width, built share per band, orientation (grid / radial), tall variants near the keep, river shape, town share; tests (ring unchanged, every plan valid, placement differs per plan)
  - _Requirements: 1, 2, 6, 10_
- [x] 1.2 Walls with gates and a keep in the `City`; geometry in the ground mesh; tests
  - _Requirements: 3, 5, 9_
- [x] 1.3 Farmland band between town and river in the ground geometry; tests
  - _Requirements: 4, 9_
- [x] 1.4 Schema `generators.plan` (pydantic enum, `make schemas`, zod), `cityOf` reads it; contract test
  - _Requirements: 1, 7_
- [ ] 1.5 Editor: plan picker in the generators panel (preview, i18n en/fr/mg)
  - _Requirements: 7_
- [ ] 1.6 Featured templates: one per plan (`hamlet`, `districts`, `citadel`, `bastion`, `island`), notes-build-world and budget tests
  - _Requirements: 8_
- [ ] 1.7 Docs (`PROJECT.md`, design.md as built, world-base skill), handoff, tick, PR merged
