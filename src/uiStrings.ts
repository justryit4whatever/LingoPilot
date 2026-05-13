import * as vscode from "vscode";
import { getDocumentContext, TranslationService } from "./translationService";
import { collectUiStringCandidatesFromText } from "./uiStringCore";
import { readWorkspaceMemory } from "./workspaceMemory";

interface UiStringCandidate {
  text: string;
  range: vscode.Range;
}

export async function translateUiStrings(service: TranslationService): Promise<void> {
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor) {
      void vscode.window.showInformationMessage("LingoPilot: open a UI source file first.");
      return;
    }

    const candidates = collectUiStringCandidates(editor.document);
    if (!candidates.length) {
      void vscode.window.showInformationMessage("LingoPilot: no user-facing strings found.");
      return;
    }

    const memory = await readWorkspaceMemory();
    const output: string[] = [
      "# LingoPilot UI Strings",
      "",
      `File: \`${editor.document.fileName}\``,
      "",
      "Review likely user-facing strings before moving them into locale files.",
      ""
    ];
    let cancelled = false;

    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: translating UI strings",
      cancellable: true
    }, async (progress, token) => {
      for (let index = 0; index < candidates.length; index += 1) {
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        const candidate = candidates[index];
        progress.report({
          message: `${index + 1}/${candidates.length}`,
          increment: 100 / candidates.length
        });

        const translation = await service.translate({
          text: candidate.text,
          mode: "peek",
          context: getDocumentContext(editor, candidate.range),
          memory
        });
        if (token.isCancellationRequested) {
          cancelled = true;
          return;
        }

        output.push(`## Line ${candidate.range.start.line + 1}`);
        output.push("");
        output.push("Source:");
        output.push("");
        output.push("```text");
        output.push(candidate.text);
        output.push("```");
        output.push("");
        output.push("Translation:");
        output.push("");
        output.push("```text");
        output.push(translation);
        output.push("```");
        output.push("");
      }
    });

    if (cancelled) {
      void vscode.window.showInformationMessage("LingoPilot: UI string translation cancelled.");
      return;
    }

    if (output.length <= 5) {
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

function collectUiStringCandidates(document: vscode.TextDocument): UiStringCandidate[] {
  return collectUiStringCandidatesFromText(document.getText()).map((candidate) => ({
    text: candidate.text,
    range: new vscode.Range(document.positionAt(candidate.start), document.positionAt(candidate.end))
  }));
}
