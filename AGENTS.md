# Guidelines

- For new DOM/browser API usage, use `app.ownerDocument` and `app.ownerWindow` instead of globals; without `app`, derive them from the mounted node's `ownerDocument` and its `defaultView`.
- When overriding properties of an existing type, prefer `Merge<Base, Overrides>` from `@excalidraw/common/utility-types` over `Omit<Base, keyof Overrides> & Overrides`.

# eng-excalidraw

- Whenever a change relies on a non-obvious workaround, browser quirk, or hacky fix (for example, rendering a UI readout on a standalone `<canvas>` to avoid Blink layout invalidation), include an inline code comment explaining **why** it is implemented that way so future agents understand the trade-off and do not accidentally revert or break it.
- Keep the in-app `eng-excalidraw` Help guide in `packages/excalidraw/components/Engineering/EngineeringHelpSection.tsx` (rendered at the bottom of `packages/excalidraw/components/HelpDialog.tsx`) up to date whenever adding, modifying, or removing any `eng-excalidraw` tool, interaction, sidebar control, symbol library feature, or `.excalidraw` file-compatibility behavior.
- Remove entries for deleted features so the Help tab only documents live functionality, and update the corresponding Help dialog tests in `packages/excalidraw/tests/engineeringToolbar.test.tsx`.
- Every Electrical, P&ID, and Aerospace symbol definition (`packages/engineering/src/electricalSymbols.ts`, `packages/engineering/src/pidSymbols.ts`, `packages/engineering/src/aerospaceSymbols.ts`) MUST keep all leads, pipe ends, and `ports` aligned to the default `20px` (`DEFAULT_GRID_SIZE`) grid layout: every `[px, py]` in `symbol.ports` must differ from `ports[0]` by exact multiples of `20px` on both X and Y so all ports land on grid intersections across 0°/90°/180°/270° rotations and grid-snapped moves.
- Keep `public/llms.txt` (concise `llmstxt.org` index) and `public/llms-full.txt` (complete reference) up to date whenever adding, modifying, or removing `eng-excalidraw` features (`packages/excalidraw/components/Engineering/EngineeringHelpSection.tsx`), schematic symbols (`packages/engineering/src/electricalSymbols.ts`, `packages/engineering/src/pidSymbols.ts`, `packages/engineering/src/aerospaceSymbols.ts`), or Mermaid P&ID syntax and ISO designator mappings.

# Crowdin (translations)

Crowdin is the source of truth for `packages/excalidraw/locales/*.json` (except `en.json`). The GitHub integration reads `en.json` from `master` (Crowdin branch `master`, hence `-b master` on every CLI command) and pushes translations to `l10n_master`; edits committed straight to locale files are overwritten on its next sync.

Workflow for changing translations:

1. Check out `l10n_master` and pull. Older locale files would be imported as extra translations and can override translators' newer fixes.
2. Edit the locale JSON files; keep `{{placeholders}}` and tags intact.
3. Upload each edited language: `crowdin upload translations -b master -l <lang> --import-eq-suggestions --preserve-hierarchy`.
   - `--preserve-hierarchy` is required: without it the CLI looks for `en.json` at the root of the Crowdin branch and fails ("Source file … does not exist"), even though `--dryrun` passes.
   - `-l` takes one language (repeated flags keep only the last); without it, every language is uploaded.
   - `--import-eq-suggestions` keeps translations identical to the English source (key names like `Ctrl`, `Tab`, product names); otherwise Crowdin skips them as untranslated.
   - Uploads land as unapproved suggestions. A string with an approved translation keeps exporting the approved one, so changing an approved translation also needs an approval (Crowdin editor, or the API: add the translation, then `POST /approvals`).
4. Sync back: `crowdin download -b master` in the same checkout. The output matches the integration's files byte for byte, so its next sync finds nothing to push.
5. Check `git diff`: the edited files should match your edits exactly (a mismatch means Crowdin still exports another translation). Commit and push to `l10n_master`; CI recomputes `percentages.json`.
