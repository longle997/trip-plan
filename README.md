# TripPlan

TripPlan is a shared trip-planning application. Start with the [project knowledge index](docs/knowledge/README.md); see the [frontend](frontend/README.md), [backend](backend/README.md), and [database](supabase/README.md) documentation for development and operational details.

## Local AI SDLC skills

This repository uses the v2.19 kit from [ai-sdlc-workflow](https://github.com/longle997/ai-sdlc-workflow) (`a6b9a087`). Canonical skills and workflow files live under `.agents/`. Cursor is the daily host. The older Codex `$sdlc-work` snapshot was removed on `main`.

### Cursor (v2.19)

Start a new Cursor session after pulling these files so skills and `.cursor/agents/` are discovered. Invoke explicitly:

```text
/implement-feature quick Add trip sharing by link
/implement-feature standard APP-101
/fix-bug itinerary date picker skips a day
/explain-code simple How does login work?
/enhance-ui preserve Improve mobile itinerary
/documentation project
/update-skills check all
```

If native `/skill` discovery fails, open `.agents/skills/<name>/SKILL.md` and forward the original arguments. Feature records go under `.sdlc/changes/<task-id>/` (existing parent). Do not migrate old task folders. Specialist marketplace providers are not bound yet; built-in fallback applies until a Stop 0 acquisition.

Stack: Vite SPA + FastAPI + Supabase + Vercel. Production Vercel project is **go-mates**, not tripplan-blond. Figma source of truth: fileKey `tuoI2lJLWpT4p3o6GWWhmM`.

If you still need Codex-specific `$sdlc-work` instructions, they are not in this tree; use the Cursor commands above.
