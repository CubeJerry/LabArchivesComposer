# LabArchives Composer

[Open the editor](https://cubejerry.github.io/LabArchivesComposer/) · [Editor guide](docs/editor-guide.md)

LabArchive's plain text editor supports basic html and css formatting. Which means, if you really push for it, you can make actually nice looking documents.

## Development

Use Node.js 22 or later. From a clone of this repository:

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. To check a change, run `npm test` and `npm run build`. The build type-checks the TypeScript and writes the static site to `dist/`. Both development and production generate the downloadable template previews from the same definitions used by the editor.

## Where to change things

| Change | Start here |
| --- | --- |
| Editor layout, selection, and command wiring | `src/App.tsx` |
| Header, command bar, help, and feature-specific editor controls | `src/components/` |
| Document schema, tree operations, themes, and templates | `src/core/model.ts`, `themes.ts`, `templates.ts` |
| HTML/JSON import, sanitization, export, and compatibility checks | `src/core/import.ts`, `security.ts`, `export.ts` |
| Autosave, undo, and IndexedDB storage | `src/core/useWorkspace.ts`, `storage.ts` |
| Editor appearance | `tokens.css` and `src/styles/`; `src/styles.css` sets the cascade order |
| Template preview and backup downloads | `scripts/export-*-template*.mjs` |
| Regression tests and synthetic HTML import examples | `tests/` |

To add a block type, start with its schema in `model.ts`, add its editor and inspector controls, then implement export and import validation. Cover it with a round-trip or editor test. Use `npm run format` after editing source.


