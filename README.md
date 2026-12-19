# trip-plan

## Local AI SDLC skills

This repository uses the v2.19 kit from [ai-sdlc-workflow](https://github.com/longle997/ai-sdlc-workflow) (`a6b9a087`). Canonical skills and workflow files live under `.agents/`. Cursor is the primary host in Grok Build; the older Codex `$sdlc-work` harness is preserved and is not deleted.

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

### Codex (preserved)

This project still has editable Codex SDLC skills under `.agents/skills/sdlc-*`. Open the project in Codex and start a new session to discover them. Invoke the main workflow explicitly with a task type, mode, and request:

```text
$sdlc-work feature standard Add trip sharing by link
$sdlc-work bug quick Fix the itinerary date picker
$sdlc-work spike standard Compare offline storage approaches
```

Choose `quick` for a small, clear task, `standard` for normal engineering work, `extended` for approval at each applicable stage, or `auto` to let the workflow select a mode. Task types are `feature`, `bug`, and `spike`.

Check the setup with:

```text
$sdlc-doctor codex /home/long/trip_plan/trip-plan
```

The workflow is a skill, not a separately selectable agent. Customize its instructions and role references in `.agents/skills/sdlc-work/`; its model-routing policy is in `.agents/skills/sdlc-work/config/model-routing.json`. The local files are a snapshot and do not automatically update when the source checkout changes.

For live SDLC progress and optional diagnostic tracing, see [observability](.agents/skills/sdlc-work/references/practices/observability.md). Request `debug` to include detailed observed events; request a `trace.jsonl` to persist them in an existing authorized task directory. Traces do not replace task state or runtime evidence.

Older AI SDLC plugins may still be installed globally. The project configuration disables them, but their effective status has not been verified in a fresh session. If there is ambiguity, explicitly ask Codex to use `.agents/skills/sdlc-work/SKILL.md` from this project.
