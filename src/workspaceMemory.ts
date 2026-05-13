import * as vscode from "vscode";

export interface GlossaryEntry {
  source: string;
  target: string;
  note?: string;
}

export interface WorkspaceMemory {
  glossary: GlossaryEntry[];
  styleGuide: string;
}

export interface TranslationMemoryEntry {
  key: string;
  source: string;
  target: string;
  createdAt: string;
  lastUsedAt: string;
  hits: number;
}

const MEMORY_DIR = ".ai-translator";
const GLOSSARY_FILE = "glossary.json";
const STYLE_FILE = "style.md";

export async function readWorkspaceMemory(): Promise<WorkspaceMemory> {
  const folder = getPrimaryWorkspaceFolder();
  if (!folder) {
    return { glossary: [], styleGuide: "" };
  }

  const [glossary, styleGuide] = await Promise.all([
    readGlossary(folder),
    readStyleGuide(folder)
  ]);

  return { glossary, styleGuide };
}

export async function initializeWorkspaceMemory(): Promise<void> {
  const folder = requireWorkspaceFolder();
  const dir = vscode.Uri.joinPath(folder.uri, MEMORY_DIR);

  await vscode.workspace.fs.createDirectory(dir);

  await writeIfMissing(vscode.Uri.joinPath(dir, GLOSSARY_FILE), JSON.stringify([
    {
      "source": "Control Plane",
      "target": "控制平面",
      "note": "Cloud-native architecture term"
    },
    {
      "source": "Edge Runtime",
      "target": "边缘运行时"
    },
    {
      "source": "Event Bus",
      "target": "事件总线"
    },
    {
      "source": "Sandbox",
      "target": "沙箱"
    },
    {
      "source": "Tool Calling",
      "target": "工具调用"
    }
  ], null, 2));

  await writeIfMissing(vscode.Uri.joinPath(dir, STYLE_FILE), [
    "# LingoPilot Style Guide",
    "",
    "- Prefer concise technical Chinese.",
    "- Keep code symbols, commands, paths, package names, URLs, and API names unchanged.",
    "- Translate `agent` according to this workspace's domain. Add a glossary entry when the project has a fixed choice.",
    "- Preserve Markdown structure and table layout."
  ].join("\n"));

}

export async function addGlossaryEntry(entry: GlossaryEntry): Promise<void> {
  const folder = requireWorkspaceFolder();
  const dir = vscode.Uri.joinPath(folder.uri, MEMORY_DIR);
  const uri = vscode.Uri.joinPath(dir, GLOSSARY_FILE);

  await vscode.workspace.fs.createDirectory(dir);

  const glossary = await readGlossary(folder);
  const existingIndex = glossary.findIndex((item) => item.source.toLowerCase() === entry.source.toLowerCase());
  if (existingIndex >= 0) {
    glossary[existingIndex] = entry;
  } else {
    glossary.push(entry);
  }

  await vscode.workspace.fs.writeFile(uri, Buffer.from(JSON.stringify(glossary, null, 2), "utf8"));
}

export async function openGlossaryFile(): Promise<void> {
  const folder = requireWorkspaceFolder();
  await initializeWorkspaceMemory();
  const document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder.uri, MEMORY_DIR, GLOSSARY_FILE));
  await vscode.window.showTextDocument(document, { preview: false });
}

export async function openStyleGuideFile(): Promise<void> {
  const folder = requireWorkspaceFolder();
  await initializeWorkspaceMemory();
  const document = await vscode.workspace.openTextDocument(vscode.Uri.joinPath(folder.uri, MEMORY_DIR, STYLE_FILE));
  await vscode.window.showTextDocument(document, { preview: false });
}

export async function findTranslationMemory(context: vscode.ExtensionContext, key: string): Promise<string | undefined> {
  const entries = await readTranslationMemory(context);
  const entry = entries.find((item) => item.key === key);
  if (!entry) {
    return undefined;
  }

  entry.hits += 1;
  entry.lastUsedAt = new Date().toISOString();
  await writeTranslationMemory(context, entries);
  return entry.target;
}

export async function rememberTranslation(context: vscode.ExtensionContext, key: string, source: string, target: string): Promise<void> {
  const entries = await readTranslationMemory(context);
  const now = new Date().toISOString();
  const existing = entries.find((item) => item.key === key);

  if (existing) {
    existing.source = source;
    existing.target = target;
    existing.lastUsedAt = now;
    existing.hits += 1;
  } else {
    entries.unshift({
      key,
      source,
      target,
      createdAt: now,
      lastUsedAt: now,
      hits: 1
    });
  }

  await writeTranslationMemory(context, entries.slice(0, 1000));
}

export async function clearTranslationMemory(context: vscode.ExtensionContext): Promise<void> {
  await writeTranslationMemory(context, []);
}

export async function getTranslationMemoryEntries(context: vscode.ExtensionContext): Promise<TranslationMemoryEntry[]> {
  return readTranslationMemory(context);
}

export async function deleteTranslationMemoryEntry(context: vscode.ExtensionContext, key: string): Promise<void> {
  const entries = await readTranslationMemory(context);
  await writeTranslationMemory(context, entries.filter((entry) => entry.key !== key));
}

export async function updateTranslationMemoryEntry(context: vscode.ExtensionContext, key: string, target: string): Promise<void> {
  const entries = await readTranslationMemory(context);
  const entry = entries.find((item) => item.key === key);
  if (!entry) {
    throw new Error("Translation memory entry was not found.");
  }

  entry.target = target;
  entry.lastUsedAt = new Date().toISOString();
  await writeTranslationMemory(context, entries);
}

export async function importTranslationMemoryEntries(
  context: vscode.ExtensionContext,
  entries: TranslationMemoryEntry[]
): Promise<number> {
  const existing = await readTranslationMemory(context);
  const byKey = new Map(existing.map((entry) => [entry.key, entry]));

  for (const entry of entries) {
    byKey.set(entry.key, entry);
  }

  await writeTranslationMemory(context, Array.from(byKey.values()).slice(0, 1000));
  return entries.length;
}

export function parseTranslationMemoryEntries(value: unknown): TranslationMemoryEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((item) => isTranslationMemoryEntry(item) ? [item] : []);
}

function getPrimaryWorkspaceFolder(): vscode.WorkspaceFolder | undefined {
  return vscode.workspace.workspaceFolders?.[0];
}

function requireWorkspaceFolder(): vscode.WorkspaceFolder {
  const folder = getPrimaryWorkspaceFolder();
  if (!folder) {
    throw new Error("Open a workspace folder before using workspace memory.");
  }

  return folder;
}

async function readGlossary(folder: vscode.WorkspaceFolder): Promise<GlossaryEntry[]> {
  const uri = vscode.Uri.joinPath(folder.uri, MEMORY_DIR, GLOSSARY_FILE);

  try {
    const content = await vscode.workspace.fs.readFile(uri);
    const parsed = JSON.parse(Buffer.from(content).toString("utf8")) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.flatMap((item) => {
      if (!isGlossaryEntry(item)) {
        return [];
      }

      return [item];
    });
  } catch {
    return [];
  }
}

async function readStyleGuide(folder: vscode.WorkspaceFolder): Promise<string> {
  const uri = vscode.Uri.joinPath(folder.uri, MEMORY_DIR, STYLE_FILE);

  try {
    const content = await vscode.workspace.fs.readFile(uri);
    return Buffer.from(content).toString("utf8").trim();
  } catch {
    return "";
  }
}

async function readTranslationMemory(context: vscode.ExtensionContext): Promise<TranslationMemoryEntry[]> {
  const parsed = context.globalState.get<unknown>("translationMemory.entries", []);
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.flatMap((item) => isTranslationMemoryEntry(item) ? [item] : []);
}

async function writeTranslationMemory(context: vscode.ExtensionContext, entries: TranslationMemoryEntry[]): Promise<void> {
  await context.globalState.update("translationMemory.entries", entries);
}

async function writeIfMissing(uri: vscode.Uri, content: string): Promise<void> {
  try {
    await vscode.workspace.fs.stat(uri);
  } catch {
    await vscode.workspace.fs.writeFile(uri, Buffer.from(`${content}\n`, "utf8"));
  }
}

function isGlossaryEntry(value: unknown): value is GlossaryEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return typeof candidate.source === "string"
    && typeof candidate.target === "string"
    && (candidate.note === undefined || typeof candidate.note === "string");
}

function isTranslationMemoryEntry(value: unknown): value is TranslationMemoryEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return typeof candidate.key === "string"
    && typeof candidate.source === "string"
    && typeof candidate.target === "string"
    && typeof candidate.createdAt === "string"
    && typeof candidate.lastUsedAt === "string"
    && typeof candidate.hits === "number";
}
