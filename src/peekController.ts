import * as vscode from "vscode";

export class PeekController implements vscode.Disposable {
  private decorationType: vscode.TextEditorDecorationType | undefined;
  private readonly statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);

  show(editor: vscode.TextEditor, range: vscode.Range, translation: string): void {
    this.clear(editor);

    const line = editor.document.lineAt(range.end.line);
    const anchor = new vscode.Range(
      range.end.line,
      line.text.length,
      range.end.line,
      line.text.length
    );
    const compact = compactTranslation(translation);

    this.decorationType = vscode.window.createTextEditorDecorationType({
      after: {
        contentText: `  ⇢ ${compact}`,
        color: new vscode.ThemeColor("editorCodeLens.foreground"),
        fontStyle: "italic",
        margin: "0 0 0 1rem"
      },
      rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });

    editor.setDecorations(this.decorationType, [{
      range: anchor,
      hoverMessage: new vscode.MarkdownString(translation)
    }]);

    this.statusBarItem.text = "$(globe) LingoPilot";
    this.statusBarItem.tooltip = translation;
    this.statusBarItem.command = "aiTranslator.clearPeek";
    this.statusBarItem.show();
  }

  clear(editor?: vscode.TextEditor): void {
    if (this.decorationType) {
      if (editor) {
        editor.setDecorations(this.decorationType, []);
      }

      this.decorationType.dispose();
      this.decorationType = undefined;
    }

    this.statusBarItem.hide();
  }

  dispose(): void {
    this.clear();
    this.statusBarItem.dispose();
  }
}

function compactTranslation(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  if (singleLine.length <= 180) {
    return singleLine;
  }

  return `${singleLine.slice(0, 177)}...`;
}
