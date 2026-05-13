import * as vscode from "vscode";
import { getDocumentContext, TranslationService } from "./translationService";
import { readWorkspaceMemory } from "./workspaceMemory";

export async function translateGitDiff(service: TranslationService): Promise<void> {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showInformationMessage("LingoPilot: open a diff file or select diff lines first.");
      return;
    }

    const lines = collectAddedDiffLines(editor);
    if (!lines.length) {
      void vscode.window.showInformationMessage("LingoPilot: no added diff text found.");
      return;
    }

    const memory = await readWorkspaceMemory();
    const output: string[] = ["# LingoPilot Diff Translation", ""];
    let cancelled = false;

    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: translating diff lines",
      cancellable: true
    }, async (progress, token) => {
      for (let index = 0; index < lines.length; index += 1) {
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        const item = lines[index];
        progress.report({
          message: `${index + 1}/${lines.length}`,
          increment: 100 / lines.length
        });

        const translation = await service.translate({
          text: item.text,
          mode: "peek",
          context: getDocumentContext(editor, item.range),
          memory
        });
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        output.push(`- Line ${item.range.start.line + 1}: ${item.text}`);
        output.push(`  - ${translation}`);
        output.push("");
      }
    });

    if (cancelled) {
      void vscode.window.showInformationMessage("LingoPilot: diff translation cancelled.");
      return;
    }

    if (output.length <= 2) {
      return;
    }

    const document = await vscode.workspace.openTextDocument({
      content: output.join("\n"),
      language: "markdown"
    });
    await vscode.window.showTextDocument(document, {
      preview: false,
      viewColumn: vscode.ViewColumn.Beside
    });
  } catch (error) {
    void vscode.window.showErrorMessage(`LingoPilot: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function collectAddedDiffLines(editor: vscode.TextEditor): Array<{ range: vscode.Range; text: string }> {
  const document = editor.document;
  const start = editor.selection.isEmpty ? 0 : editor.selection.start.line;
  const end = editor.selection.isEmpty ? document.lineCount - 1 : editor.selection.end.line;
  const lines: Array<{ range: vscode.Range; text: string }> = [];

  for (let lineNumber = start; lineNumber <= end; lineNumber += 1) {
    const line = document.lineAt(lineNumber);
    if (!line.text.startsWith("+") || line.text.startsWith("+++") || /^\+\s*$/.test(line.text)) {
      continue;
    }

    const text = line.text.slice(1).trim();
    if (!text || /^[{}[\],;"'`]+$/.test(text)) {
      continue;
    }

    lines.push({ range: line.range, text });
  }

  return lines;
}
