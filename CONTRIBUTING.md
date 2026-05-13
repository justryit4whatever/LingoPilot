# Contributing to LingoPilot

Thanks for helping improve LingoPilot.

## Development Setup

```bash
npm install
npm run compile
npm test
```

To launch an isolated VS Code Extension Development Host:

```bash
npm run smoke:extension-host
```

This opens a separate VS Code window with temporary user data and extension directories.

## Pull Request Guidelines

- Keep changes focused and easy to review.
- Add or update tests when changing parsing, protection, i18n, packaging, or command behavior.
- Run `npm test` and `npm run lint` before opening a pull request.
- Do not commit generated VSIX files, local `.ai-translator/` workspace memory, API keys, or `.env` files.
- Document user-facing behavior changes in `README.md` and `CHANGELOG.md`.

## Design Principles

- Prefer conservative translation behavior over surprising editor edits.
- Preview batch changes before applying them.
- Keep hover and follow-up actions quiet by default to avoid accidental API calls.
- Preserve code symbols, URLs, paths, placeholders, Markdown code, and technical tokens whenever possible.

## Packaging Check

Before publishing or attaching a VSIX to a release, run:

```bash
npm test
npm run lint
npx @vscode/vsce package --out lingo-pilot-0.1.0.vsix
```

Inspect the package contents with:

```bash
npx @vscode/vsce ls --tree lingo-pilot-0.1.0.vsix
```
