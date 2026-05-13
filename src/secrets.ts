import * as vscode from "vscode";
import { getConfig } from "./config";

const API_KEY_SECRET = "aiTranslator.apiKey";

export async function getApiKey(secrets: vscode.SecretStorage): Promise<string> {
  const stored = await secrets.get(API_KEY_SECRET);
  if (stored) {
    return stored;
  }

  return getConfig().apiKey;
}

export async function promptStoreApiKey(secrets: vscode.SecretStorage): Promise<void> {
  const apiKey = await vscode.window.showInputBox({
    title: "LingoPilot API Key",
    prompt: "Enter an OpenAI-compatible API key. It will be stored in VS Code SecretStorage.",
    password: true,
    ignoreFocusOut: true
  });

  if (!apiKey) {
    return;
  }

  await secrets.store(API_KEY_SECRET, apiKey.trim());
  void vscode.window.showInformationMessage("LingoPilot: API key saved in VS Code SecretStorage.");
}

export async function clearStoredApiKey(secrets: vscode.SecretStorage): Promise<void> {
  await secrets.delete(API_KEY_SECRET);
  void vscode.window.showInformationMessage("LingoPilot: stored API key cleared.");
}
