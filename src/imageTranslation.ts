import * as vscode from "vscode";
import { TranslationService } from "./translationService";
import { readWorkspaceMemory } from "./workspaceMemory";

const MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp"
};

export async function translateImageText(service: TranslationService): Promise<void> {
  try {
    const picked = await vscode.window.showOpenDialog({
      title: "Pick screenshot or UI image",
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false,
      filters: {
        "Images": ["png", "jpg", "jpeg", "webp"]
      }
    });

    const uri = picked?.[0];
    if (!uri) {
      return;
    }

    const mimeType = mimeTypeFor(uri);
    if (!mimeType) {
      void vscode.window.showInformationMessage("LingoPilot: supported image formats are PNG, JPG, JPEG, and WebP.");
      return;
    }

    const stat = await vscode.workspace.fs.stat(uri);
    const size = formatBytes(stat.size);
    const choice = await vscode.window.showWarningMessage(
      `Translate visible text in ${fileName(uri)} (${size})? This requires a vision-capable model.`,
      { modal: true },
      "Translate",
      "Cancel"
    );
    if (choice !== "Translate") {
      return;
    }

    await vscode.window.withProgress({
      location: vscode.ProgressLocation.Notification,
      title: "LingoPilot: translating image text",
      cancellable: false
    }, async () => {
      const [image, memory] = await Promise.all([
        vscode.workspace.fs.readFile(uri),
        readWorkspaceMemory()
      ]);
      const translation = await service.translateImageText(image, mimeType, memory);
      await openImageTranslationPreview(uri, translation);
    });
  } catch (error) {
    void vscode.window.showErrorMessage(`LingoPilot: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function openImageTranslationPreview(uri: vscode.Uri, translation: string): Promise<void> {
  const document = await vscode.workspace.openTextDocument({
    content: [
      "# LingoPilot Image Translation",
      "",
      `Image: \`${uri.fsPath}\``,
      "",
      translation,
      ""
    ].join("\n"),
    language: "markdown"
  });

  await vscode.window.showTextDocument(document, {
    preview: false,
    viewColumn: vscode.ViewColumn.Beside
  });
}

function mimeTypeFor(uri: vscode.Uri): string | undefined {
  const lower = uri.fsPath.toLowerCase();
  const extension = Object.keys(MIME_BY_EXTENSION).find((item) => lower.endsWith(item));
  return extension ? MIME_BY_EXTENSION[extension] : undefined;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileName(uri: vscode.Uri): string {
  return uri.fsPath.split(/[\\/]/).pop() ?? uri.fsPath;
}
