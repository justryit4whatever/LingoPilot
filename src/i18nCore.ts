import { applyEdits, modify, parse, ParseError } from "jsonc-parser";

export type JsonObject = Record<string, unknown>;

export interface FlatString {
  path: string[];
  value: string;
}

export interface JsoncParseResult {
  value?: JsonObject;
  errors: ParseError[];
}

export function parseJsoncObjectValue(content: string): JsoncParseResult {
  const errors: ParseError[] = [];
  const parsed = parse(content, errors, {
    allowTrailingComma: true,
    disallowComments: false
  }) as unknown;

  if (errors.length || !isJsonObject(parsed)) {
    return { errors };
  }

  return { value: parsed, errors };
}

export function flattenStrings(value: JsonObject, prefix: string[] = []): FlatString[] {
  const entries: FlatString[] = [];

  for (const [key, child] of Object.entries(value)) {
    const path = [...prefix, key];
    if (typeof child === "string") {
      entries.push({ path, value: child });
    } else if (isJsonObject(child)) {
      entries.push(...flattenStrings(child, path));
    }
  }

  return entries;
}

export function isMissingOrEmpty(target: JsonObject, path: string[]): boolean {
  let current: unknown = target;
  for (const key of path) {
    if (!isJsonObject(current) || !(key in current)) {
      return true;
    }
    current = current[key];
  }

  return current === "";
}

export function setNestedValue(target: JsonObject, path: string[], value: string): void {
  let current = target;
  for (const key of path.slice(0, -1)) {
    const child = current[key];
    if (!isJsonObject(child)) {
      current[key] = {};
    }
    current = current[key] as JsonObject;
  }

  current[path[path.length - 1]] = value;
}

export function applyJsonEdit(content: string, path: string[], value: string): string {
  const edits = modify(content, path, value, {
    formattingOptions: {
      insertSpaces: true,
      tabSize: 2,
      eol: content.includes("\r\n") ? "\r\n" : "\n"
    }
  });

  return applyEdits(content, edits);
}

export function isJsonObject(value: unknown): value is JsonObject {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
