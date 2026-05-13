import * as vscode from "vscode";
import { printParseErrorCode } from "jsonc-parser";
import { getConfig } from "./config";
import {
  applyJsonEdit,
  flattenStrings,
  isJsonObject,
  isMissingOrEmpty,
  JsonObject,
  parseJsoncObjectValue,
  setNestedValue
} from "./i18nCore";
import { getDocumentContext, TranslationService } from "./translationService";
import { readWorkspaceMemory } from "./workspaceMemory";

export async function syncI18nJson(service: TranslationService): Promise<void> {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showInformationMessage("LingoPilot: open a JSON locale file first.");
      return;
    }

    if (editor.document.languageId !== "json" && editor.document.languageId !== "jsonc") {
      void vscode.window.showInformationMessage("LingoPilot: i18n sync currently supports JSON locale files.");
      return;
    }

    const source = parseJsoncObject(editor.document.getText(), "source");
    if (!source) {
      return;
    }

    const entries = flattenStrings(source);
    if (!entries.length) {
      void vscode.window.showInformationMessage("LingoPilot: no string values found.");
      return;
    }

    const config = getConfig();
    const memory = await readWorkspaceMemory();
    const output: JsonObject = {};
    let cancelled = false;

    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: generating locale JSON",
      cancellable: true
    }, async (progress, token) => {
      for (let index = 0; index < entries.length; index += 1) {
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        const entry = entries[index];
        progress.report({
          message: `${entry.path.join(".")} (${index + 1}/${entries.length})`,
          increment: 100 / entries.length
        });

        const translated = await service.translate({
          text: entry.value,
          mode: "replace",
          context: getDocumentContext(editor, defaultContextRange()),
          memory
        });
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }
        setNestedValue(output, entry.path, translated);
      }
    });

    if (cancelled) {
      void vscode.window.showInformationMessage("LingoPilot: locale generation cancelled.");
      return;
    }

    if (!Object.keys(output).length) {
      return;
    }

    const document = await vscode.workspace.openTextDocument({
      content: `${JSON.stringify(output, null, 2)}\n`,
      language: "json"
    });
    await vscode.window.showTextDocument(document, {
      preview: false,
      viewColumn: vscode.ViewColumn.Beside
    });
    void vscode.window.showInformationMessage(`LingoPilot: generated ${config.targetLanguage} locale draft.`);
  } catch (error) {
    void vscode.window.showErrorMessage(`LingoPilot: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function updateI18nJson(service: TranslationService): Promise<void> {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showInformationMessage("LingoPilot: open the source JSON locale file first.");
      return;
    }

    if (editor.document.languageId !== "json" && editor.document.languageId !== "jsonc") {
      void vscode.window.showInformationMessage("LingoPilot: i18n update currently supports JSON/JSONC locale files.");
      return;
    }

    const source = parseJsoncObject(editor.document.getText(), "source");
    if (!source) {
      return;
    }

    const targetUri = await pickTargetLocaleFile();
    if (!targetUri) {
      return;
    }

    const beforeReadStat = await vscode.workspace.fs.stat(targetUri);
    const targetContent = Buffer.from(await vscode.workspace.fs.readFile(targetUri)).toString("utf8");
    const targetStat = await vscode.workspace.fs.stat(targetUri);
    if (!sameFileStat(beforeReadStat, targetStat)) {
      void vscode.window.showInformationMessage("LingoPilot: target locale changed while reading, please run the update again.");
      return;
    }
    const target = parseJsoncObject(targetContent, "target");
    if (!target) {
      return;
    }

    const missing = flattenStrings(source).filter((entry) => isMissingOrEmpty(target, entry.path));
    if (!missing.length) {
      void vscode.window.showInformationMessage("LingoPilot: target locale has no missing string values.");
      return;
    }

    const memory = await readWorkspaceMemory();
    let nextContent = targetContent;
    let translatedCount = 0;
    let cancelled = false;

    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: updating locale JSON",
      cancellable: true
    }, async (progress, token) => {
      for (let index = 0; index < missing.length; index += 1) {
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        const entry = missing[index];
        progress.report({
          message: `${entry.path.join(".")} (${index + 1}/${missing.length})`,
          increment: 100 / missing.length
        });

        const translated = await service.translate({
          text: entry.value,
          mode: "replace",
          context: getDocumentContext(editor, defaultContextRange()),
          memory
        });
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }
        nextContent = applyJsonEdit(nextContent, entry.path, translated);
        translatedCount += 1;
      }
    });

    if (cancelled) {
      void vscode.window.showInformationMessage("LingoPilot: locale update cancelled, target file unchanged.");
      return;
    }

    if (!translatedCount) {
      return;
    }

    const preview = await vscode.workspace.openTextDocument({
      content: nextContent,
      language: "json"
    });
    await vscode.window.showTextDocument(preview, {
      preview: false,
      viewColumn: vscode.ViewColumn.Beside
    });

    const choice = await vscode.window.showInformationMessage(
      `LingoPilot prepared ${translatedCount} missing translations for ${fileName(targetUri)}.`,
      { modal: true },
      "Apply",
      "Cancel"
    );
    if (choice !== "Apply") {
      void vscode.window.showInformationMessage("LingoPilot: locale preview kept open, target file unchanged.");
      return;
    }

    const latestContent = Buffer.from(await vscode.workspace.fs.readFile(targetUri)).toString("utf8");
    if (latestContent !== targetContent) {
      void vscode.window.showInformationMessage("LingoPilot: target locale changed after preview, so no update was written.");
      return;
    }

    await vscode.workspace.fs.writeFile(targetUri, Buffer.from(nextContent, "utf8"));
    void vscode.window.showInformationMessage(`LingoPilot: updated ${fileName(targetUri)}.`);
  } catch (error) {
    void vscode.window.showErrorMessage(`LingoPilot: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function parseJsoncObject(content: string, label: string): JsonObject | undefined {
  const { value, errors } = parseJsoncObjectValue(content);
  if (errors.length) {
    const error = errors[0];
    void vscode.window.showErrorMessage(`LingoPilot: invalid ${label} JSONC (${printParseErrorCode(error.error)} at offset ${error.offset}).`);
    return undefined;
  }

  if (!value) {
    void vscode.window.showInformationMessage(`LingoPilot: ${label} locale root must be a JSON object.`);
    return undefined;
  }

  return value;
}

async function pickTargetLocaleFile(): Promise<vscode.Uri | undefined> {
  const picked = await vscode.window.showOpenDialog({
    title: "Pick target locale JSON file to update",
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: {
      "JSON locale files": ["json", "jsonc"]
    }
  });

  return picked?.[0];
}

function fileName(uri: vscode.Uri): string {
  return uri.fsPath.split(/[\\/]/).pop() ?? uri.fsPath;
}

function defaultContextRange(): vscode.Range {
  return new vscode.Range(0, 0, 0, 0);
}

function sameFileStat(before: vscode.FileStat, after: vscode.FileStat): boolean {
  return before.mtime === after.mtime && before.size === after.size;
}
