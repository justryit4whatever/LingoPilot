# LingoPilot

A workflow-first VS Code AI translation extension for technical reading and writing.

The extension uses an OpenAI-compatible `/chat/completions` endpoint, so it can work with OpenAI, private gateways, or local model servers that expose the same API shape.

## Features

- Selection translation: select text and run `LingoPilot: Translate Selection` to show a non-focus-stealing inline peek decoration.
- Long selection translations automatically open in a side preview instead of crowding the editor line.
- Inline replacement: translate the selected text or current line in place.
- Bilingual insertion: keep the original text and insert the translation below it.
- Hover translation: hover selected text by default, with optional word-level hover via settings.
- Markdown and code protection: fenced code, inline code, links, URLs, paths, shell commands, common code symbols, and constants are protected before sending text to the model.
- Smart document translation: translate Markdown prose paragraphs and code comment blocks without touching code symbols.
- Workspace memory: `.ai-translator/glossary.json` and `.ai-translator/style.md` guide terminology and tone per project.
- Context-aware prompts: requests include language ID, file name, and nearby lines.
- Cache and translation memory: repeated identical requests are cached during the session and persisted in VS Code extension storage.
- Git diff translation: translate added diff lines into a side preview.
- i18n JSON generation: generate a translated locale JSON draft from the current JSON file.
- i18n JSON update: fill missing or empty values in an existing locale file after preview.
- UI string translation preview: extract likely user-facing strings from the current source file and translate them in a side preview.
- Image text translation: pick a screenshot or UI image and translate visible text with a vision-capable model.

## Quick Start

1. Open this folder in VS Code.
2. Run `npm install`.
3. Run `LingoPilot: Configure Provider` and choose OpenAI, a custom OpenAI-compatible endpoint, or a local model server.
4. Run `LingoPilot: Set API Key` if you skipped API key setup in the provider wizard. The key is stored in VS Code SecretStorage.
5. Configure the endpoint and model manually only if needed:

```json
{
  "aiTranslator.baseUrl": "https://api.openai.com/v1",
  "aiTranslator.model": "gpt-4.1-mini",
  "aiTranslator.targetLanguage": "Simplified Chinese"
}
```

6. Press `F5` to launch an Extension Development Host.
7. Run `LingoPilot: Initialize Workspace Memory` in your project.

## Commands

| Command | Default keybinding | Behavior |
| --- | --- | --- |
| `LingoPilot: Translate Selection` | `Cmd+Alt+T` / `Ctrl+Alt+T` | Shows an inline peek translation without moving focus. |
| `LingoPilot: Replace Selection Inline` | `Cmd+Alt+R` / `Ctrl+Alt+R` | Replaces the selected text or current line with the translation. |
| `LingoPilot: Insert Bilingual Translation` | `Cmd+Alt+B` / `Ctrl+Alt+B` | Inserts the translation under the original text. |
| `LingoPilot: Translate Comments and Docs` | `Cmd+Alt+D` / `Ctrl+Alt+D` | Translates Markdown prose paragraphs or full-line code comment blocks after showing a preview. |
| `LingoPilot: Translate Git Diff` | none | Translates added `+` lines in a diff file or selected diff range into a side preview. |
| `LingoPilot: Generate Locale JSON` | none | Generates a translated JSON locale draft from the current JSON file. |
| `LingoPilot: Update Existing Locale JSON` | none | Picks a target JSON/JSONC locale file, fills only missing/empty values, previews, then applies on confirmation while preserving existing entries and comments where possible. |
| `LingoPilot: Translate UI Strings` | none | Extracts likely user-facing strings from the active source file and translates them into a side preview. |
| `LingoPilot: Translate Image Text` | none | Picks a PNG/JPG/WebP image and translates visible text into a side preview. Requires a vision-capable model. |
| `LingoPilot: Add Glossary Term` | none | Adds or updates a workspace glossary term. |
| `LingoPilot: Initialize Workspace Memory` | none | Creates the workspace glossary and style guide files. |
| `LingoPilot: Open Glossary` | none | Opens the workspace glossary JSON. |
| `LingoPilot: Open Style Guide` | none | Opens the workspace translation style guide. |
| `LingoPilot: Configure Provider` | none | Guides endpoint/model setup for OpenAI, custom gateways, or local model servers. |
| `LingoPilot: Set API Key` | none | Stores an API key in VS Code SecretStorage. |
| `LingoPilot: Clear Stored API Key` | none | Removes the stored SecretStorage API key. |
| `LingoPilot: Test Connection` | none | Checks whether the configured endpoint, model, and API key work. |
| `LingoPilot: Show Translation Memory` | none | Opens a read-only memory preview with recent cached translations. |
| `LingoPilot: Edit Translation Memory Entry` | none | Edits the target text for one cached translation. |
| `LingoPilot: Delete Translation Memory Entry` | none | Deletes one cached translation from a quick pick list. |
| `LingoPilot: Import Translation Memory` | none | Imports a JSON export and merges entries into local translation memory. |
| `LingoPilot: Export Translation Memory` | none | Opens the stored translation memory as JSON for backup or review. |
| `LingoPilot: Clear Translation Memory` | none | Removes translations cached in VS Code extension storage. |
| `LingoPilot: Copy Last Translation` | none | Copies the most recent translation result. |
| `LingoPilot: Clear Translation Peek` | none | Clears the inline peek decoration. |

## Workspace Memory

Run `LingoPilot: Initialize Workspace Memory` to create:

```text
.ai-translator/
  glossary.json
  style.md
```

Example glossary:

```json
[
  {
    "source": "Event Bus",
    "target": "事件总线"
  }
]
```

Use this for project-specific terminology such as whether `agent` should be translated as `智能体` or `代理`.

Translation memory is maintained automatically in VS Code extension storage, not in the repository. It stores exact source/target pairs for repeated technical text and keeps hit counts so repeated phrases do not burn tokens every time.

Hover translation is intentionally conservative by default: it only runs when hovering over selected text. This avoids turning ordinary mouse movement into API calls. Disable `aiTranslator.hover.requireSelection` if you prefer word-level hover translation.

Selection translation is also intentionally quiet: follow-up actions are not shown after every translation by default. Enable `aiTranslator.actions.showAfterSelection` if you want a Copy/Replace/Insert Bilingual prompt after each selection translation.

## Privacy and Data Handling

LingoPilot does not include telemetry or analytics.

When you run a translation command, the extension sends the selected text, extracted document text, or selected image data to the OpenAI-compatible endpoint configured in `aiTranslator.baseUrl`. Requests may also include the active language ID, file name, nearby editor lines, workspace glossary terms, and workspace style guidance to improve translation quality.

API keys entered through `LingoPilot: Set API Key` or `LingoPilot: Configure Provider` are stored in VS Code SecretStorage. The legacy `aiTranslator.apiKey` setting is still supported for compatibility, but SecretStorage is preferred.

Workspace glossary and style files live under `.ai-translator/` in the workspace when initialized. Translation memory is stored in VS Code extension global storage, not in the repository. Use `LingoPilot: Clear Translation Memory` and `LingoPilot: Clear Stored API Key` to remove local stored data.

If you use a third-party or local OpenAI-compatible provider, that provider's data retention and privacy policy apply to requests sent to it.

## Current Scope

This MVP focuses on the user experience layer:

- fast selection translation
- inline replacement
- hover translation
- Markdown/code-safe prompting
- workspace glossary and style guide
- persistent translation memory
- nearby-context-aware translation
- smart Markdown paragraph/comment-block translation
- review-before-apply batch translation
- Git diff translation preview
- JSON locale draft generation
- existing locale update/merge workflow
- UI string extraction and translation preview
- screenshot/UI image text translation

Planned engineering features include deeper AST-aware block translation and richer screenshot/OCR workflows.

## Development

```bash
npm install
npm run compile
npm test
```

The extension entry point is `src/extension.ts`.

For a local Extension Development Host smoke check:

```bash
npm run smoke:extension-host
```

This opens an isolated VS Code window with separate temporary user-data and extensions directories.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for development workflow, testing, and pull request guidance.

## Security

Please report security issues privately. See [SECURITY.md](SECURITY.md).

## Asset Provenance

The extension icon in `media/icon.png` was generated with an AI image-generation tool for this project and is distributed under the same MIT license as the project.

## License

MIT. See [LICENSE](LICENSE).
