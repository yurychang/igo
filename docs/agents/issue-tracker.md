# Issue tracker — Local Markdown

Issues and specs live as Markdown files in `.scratch/`.

## Conventions

- One directory per feature at `.scratch/<feature-slug>/`.
- Store specifications in `spec.md`.
- Store individual tickets in `issues/<NN>-<slug>.md`,
  numbered from 01.
- For open tickets, use `Status:` for [triage](triage-labels.md) and `Progress:` for execution. Omit triage on resolved tickets. A spec may use `Progress: delivered` for a working delivery with separate acceptance tickets.
- Append conversation history under `## Comments`.

## Publishing and fetching

Create directories as needed when publishing.
Fetch tickets by their referenced path or issue number.

## Wayfinding operations

- Store the effort map in `.scratch/<effort>/map.md`.
- Store child tickets in `issues/NN-<slug>.md`.
- Record ticket type using `Type:`.
- Record dependencies using `Blocked by: NN, NN`.
- For an authorized effort, start with the lowest-numbered `Progress: open` ticket that is `ready-for-agent` and has all dependencies resolved. Use `Blocked by: none` for independent tasks.
- Set `Progress: claimed` before starting work.
- Append findings under `## Answer` and set `Progress: resolved`.
- Update the map with a summary and link to the answer.
