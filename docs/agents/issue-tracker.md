# Issue tracker — Local Markdown

Issues and specs live as Markdown files in `.scratch/`.

## Conventions

- One directory per feature at `.scratch/<feature-slug>/`.
- Store specifications in `spec.md`.
- Store individual tickets in `issues/<NN>-<slug>.md`,
  numbered from 01.
- Record triage state using a `Status:` line near the top.
- Append conversation history under `## Comments`.

## Publishing and fetching

Create directories as needed when publishing.
Fetch tickets by their referenced path or issue number.

## Wayfinding operations

- Store the effort map in `.scratch/<effort>/map.md`.
- Store child tickets in `issues/NN-<slug>.md`.
- Record ticket type using `Type:`.
- Record dependencies using `Blocked by: NN, NN`.
- Select the lowest-numbered open, unblocked, unclaimed ticket.
- Set `Status: claimed` before starting work.
- Append findings under `## Answer` and set `Status: resolved`.
- Update the map with a summary and link to the answer.
