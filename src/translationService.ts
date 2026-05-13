import * as vscode from "vscode";
import { getConfig } from "./config";
import { protectTechnicalText } from "./protection";
import { getApiKey } from "./secrets";
import { findTranslationMemory, GlossaryEntry, rememberTranslation, WorkspaceMemory } from "./workspaceMemory";

export type TranslationMode = "peek" | "replace" | "bilingual" | "hover";

export interface DocumentContext {
  languageId: string;
  fileName: string;
  before: string;
  after: string;
}

export interface TranslateRequest {
  text: string;
  mode: TranslationMode;
  context?: DocumentContext;
  memory: WorkspaceMemory;
  persistMemory?: boolean;
}

interface ChatMessage {
  role: "system" | "user";
  content: string | Array<{
    type: "text" | "image_url";
    text?: string;
    image_url?: {
      url: string;
    };
  }>;
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class TranslationService {
  private readonly cache = new Map<string, string>();

  constructor(private readonly context: vscode.ExtensionContext) {}

  async hasApiKey(): Promise<boolean> {
    return Boolean(await getApiKey(this.context.secrets));
  }

  async testConnection(): Promise<string> {
    return this.translate({
      text: "Connection test",
      mode: "peek",
      memory: {
        glossary: [],
        styleGuide: "Return a short translation only."
      },
      persistMemory: false
    });
  }

  async translate(request: TranslateRequest): Promise<string> {
    const config = getConfig();
    const apiKey = await getApiKey(this.context.secrets);
    if (!apiKey) {
      throw new Error("Missing API key. Run \"LingoPilot: Set API Key\" or configure aiTranslator.apiKey.");
    }

    const protectedText = protectTechnicalText(request.text);
    const cacheKey = JSON.stringify({
      text: protectedText.text,
      mode: request.mode,
      model: config.model,
      targetLanguage: config.targetLanguage,
      sourceLanguage: config.sourceLanguage,
      languageId: request.context?.languageId,
      glossary: request.memory.glossary
    });

    if (config.cacheEnabled) {
      const cached = this.cache.get(cacheKey);
      if (cached) {
        return cached;
      }

      if (request.persistMemory !== false) {
        const memorized = await findTranslationMemory(this.context, cacheKey);
        if (memorized) {
          this.cache.set(cacheKey, memorized);
          return memorized;
        }
      }
    }

    const messages = buildMessages({
      ...request,
      text: protectedText.text
    });

    const translated = protectedText.restore(await callChatCompletions(messages, apiKey));
    const normalized = normalizeTranslation(translated);

    if (config.cacheEnabled && request.persistMemory !== false) {
      this.cache.set(cacheKey, normalized);
      await rememberTranslation(this.context, cacheKey, request.text, normalized);
    } else if (config.cacheEnabled) {
      this.cache.set(cacheKey, normalized);
    }

    return normalized;
  }

  async translateImageText(image: Uint8Array, mimeType: string, memory: WorkspaceMemory): Promise<string> {
    const config = getConfig();
    const apiKey = await getApiKey(this.context.secrets);
    if (!apiKey) {
      throw new Error("Missing API key. Run \"LingoPilot: Set API Key\" or configure aiTranslator.apiKey.");
    }

    const dataUrl = `data:${mimeType};base64,${Buffer.from(image).toString("base64")}`;
    const messages: ChatMessage[] = [
      {
        role: "system",
        content: [
          "You are a precise technical UI translation assistant.",
          `Translate visible text in the image to ${config.targetLanguage}.`,
          "Return concise markdown with two sections: Extracted Text and Translation.",
          "Preserve product names, code, commands, URLs, and identifiers.",
          "Use workspace glossary and style guide when relevant."
        ].join("\n")
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: [
              formatGlossary(memory.glossary),
              formatStyleGuide(memory.styleGuide),
              "Image:"
            ].filter(Boolean).join("\n\n")
          },
          {
            type: "image_url",
            image_url: {
              url: dataUrl
            }
          }
        ]
      }
    ];

    return normalizeTranslation(await callChatCompletions(messages, apiKey));
  }
}

function buildMessages(request: TranslateRequest): ChatMessage[] {
  const config = getConfig();

  const systemPrompt = [
    "You are a precise technical translation engine embedded in VS Code.",
    `Translate from ${config.sourceLanguage} to ${config.targetLanguage}.`,
    "Return only the translated text. Do not add explanations, quotes, or markdown fences unless they are part of the input.",
    "Preserve all placeholders exactly, including tokens like ¤ait_0¤.",
    "Preserve Markdown structure, tables, links, inline code, fenced code blocks, URLs, file paths, commands, package names, variables, API names, and code symbols.",
    "Translate natural language only.",
    "Use consistent terminology from the workspace glossary and style guide."
  ].join("\n");

  const userPrompt = [
    formatContext(request.context),
    formatGlossary(request.memory.glossary),
    formatStyleGuide(request.memory.styleGuide),
    `Mode: ${request.mode}`,
    "Text:",
    request.text
  ].filter(Boolean).join("\n\n");

  return [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt }
  ];
}

async function callChatCompletions(messages: ChatMessage[], apiKey: string): Promise<string> {
  const config = getConfig();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: config.temperature
      }),
      signal: controller.signal
    });

    const body = await response.json() as ChatCompletionResponse;
    if (!response.ok) {
      const message = body.error?.message ?? `Translation request failed with HTTP ${response.status}.`;
      if (/image|vision|modalit|content type|unsupported/i.test(message)) {
        throw new Error(`${message} The selected model may not support image input.`);
      }
      throw new Error(message);
    }

    const content = body.choices?.[0]?.message?.content?.trim();
    if (!content) {
      throw new Error("Translation API returned an empty response.");
    }

    return content;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error(`Translation request timed out after ${config.timeoutMs}ms.`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function formatContext(context: DocumentContext | undefined): string {
  if (!context) {
    return "";
  }

  return [
    "Document context:",
    `- Language ID: ${context.languageId}`,
    `- File: ${context.fileName}`,
    "- Nearby text before:",
    context.before || "(empty)",
    "- Nearby text after:",
    context.after || "(empty)"
  ].join("\n");
}

function formatGlossary(glossary: GlossaryEntry[]): string {
  if (!glossary.length) {
    return "";
  }

  const lines = glossary.map((entry) => {
    const note = entry.note ? ` (${entry.note})` : "";
    return `- ${entry.source} => ${entry.target}${note}`;
  });

  return ["Workspace glossary:", ...lines].join("\n");
}

function formatStyleGuide(styleGuide: string): string {
  if (!styleGuide) {
    return "";
  }

  return ["Workspace style guide:", styleGuide].join("\n");
}

function normalizeTranslation(text: string): string {
  return text
    .replace(/^```(?:\w+)?\s*/u, "")
    .replace(/\s*```$/u, "")
    .trim();
}

export function getDocumentContext(editor: vscode.TextEditor, range: vscode.Range): DocumentContext {
  const config = getConfig();
  const document = editor.document;
  const start = Math.max(0, range.start.line - config.contextLinesBefore);
  const end = Math.min(document.lineCount - 1, range.end.line + config.contextLinesAfter);

  const beforeRange = new vscode.Range(start, 0, range.start.line, range.start.character);
  const afterRange = new vscode.Range(range.end.line, range.end.character, end, document.lineAt(end).text.length);

  return {
    languageId: document.languageId,
    fileName: document.fileName,
    before: document.getText(beforeRange),
    after: document.getText(afterRange)
  };
}
