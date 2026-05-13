export interface UiStringCandidate {
  text: string;
  start: number;
  end: number;
}

export function collectUiStringCandidatesFromText(text: string): UiStringCandidate[] {
  const candidates: UiStringCandidate[] = [];
  const seen = new Set<string>();
  const pattern = /(["'`])((?:\\.|(?!\1)[^\\\n]){2,})\1/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    const raw = match[2];
    const value = normalizeCandidate(raw);
    if (!isLikelyUserFacing(value) || seen.has(value)) {
      continue;
    }

    seen.add(value);
    candidates.push({
      text: value,
      start: match.index + 1,
      end: match.index + 1 + raw.length
    });
  }

  return candidates.slice(0, 120);
}

function normalizeCandidate(value: string): string {
  return value
    .replace(/\\n/g, "\n")
    .replace(/\\"/g, "\"")
    .replace(/\\'/g, "'")
    .trim();
}

export function isLikelyUserFacing(value: string): boolean {
  if (!looksTranslatable(value)) {
    return false;
  }

  if (value.length < 3 || value.length > 300) {
    return false;
  }

  if (/^[a-z0-9_.:/@-]+$/i.test(value) && !/\s/.test(value)) {
    return false;
  }

  if (/^(?:GET|POST|PUT|PATCH|DELETE|http|https|#[0-9a-f]{3,8})\b/i.test(value)) {
    return false;
  }

  return /[\p{Letter}]/u.test(value);
}

function looksTranslatable(text: string): boolean {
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
