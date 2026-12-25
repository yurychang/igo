# AGENTS.md

## Agent skills

### Issue tracker

Issues and specs are tracked locally in Markdown under `.scratch/`.
See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels.
See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout with a root glossary and architecture decisions.
See `docs/agents/domain.md`.

## Git commits

After completing each task, verify the result and automatically create a local Git commit for that task without asking for confirmation. Stage only changes belonging to the task. Preserve unrelated working tree and index changes. Skip empty commits. Report the commit hash, or explain any failure to commit. Push only when explicitly requested.
