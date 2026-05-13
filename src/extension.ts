import * as vscode from "vscode";
import { getConfig } from "./config";
import { translateGitDiff } from "./diffTranslation";
import { collectDocumentTranslationSegments } from "./documentTranslation";
import { syncI18nJson, updateI18nJson } from "./i18n";
import { translateImageText } from "./imageTranslation";
import { PeekController } from "./peekController";
import { configureProvider } from "./providerConfig";
import { looksTranslatable, splitTranslatableLine } from "./protection";
import { clearStoredApiKey, promptStoreApiKey } from "./secrets";
import { getDocumentContext, TranslationService } from "./translationService";
import { translateUiStrings } from "./uiStrings";
import {
  addGlossaryEntry,
  clearTranslationMemory,
  deleteTranslationMemoryEntry,
  getTranslationMemoryEntries,
  importTranslationMemoryEntries,
  initializeWorkspaceMemory,
  openGlossaryFile,
  openStyleGuideFile,
  parseTranslationMemoryEntries,
  readWorkspaceMemory,
  updateTranslationMemoryEntry
} from "./workspaceMemory";

export function activate(context: vscode.ExtensionContext): void {
  const translationService = new TranslationService(context);
  const peekController = new PeekController();
  const hoverProvider = new TranslationHoverProvider(translationService);

  context.subscriptions.push(
    peekController,
    vscode.commands.registerCommand("aiTranslator.translateSelection", () => translateSelection(translationService, peekController)),
    vscode.commands.registerCommand("aiTranslator.replaceInline", () => replaceInline(translationService)),
    vscode.commands.registerCommand("aiTranslator.insertBilingual", () => insertBilingual(translationService)),
    vscode.commands.registerCommand("aiTranslator.translateDocumentSmart", () => translateDocumentSmart(translationService)),
    vscode.commands.registerCommand("aiTranslator.translateGitDiff", () => translateGitDiff(translationService)),
    vscode.commands.registerCommand("aiTranslator.syncI18nJson", () => syncI18nJson(translationService)),
    vscode.commands.registerCommand("aiTranslator.updateI18nJson", () => updateI18nJson(translationService)),
    vscode.commands.registerCommand("aiTranslator.translateUiStrings", () => translateUiStrings(translationService)),
    vscode.commands.registerCommand("aiTranslator.translateImageText", () => translateImageText(translationService)),
    vscode.commands.registerCommand("aiTranslator.addGlossaryTerm", () => promptAddGlossaryTerm()),
    vscode.commands.registerCommand("aiTranslator.initWorkspaceMemory", () => initWorkspaceMemory()),
    vscode.commands.registerCommand("aiTranslator.openGlossary", () => openGlossary()),
    vscode.commands.registerCommand("aiTranslator.openStyleGuide", () => openStyleGuide()),
    vscode.commands.registerCommand("aiTranslator.configureProvider", () => configureProvider(context.secrets)),
    vscode.commands.registerCommand("aiTranslator.setApiKey", () => promptStoreApiKey(context.secrets)),
    vscode.commands.registerCommand("aiTranslator.clearApiKey", () => clearStoredApiKey(context.secrets)),
    vscode.commands.registerCommand("aiTranslator.testConnection", () => testConnection(translationService)),
    vscode.commands.registerCommand("aiTranslator.showTranslationMemory", () => showTranslationMemory(context)),
    vscode.commands.registerCommand("aiTranslator.editTranslationMemoryEntry", () => editTranslationMemoryEntry(context)),
    vscode.commands.registerCommand("aiTranslator.deleteTranslationMemoryEntry", () => deleteTranslationMemoryEntryCommand(context)),
    vscode.commands.registerCommand("aiTranslator.importTranslationMemory", () => importTranslationMemory(context)),
    vscode.commands.registerCommand("aiTranslator.exportTranslationMemory", () => exportTranslationMemory(context)),
    vscode.commands.registerCommand("aiTranslator.clearTranslationMemory", () => promptClearTranslationMemory(context)),
    vscode.commands.registerCommand("aiTranslator.copyLastTranslation", () => copyLastTranslation()),
    vscode.commands.registerCommand("aiTranslator.clearPeek", () => peekController.clear(vscode.window.activeTextEditor)),
    vscode.languages.registerHoverProvider({ scheme: "file" }, hoverProvider)
  );
}

let lastTranslation: {
  source: string;
  translation: string;
  uri: vscode.Uri;
  range: vscode.Range;
  documentVersion: number;
} | undefined;

async function copyLastTranslation(): Promise<void> {
  if (!lastTranslation) {
    void vscode.window.showInformationMessage("LingoPilot: no translation available to copy.");
    return;
  }

  await vscode.env.clipboard.writeText(lastTranslation.translation);
  void vscode.window.showInformationMessage("LingoPilot: copied last translation.");
}

async function editTranslationMemoryEntry(context: vscode.ExtensionContext): Promise<void> {
  const picked = await pickTranslationMemoryEntry(context, "Edit Translation Memory Entry");
  if (!picked) {
    return;
  }

  const target = await vscode.window.showInputBox({
    title: "Edit translation memory target",
    prompt: picked.entry.source,
    value: picked.entry.target,
    ignoreFocusOut: true
  });

  if (target === undefined) {
    return;
  }

  await updateTranslationMemoryEntry(context, picked.entry.key, target);
  void vscode.window.showInformationMessage("LingoPilot: translation memory entry updated.");
}

async function deleteTranslationMemoryEntryCommand(context: vscode.ExtensionContext): Promise<void> {
  const picked = await pickTranslationMemoryEntry(context, "Delete Translation Memory Entry");
  if (!picked) {
    return;
  }

  const choice = await vscode.window.showWarningMessage(
    `Delete translation memory entry "${truncate(picked.entry.source, 60)}"?`,
    { modal: true },
    "Delete"
  );
  if (choice !== "Delete") {
    return;
  }

  await deleteTranslationMemoryEntry(context, picked.entry.key);
  void vscode.window.showInformationMessage("LingoPilot: translation memory entry deleted.");
}

async function pickTranslationMemoryEntry(
  context: vscode.ExtensionContext,
  title: string
): Promise<{ entry: Awaited<ReturnType<typeof getTranslationMemoryEntries>>[number] } | undefined> {
  const entries = await getTranslationMemoryEntries(context);
  if (!entries.length) {
    void vscode.window.showInformationMessage("LingoPilot: no stored translations yet.");
    return undefined;
  }

  return vscode.window.showQuickPick(entries.map((entry) => ({
    label: truncate(entry.source, 80),
    description: `${entry.hits} hits`,
    detail: truncate(entry.target, 160),
    entry
  })), {
    title,
    placeHolder: "Pick one cached translation"
  });
}

async function importTranslationMemory(context: vscode.ExtensionContext): Promise<void> {
  const picked = await vscode.window.showOpenDialog({
    title: "Import translation memory JSON",
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      "JSON files": ["json"]
    }
  });

  const uri = picked?.[0];
  if (!uri) {
    return;
  }

  try {
    const content = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8");
    const entries = parseTranslationMemoryEntries(JSON.parse(content));
    if (!entries.length) {
      void vscode.window.showInformationMessage("LingoPilot: no valid translation memory entries found.");
      return;
    }

    const count = await importTranslationMemoryEntries(context, entries);
    void vscode.window.showInformationMessage(`LingoPilot: imported ${count} translation memory entries.`);
  } catch (error) {
    showError(error);
  }
}

async function exportTranslationMemory(context: vscode.ExtensionContext): Promise<void> {
  const entries = await getTranslationMemoryEntries(context);
  const document = await vscode.workspace.openTextDocument({
    content: `${JSON.stringify(entries, null, 2)}\n`,
    language: "json"
  });
  await vscode.window.showTextDocument(document, {
    preview: false,
    viewColumn: vscode.ViewColumn.Beside
  });
}

function truncate(value: string, maxLength: number): string {
  const singleLine = value.replace(/\s+/g, " ").trim();
  if (singleLine.length <= maxLength) {
    return singleLine;
  }

  return `${singleLine.slice(0, maxLength - 3)}...`;
}

async function openGlossary(): Promise<void> {
  try {
    await openGlossaryFile();
  } catch (error) {
    showError(error);
  }
}

async function openStyleGuide(): Promise<void> {
  try {
    await openStyleGuideFile();
  } catch (error) {
    showError(error);
  }
}

async function showTranslationMemory(context: vscode.ExtensionContext): Promise<void> {
  const entries = await getTranslationMemoryEntries(context);
  const content = [
    "# LingoPilot Memory",
    "",
    entries.length ? `Stored translations: ${entries.length}` : "No stored translations yet.",
    "",
    ...entries.slice(0, 200).flatMap((entry, index) => [
      `## ${index + 1}. Hits: ${entry.hits}`,
      "",
      `Last used: ${entry.lastUsedAt}`,
      "",
      "Source:",
      "",
      "```text",
      entry.source,
      "```",
      "",
      "Translation:",
      "",
      "```text",
      entry.target,
      "```",
      ""
    ])
  ].join("\n");

  const document = await vscode.workspace.openTextDocument({
    content,
    language: "markdown"
  });
  await vscode.window.showTextDocument(document, {
    preview: false,
    viewColumn: vscode.ViewColumn.Beside
  });
}

async function testConnection(service: TranslationService): Promise<void> {
  await withProgress("Testing connection", async () => {
    const result = await service.testConnection();
    void vscode.window.showInformationMessage(`LingoPilot: connection OK (${result}).`);
  });
}

async function promptClearTranslationMemory(context: vscode.ExtensionContext): Promise<void> {
  const choice = await vscode.window.showWarningMessage(
    "Clear LingoPilot translation memory stored by VS Code?",
    { modal: true },
    "Clear"
  );
  if (choice !== "Clear") {
    return;
  }

  await clearTranslationMemory(context);
  void vscode.window.showInformationMessage("LingoPilot: translation memory cleared.");
}

export function deactivate(): void {
  // VS Code disposes registered subscriptions automatically.
}

async function translateSelection(service: TranslationService, peek: PeekController): Promise<void> {
  const editor = requireActiveEditor();
  if (!editor) {
    return;
  }

  const target = getSelectionOrWordOrLine(editor);
  if (!target || !looksTranslatable(target.text)) {
    void vscode.window.showInformationMessage("LingoPilot: no translatable text found.");
    return;
  }

  const documentVersion = editor.document.version;
  await withProgress("Translating selection", async () => {
    const memory = await readWorkspaceMemory();
    const translation = await service.translate({
      text: target.text,
      mode: "peek",
      context: getDocumentContext(editor, target.range),
      memory
    });

    lastTranslation = {
      source: target.text,
      translation,
      uri: editor.document.uri,
      range: target.range,
      documentVersion
    };
    const sourceUnchanged = isSameDocumentSnapshot(editor, target.range, target.text, documentVersion);
    if (sourceUnchanged) {
      await showTranslationResult(editor, target.range, target.text, translation, peek);
    } else {
      await openTranslationPreview(editor, target.range, target.text, translation);
      void vscode.window.showInformationMessage("LingoPilot: source changed while translating, so no inline action was applied.");
    }
    if (sourceUnchanged && getConfig().showPostTranslationActions) {
      await showPostTranslationActions(editor, target.range, target.text, translation, documentVersion);
    }
  });
}

async function showPostTranslationActions(
  editor: vscode.TextEditor,
  range: vscode.Range,
  source: string,
  translation: string,
  documentVersion: number
): Promise<void> {
  const choice = await vscode.window.showInformationMessage(
    "LingoPilot: translation ready.",
    "Copy",
    "Replace",
    "Insert Bilingual"
  );

  if (choice === "Copy") {
    await vscode.env.clipboard.writeText(translation);
    return;
  }

  if (
    editor.document.uri.toString() !== lastTranslation?.uri.toString() ||
    documentVersion !== lastTranslation.documentVersion ||
    !isSameDocumentSnapshot(editor, range, source, documentVersion)
  ) {
    void vscode.window.showInformationMessage("LingoPilot: source changed, so no replacement was applied.");
    return;
  }

  if (choice === "Replace") {
    await editor.edit((builder) => builder.replace(range, translation));
  } else if (choice === "Insert Bilingual") {
    const lineEnding = editor.document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
    await editor.edit((builder) => builder.replace(range, `${source}${lineEnding}${translation}`));
  }
}

async function showTranslationResult(
  editor: vscode.TextEditor,
  range: vscode.Range,
  source: string,
  translation: string,
  peek: PeekController
): Promise<void> {
  const config = getConfig();
  if (translation.length <= config.peekMaxInlineLength && !translation.includes("\n")) {
    peek.show(editor, range, translation);
    return;
  }

  await openTranslationPreview(editor, range, source, translation);
}

async function openTranslationPreview(
  editor: vscode.TextEditor,
  range: vscode.Range,
  source: string,
  translation: string
): Promise<void> {
  const document = await vscode.workspace.openTextDocument({
    content: [
      "# LingoPilot",
      "",
      `File: \`${editor.document.fileName}\``,
      `Line: ${range.start.line + 1}`,
      "",
      "## Original",
      "",
      "```text",
      source,
      "```",
      "",
      "## Translation",
      "",
      "```text",
      translation,
      "```",
      ""
    ].join("\n"),
    language: "markdown"
  });

  await vscode.window.showTextDocument(document, {
    preview: true,
    viewColumn: vscode.ViewColumn.Beside
  });
}

async function replaceInline(service: TranslationService): Promise<void> {
  const editor = requireActiveEditor();
  if (!editor) {
    return;
  }

  const target = getSelectionOrCurrentLine(editor);
  if (!target || !looksTranslatable(target.text)) {
    void vscode.window.showInformationMessage("LingoPilot: no translatable text found.");
    return;
  }

  const documentVersion = editor.document.version;
  await withProgress("Replacing translation", async () => {
    const memory = await readWorkspaceMemory();
    const replacement = await translateForReplacement(service, editor, target.range, target.text, memory);
    if (!isSameDocumentSnapshot(editor, target.range, target.text, documentVersion)) {
      void vscode.window.showInformationMessage("LingoPilot: source changed, so no replacement was applied.");
      return;
    }
    await editor.edit((builder) => builder.replace(target.range, replacement));
  });
}

async function insertBilingual(service: TranslationService): Promise<void> {
  const editor = requireActiveEditor();
  if (!editor) {
    return;
  }

  const target = getSelectionOrCurrentLine(editor);
  if (!target || !looksTranslatable(target.text)) {
    void vscode.window.showInformationMessage("LingoPilot: no translatable text found.");
    return;
  }

  const documentVersion = editor.document.version;
  await withProgress("Creating bilingual text", async () => {
    const memory = await readWorkspaceMemory();
    const translation = await translateForBilingual(service, editor, target.range, target.text, memory);
    if (!isSameDocumentSnapshot(editor, target.range, target.text, documentVersion)) {
      void vscode.window.showInformationMessage("LingoPilot: source changed, so no bilingual text was inserted.");
      return;
    }
    const lineEnding = editor.document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
    await editor.edit((builder) => builder.replace(target.range, `${target.text}${lineEnding}${translation}`));
  });
}

async function translateDocumentSmart(service: TranslationService): Promise<void> {
  const editor = requireActiveEditor();
  if (!editor) {
    return;
  }

  const config = getConfig();
  const selection = editor.selection.isEmpty ? undefined : editor.selection;
  const segments = collectDocumentTranslationSegments(editor.document, selection);
  if (!segments.length) {
    void vscode.window.showInformationMessage("LingoPilot: no translatable comments or documentation found.");
    return;
  }

  const limitedSegments = segments.slice(0, config.documentMaxSegments);
  if (segments.length > limitedSegments.length) {
    const choice = await vscode.window.showWarningMessage(
      `LingoPilot found ${segments.length} segments. Translate the first ${limitedSegments.length}?`,
      "Translate",
      "Cancel"
    );
    if (choice !== "Translate") {
      return;
    }
  }

  const documentVersion = editor.document.version;
  try {
    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: translating comments and docs",
      cancellable: true
    }, async (progress, token) => {
      const memory = await readWorkspaceMemory();
      const replacements: Array<{ range: vscode.Range; text: string }> = [];

      for (let index = 0; index < limitedSegments.length; index += 1) {
        if (token.isCancellationRequested) {
          return;
        }

        const segment = limitedSegments[index];
        progress.report({
          message: `${index + 1}/${limitedSegments.length}`,
          increment: 100 / limitedSegments.length
        });

        const replacement = segment.preserveLinePrefixes
          ? await translateCommentBlock(service, editor, segment.range, segment.text, memory)
          : await translateForReplacement(service, editor, segment.range, segment.text, memory);
        if (token.isCancellationRequested) {
          return;
        }
        replacements.push({ range: segment.range, text: replacement });
      }

      if (token.isCancellationRequested || !replacements.length) {
        return;
      }

      if (!isSameDocumentVersion(editor, documentVersion)) {
        void vscode.window.showInformationMessage("LingoPilot: document changed while translating, so no preview or replacement was applied.");
        return;
      }

      const shouldApply = await showBatchPreview(editor, replacements);
      if (!shouldApply) {
        void vscode.window.showInformationMessage("LingoPilot: preview kept open, no changes applied.");
        return;
      }

      if (!isSameDocumentVersion(editor, documentVersion)) {
        void vscode.window.showInformationMessage("LingoPilot: document changed after preview, so no replacement was applied.");
        return;
      }

      await editor.edit((builder) => {
        for (const replacement of replacements) {
          builder.replace(replacement.range, replacement.text);
        }
      });
    });
  } catch (error) {
    showError(error);
  }
}

async function showBatchPreview(
  editor: vscode.TextEditor,
  replacements: Array<{ range: vscode.Range; text: string }>
): Promise<boolean> {
  const preview = buildBatchPreview(editor, replacements);
  const document = await vscode.workspace.openTextDocument({
    content: preview,
    language: "markdown"
  });
  await vscode.window.showTextDocument(document, {
    preview: true,
    viewColumn: vscode.ViewColumn.Beside
  });

  const choice = await vscode.window.showInformationMessage(
    `LingoPilot prepared ${replacements.length} replacements.`,
    { modal: true },
    "Apply",
    "Cancel"
  );

  return choice === "Apply";
}

function buildBatchPreview(
  editor: vscode.TextEditor,
  replacements: Array<{ range: vscode.Range; text: string }>
): string {
  const lines = [
    "# LingoPilot Preview",
    "",
    `File: \`${editor.document.fileName}\``,
    "",
    "Review the proposed replacements before applying.",
    ""
  ];

  for (const replacement of replacements) {
    const original = editor.document.getText(replacement.range);
    lines.push(`## Line ${replacement.range.start.line + 1}`);
    lines.push("");
    lines.push("Original:");
    lines.push("");
    lines.push("```text");
    lines.push(original);
    lines.push("```");
    lines.push("");
    lines.push("Translation:");
    lines.push("");
    lines.push("```text");
    lines.push(replacement.text);
    lines.push("```");
    lines.push("");
  }

  return lines.join("\n");
}

async function promptAddGlossaryTerm(): Promise<void> {
  const selected = vscode.window.activeTextEditor?.document.getText(vscode.window.activeTextEditor.selection).trim();
  const source = await vscode.window.showInputBox({
    title: "Add glossary source term",
    prompt: "Source term",
    value: selected,
    ignoreFocusOut: true
  });

  if (!source) {
    return;
  }

  const target = await vscode.window.showInputBox({
    title: "Add glossary target term",
    prompt: "Fixed translation",
    ignoreFocusOut: true
  });

  if (!target) {
    return;
  }

  const note = await vscode.window.showInputBox({
    title: "Add glossary note",
    prompt: "Optional note",
    ignoreFocusOut: true
  });

  try {
    await addGlossaryEntry({ source, target, note: note || undefined });
    void vscode.window.showInformationMessage(`LingoPilot: saved glossary term "${source}".`);
  } catch (error) {
    showError(error);
  }
}

async function initWorkspaceMemory(): Promise<void> {
  try {
    await initializeWorkspaceMemory();
    void vscode.window.showInformationMessage("LingoPilot: initialized .ai-translator workspace memory.");
  } catch (error) {
    showError(error);
  }
}

async function translateForReplacement(
  service: TranslationService,
  editor: vscode.TextEditor,
  range: vscode.Range,
  text: string,
  memory: Awaited<ReturnType<typeof readWorkspaceMemory>>
): Promise<string> {
  if (range.isSingleLine) {
    const line = splitTranslatableLine(text);
    const body = line.body.trim();
    if (body) {
      const translatedBody = await service.translate({
        text: body,
        mode: "replace",
        context: getDocumentContext(editor, range),
        memory
      });

      return `${line.prefix}${translatedBody}${line.suffix}`;
    }
  }

  return service.translate({
    text,
    mode: "replace",
    context: getDocumentContext(editor, range),
    memory
  });
}

async function translateCommentBlock(
  service: TranslationService,
  editor: vscode.TextEditor,
  range: vscode.Range,
  text: string,
  memory: Awaited<ReturnType<typeof readWorkspaceMemory>>
): Promise<string> {
  const lines = text.split(/\r?\n/);
  const parts = lines.map((line) => splitTranslatableLine(line));
  const body = parts.map((part) => part.body.trim()).filter(Boolean).join("\n");
  if (!body) {
    return text;
  }

  const translated = await service.translate({
    text: body,
    mode: "replace",
    context: getDocumentContext(editor, range),
    memory
  });
  const translatedLines = translated.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const lineEnding = editor.document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";

  if (translatedLines.length === lines.length) {
    return parts.map((part, index) => `${part.prefix}${translatedLines[index]}${part.suffix}`).join(lineEnding);
  }

  const prefix = commonCommentPrefix(parts);
  return translatedLines.map((line) => `${prefix}${line}`).join(lineEnding);
}

function commonCommentPrefix(parts: Array<ReturnType<typeof splitTranslatableLine>>): string {
  const first = parts.find((part) => part.prefix.trim());
  return first?.prefix ?? "";
}

async function translateForBilingual(
  service: TranslationService,
  editor: vscode.TextEditor,
  range: vscode.Range,
  text: string,
  memory: Awaited<ReturnType<typeof readWorkspaceMemory>>
): Promise<string> {
  if (range.isSingleLine) {
    const line = splitTranslatableLine(text);
    const body = line.body.trim();
    if (body) {
      const translatedBody = await service.translate({
        text: body,
        mode: "bilingual",
        context: getDocumentContext(editor, range),
        memory
      });

      return `${bilingualPrefix(line.prefix)}${translatedBody}${line.suffix}`;
    }
  }

  const translated = await service.translate({
    text,
    mode: "bilingual",
    context: getDocumentContext(editor, range),
    memory
  });

  return `Translation:\n${translated}`;
}

function bilingualPrefix(prefix: string): string {
  if (/^\s*#{1,6}\s+$/.test(prefix)) {
    return "";
  }

  return prefix;
}

function requireActiveEditor(): vscode.TextEditor | undefined {
  const editor = vscode.window.activeTextEditor;
  if (!editor) {
    void vscode.window.showInformationMessage("LingoPilot: open a text editor first.");
  }

  return editor;
}

function getSelectionOrWordOrLine(editor: vscode.TextEditor): { text: string; range: vscode.Range } | undefined {
  const selection = editor.selection;
  if (!selection.isEmpty) {
    return { text: editor.document.getText(selection), range: selection };
  }

  const wordRange = editor.document.getWordRangeAtPosition(selection.active, /[\p{Letter}\p{Number}_$.-]+/u);
  if (wordRange) {
    return { text: editor.document.getText(wordRange), range: wordRange };
  }

  return getSelectionOrCurrentLine(editor);
}

function getSelectionOrCurrentLine(editor: vscode.TextEditor): { text: string; range: vscode.Range } | undefined {
  const selection = editor.selection;
  if (!selection.isEmpty) {
    return { text: editor.document.getText(selection), range: selection };
  }

  const line = editor.document.lineAt(selection.active.line);
  return { text: line.text, range: line.range };
}

function isSameDocumentSnapshot(
  editor: vscode.TextEditor,
  range: vscode.Range,
  expectedText: string,
  expectedVersion: number
): boolean {
  if (!isSameDocumentVersion(editor, expectedVersion)) {
    return false;
  }

  try {
    return editor.document.getText(range) === expectedText;
  } catch {
    return false;
  }
}

function isSameDocumentVersion(editor: vscode.TextEditor, expectedVersion: number): boolean {
  return editor.document.version === expectedVersion;
}

async function withProgress<T>(title: string, task: () => Promise<T>): Promise<T | undefined> {
  try {
    return await vscode.window.withProgress({
      location: vscode.ProgressLocation.Window,
      title: `LingoPilot: ${title}`,
      cancellable: false
    }, task);
  } catch (error) {
    showError(error);
    return undefined;
  }
}

function showError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  void vscode.window.showErrorMessage(`LingoPilot: ${message}`);
}

class TranslationHoverProvider implements vscode.HoverProvider {
  private readonly hoverCache = new Map<string, string>();

  constructor(private readonly service: TranslationService) {}

  async provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): Promise<vscode.Hover | undefined> {
    const config = getConfig();
    if (!config.hoverEnabled || !(await this.service.hasApiKey())) {
      return undefined;
    }

    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.uri.toString() !== document.uri.toString()) {
      return undefined;
    }

    const selectedText = editor.selection.isEmpty ? "" : document.getText(editor.selection).trim();
    const wordRange = document.getWordRangeAtPosition(position, /[\p{Letter}\p{Number}_$.-]+/u);
    const hoveringSelection = Boolean(selectedText && editor.selection.contains(position));
    if (config.hoverRequireSelection && !hoveringSelection) {
      return undefined;
    }

    const range = hoveringSelection ? editor.selection : wordRange;

    if (!range) {
      return undefined;
    }

    const text = document.getText(range).trim();
    if (!looksTranslatable(text) || text.length < config.hoverMinLength || text.length > config.hoverMaxLength) {
      return undefined;
    }

    const key = `${document.uri.toString()}:${document.version}:${range.start.line}:${range.start.character}:${text}`;
    const cached = this.hoverCache.get(key);
    if (cached) {
      return new vscode.Hover(formatHover(cached), range);
    }

    const memory = await readWorkspaceMemory();
    if (token.isCancellationRequested) {
      return undefined;
    }

    let translation: string;
    try {
      translation = await this.service.translate({
        text,
        mode: "hover",
        context: getDocumentContext(editor, range),
        memory
      });
    } catch {
      return undefined;
    }

    if (token.isCancellationRequested) {
      return undefined;
    }

    this.hoverCache.set(key, translation);
    return new vscode.Hover(formatHover(translation), range);
  }
}

function formatHover(translation: string): vscode.MarkdownString {
  const markdown = new vscode.MarkdownString();
  markdown.isTrusted = false;
  markdown.appendMarkdown("**LingoPilot**\n\n");
  markdown.appendText(translation);
  return markdown;
}
