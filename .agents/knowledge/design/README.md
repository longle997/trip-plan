# TripPlan design knowledge (compact)

Owner: Long. Authority: Figma file, then project-store preferences, then live UI.

## Source

- Figma: https://www.figma.com/design/tuoI2lJLWpT4p3o6GWWhmM/TripPlan-%C2%B7-Clickable-UI-Reference?node-id=0-1
- fileKey: `tuoI2lJLWpT4p3o6GWWhmM`
- Pages observed this setup (Figma MCP `get_metadata`, 2026-12-19): `0:1` Desktop · Original TripPlan; `3:5856` Mobile · Original TripPlan
- Auth smoke: Figma `whoami` handle Long, plan Long Nhi's team / pro. Not a license to edit the file during setup.
- Reusable preferences: Grok Build project store `preferences.md` when mounted (form/button/color first-class; sticky add layout; no in-app map pins; keep current mobile header and section bar; locked Lịch trình day picker)

## Confirmed vs observed

- CONFIRMED: this Figma file is source of truth for design, design-to-code, and UI checks.
- OBSERVED: current app in `frontend/` may differ from Figma; mismatch is not automatically an approved redesign.
- PROPOSED preferences in the project store apply when doing enhance-ui work; a task approval is not a permanent token change.

## Use in workflows

- U1–U3 and `enhance-ui`: read this guide, Figma, and visual assurance (`.agents/skills/enhance-ui/references/visual-assurance.md`).
- Preserve vs redesign: preserve is default. Redesign needs exact concept selection; `ui-concept` and paid `design-image` providers are not bound yet (PENDING).
- Do not generate real project mockups during ordinary setup.

## Gaps

- No extracted token table from Figma this run.
- No ui-concept provider binding.
- Design-image smoke (synthetic paid generation) not run.
