import { looksTranslatable, splitTranslatableLine } from "./protection";

export interface TextSegment {
  startLine: number;
  endLine: number;
  startCharacter: number;
  endCharacter: number;
  text: string;
  preserveLinePrefixes?: boolean;
}

export function collectMarkdownTextSegments(lines: string[], lineEnding = "\n"): TextSegment[] {
  const segments: TextSegment[] = [];
  let inFence = false;
  let paragraphStart: number | undefined;
  const paragraphLines: string[] = [];

  const flushParagraph = (): void => {
    if (paragraphStart === undefined || !paragraphLines.length) {
      return;
    }

    const endLine = paragraphStart + paragraphLines.length - 1;
    segments.push({
      startLine: paragraphStart,
      endLine,
      startCharacter: 0,
      endCharacter: lines[endLine].length,
      text: paragraphLines.join(lineEnding)
    });
    paragraphStart = undefined;
    paragraphLines.length = 0;
  };

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
    const text = lines[lineNumber];

    if (/^\s*(```|~~~)/.test(text)) {
      flushParagraph();
      inFence = !inFence;
      continue;
    }

    if (inFence || isMarkdownTableRow(text) || !looksTranslatable(text) || isMarkdownBlockBoundary(text)) {
      flushParagraph();
      continue;
    }

    const body = splitTranslatableLine(text).body.trim();
    if (!body) {
      flushParagraph();
      continue;
    }

    if (paragraphStart === undefined) {
      paragraphStart = lineNumber;
    }
    paragraphLines.push(text);
  }

  flushParagraph();
  return segments;
}

export function collectCodeCommentTextSegments(lines: string[], lineEnding = "\n"): TextSegment[] {
  const segments: TextSegment[] = [];
  let blockStart: number | undefined;
  const blockLines: string[] = [];

  const flushBlock = (): void => {
    if (blockStart === undefined || !blockLines.length) {
      return;
    }

    const endLine = blockStart + blockLines.length - 1;
    segments.push({
      startLine: blockStart,
      endLine,
      startCharacter: 0,
      endCharacter: lines[endLine].length,
      text: blockLines.join(lineEnding),
      preserveLinePrefixes: true
    });
    blockStart = undefined;
    blockLines.length = 0;
  };

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
    const text = lines[lineNumber];
    if (!isFullLineComment(text)) {
      flushBlock();
      const trailing = findTrailingLineComment(text);
      if (trailing) {
        const body = splitTranslatableLine(trailing.text).body.trim();
        if (looksTranslatable(body) && !isToolingComment(body)) {
          segments.push({
            startLine: lineNumber,
            endLine: lineNumber,
            startCharacter: trailing.start,
            endCharacter: text.length,
            text: trailing.text
          });
        }
        continue;
      }
      const block = findTrailingBlockComment(text);
      if (block) {
        const body = splitTranslatableLine(block.text).body.trim();
        if (looksTranslatable(body) && !isToolingComment(body)) {
          segments.push({
            startLine: lineNumber,
            endLine: lineNumber,
            startCharacter: block.start,
            endCharacter: text.length,
            text: block.text
          });
        }
      }
      continue;
    }

    const body = splitTranslatableLine(text).body.trim();
    if (!looksTranslatable(body) || isToolingComment(body)) {
      flushBlock();
      continue;
    }

    if (blockStart === undefined) {
      blockStart = lineNumber;
    }
    blockLines.push(text);
  }

  flushBlock();
  return segments;
}

function isMarkdownTableRow(text: string): boolean {
  return /^\s*\|.+\|\s*$/.test(text);
}

function isMarkdownBlockBoundary(text: string): boolean {
  return /^\s*(?:#{1,6}\s+|[-*+]\s+|\d+\.\s+|>\s+)/.test(text);
}

function isFullLineComment(text: string): boolean {
  return /^\s*(?:\/\/\/?|#|--|;|%|\*|\/\*+)\s?/.test(text);
}

export function findTrailingLineComment(text: string): { start: number; text: string } | undefined {
  return findTrailingComment(text, "//");
}

export function findTrailingBlockComment(text: string): { start: number; text: string } | undefined {
  const comment = findTrailingComment(text, "/*");
  if (!comment || !comment.text.trimEnd().endsWith("*/")) {
    return undefined;
  }

  return comment;
}

function findTrailingComment(text: string, marker: "//" | "/*"): { start: number; text: string } | undefined {
  let quote: "\"" | "'" | "`" | undefined;
  let escaped = false;

  for (let index = 0; index < text.length - 1; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (quote) {
      if (char === quote) {
        quote = undefined;
      }
      continue;
    }

    if (char === "\"" || char === "'" || char === "`") {
      quote = char;
      continue;
    }

    if (char === marker[0] && next === marker[1] && index > 0 && /\s/.test(text[index - 1])) {
      return { start: index, text: text.slice(index) };
    }
  }

  return undefined;
}

function isToolingComment(body: string): boolean {
  return /^(?:!\/|eslint|ts-ignore|ts-expect-error|prettier-ignore|noqa|type:\s*ignore|istanbul|c8|@ts-|@eslint)/i.test(body.trim());
}
