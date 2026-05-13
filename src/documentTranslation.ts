import * as vscode from "vscode";
import { collectCodeCommentTextSegments, collectMarkdownTextSegments } from "./documentCore";

export interface TranslationSegment {
  range: vscode.Range;
  text: string;
  preserveLinePrefixes?: boolean;
}

export function collectDocumentTranslationSegments(
  document: vscode.TextDocument,
  selection?: vscode.Selection
): TranslationSegment[] {
  if (document.languageId === "markdown" || document.languageId === "mdx") {
    return collectMarkdownSegments(document, selection);
  }

  return collectCodeCommentSegments(document, selection);
}

function collectMarkdownSegments(document: vscode.TextDocument, selection?: vscode.Selection): TranslationSegment[] {
  return collectTextSegments(document, selection, collectMarkdownTextSegments);
}

function collectCodeCommentSegments(document: vscode.TextDocument, selection?: vscode.Selection): TranslationSegment[] {
  return collectTextSegments(document, selection, collectCodeCommentTextSegments);
}

function firstLine(document: vscode.TextDocument, selection: vscode.Selection | undefined): number {
  if (!selection || selection.isEmpty) {
    return 0;
  }

  return Math.max(0, selection.start.line);
}

function lastLine(document: vscode.TextDocument, selection: vscode.Selection | undefined): number {
  if (!selection || selection.isEmpty) {
    return document.lineCount - 1;
  }

  return Math.min(document.lineCount - 1, selection.end.line);
}

function collectTextSegments(
  document: vscode.TextDocument,
  selection: vscode.Selection | undefined,
  collect: (lines: string[], lineEnding: string) => Array<{
    startLine: number;
    endLine: number;
    startCharacter: number;
    endCharacter: number;
    text: string;
    preserveLinePrefixes?: boolean;
  }>
): TranslationSegment[] {
  const start = firstLine(document, selection);
  const end = lastLine(document, selection);
  const lines: string[] = [];
  for (let lineNumber = start; lineNumber <= end; lineNumber += 1) {
    lines.push(document.lineAt(lineNumber).text);
  }

  const lineEnding = document.eol === vscode.EndOfLine.CRLF ? "\r\n" : "\n";
  return collect(lines, lineEnding).map((segment) => ({
    range: new vscode.Range(
      start + segment.startLine,
      segment.startCharacter,
      start + segment.endLine,
      segment.endCharacter
    ),
    text: segment.text,
    preserveLinePrefixes: segment.preserveLinePrefixes
  }));
}
