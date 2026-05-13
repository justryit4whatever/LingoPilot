export interface ProtectedText {
  text: string;
  restore: (translated: string) => string;
}

interface Placeholder {
  token: string;
  value: string;
}

const PLACEHOLDER_PREFIX = "¤ait_";
const PLACEHOLDER_SUFFIX = "¤";

export function protectTechnicalText(input: string): ProtectedText {
  const placeholders: Placeholder[] = [];
  let text = input;

  text = protectPattern(text, placeholders, /```[\s\S]*?```/g);
  text = protectPattern(text, placeholders, /~~~[\s\S]*?~~~/g);
  text = protectPattern(text, placeholders, /`[^`\n]+`/g);
  text = protectPattern(text, placeholders, /!\[[^\]]*]\([^)]+\)/g);
  text = protectPattern(text, placeholders, /\[[^\]\n]+]\([^)]+\)/g);
  text = protectPattern(text, placeholders, /\bhttps?:\/\/[^\s)]+/g);
  text = protectPattern(text, placeholders, /(?<!\S)(?:[A-Za-z]:\\|~\/|\.{1,2}\/|\/)[A-Za-z0-9._~:/\\-]+/g);
  text = protectPattern(text, placeholders, /\b(?:npm|pnpm|yarn|bun|npx|git|docker|kubectl|go|cargo|python|pip|node)\s+[A-Za-z0-9@._~:/=+,-]+(?:\s+[A-Za-z0-9@._~:/=+,-]+)*/g);
  text = protectPattern(text, placeholders, /\b[A-Za-z_$][\w$]*\([^)\n]*\)/g);
  text = protectPattern(text, placeholders, /\b[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+\b/g);
  text = protectPattern(text, placeholders, /\b[A-Z][A-Z0-9_]{2,}\b/g);

  return {
    text,
    restore: (translated: string) => restorePlaceholders(translated, placeholders)
  };
}

function protectPattern(text: string, placeholders: Placeholder[], pattern: RegExp): string {
  return text.replace(pattern, (value) => {
    const existing = placeholders.find((item) => item.value === value);
    if (existing) {
      return existing.token;
    }

    const token = `${PLACEHOLDER_PREFIX}${placeholders.length}${PLACEHOLDER_SUFFIX}`;
    placeholders.push({ token, value });
    return token;
  });
}

function restorePlaceholders(text: string, placeholders: Placeholder[]): string {
  let restored = text;

  for (const placeholder of placeholders) {
    restored = restored.split(placeholder.token).join(placeholder.value);
    restored = restored.split(placeholder.token.replace(/[¤]/g, "")).join(placeholder.value);
  }

  return restored;
}

export interface LineParts {
  prefix: string;
  body: string;
  suffix: string;
}

export function splitTranslatableLine(line: string): LineParts {
  const commentMatch = line.match(/^(\s*(?:\/\/\/?|#|--|;|%|\*|\/\*+|\*)\s?)(.*?)(\s*\*\/\s*)?$/);
  if (commentMatch) {
    return {
      prefix: commentMatch[1] ?? "",
      body: commentMatch[2] ?? "",
      suffix: commentMatch[3] ?? ""
    };
  }

  const markdownMatch = line.match(/^(\s*(?:[-*+]\s+|>\s+|\d+\.\s+|#{1,6}\s+)?)(.*)$/);
  if (markdownMatch) {
    return {
      prefix: markdownMatch[1] ?? "",
      body: markdownMatch[2] ?? "",
      suffix: ""
    };
  }

  return { prefix: "", body: line, suffix: "" };
}

export function looksTranslatable(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) {
    return false;
  }

  if (/^[^\p{Letter}]+$/u.test(trimmed)) {
    return false;
  }

  if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(trimmed)) {
    return trimmed.includes(" ") || trimmed.length > 24;
  }

  return /[\p{Letter}]/u.test(trimmed);
}
