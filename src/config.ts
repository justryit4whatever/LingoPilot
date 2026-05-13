import * as vscode from "vscode";

export interface TranslatorConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  sourceLanguage: string;
  targetLanguage: string;
  temperature: number;
  timeoutMs: number;
  hoverEnabled: boolean;
  hoverRequireSelection: boolean;
  hoverMinLength: number;
  hoverMaxLength: number;
  contextLinesBefore: number;
  contextLinesAfter: number;
  cacheEnabled: boolean;
  documentMaxSegments: number;
  peekMaxInlineLength: number;
  showPostTranslationActions: boolean;
}

export function getConfig(): TranslatorConfig {
  const config = vscode.workspace.getConfiguration("aiTranslator");

  return {
    apiKey: config.get<string>("apiKey", ""),
    baseUrl: trimTrailingSlash(config.get<string>("baseUrl", "https://api.openai.com/v1")),
    model: config.get<string>("model", "gpt-4.1-mini"),
    sourceLanguage: config.get<string>("sourceLanguage", "auto"),
    targetLanguage: config.get<string>("targetLanguage", "Simplified Chinese"),
    temperature: config.get<number>("temperature", 0.1),
    timeoutMs: config.get<number>("timeoutMs", 20000),
    hoverEnabled: config.get<boolean>("hover.enabled", true),
    hoverRequireSelection: config.get<boolean>("hover.requireSelection", true),
    hoverMinLength: config.get<number>("hover.minLength", 4),
    hoverMaxLength: config.get<number>("hover.maxLength", 120),
    contextLinesBefore: config.get<number>("context.linesBefore", 4),
    contextLinesAfter: config.get<number>("context.linesAfter", 4),
    cacheEnabled: config.get<boolean>("cache.enabled", true),
    documentMaxSegments: config.get<number>("document.maxSegments", 80),
    peekMaxInlineLength: config.get<number>("peek.maxInlineLength", 180),
    showPostTranslationActions: config.get<boolean>("actions.showAfterSelection", false)
  };
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}
