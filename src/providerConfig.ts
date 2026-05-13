import * as vscode from "vscode";
import { promptStoreApiKey } from "./secrets";

interface ProviderPreset {
  label: string;
  description: string;
  baseUrl?: string;
  model?: string;
  custom?: boolean;
  local?: boolean;
}

const PRESETS: ProviderPreset[] = [
  {
    label: "OpenAI",
    description: "https://api.openai.com/v1",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini"
  },
  {
    label: "OpenAI-compatible",
    description: "Custom gateway or provider",
    custom: true
  },
  {
    label: "Local model server",
    description: "For example http://localhost:1234/v1",
    local: true
  }
];

export async function configureProvider(secrets: vscode.SecretStorage): Promise<void> {
  const picked = await vscode.window.showQuickPick(PRESETS, {
    title: "Configure LingoPilot Provider",
    placeHolder: "Choose an OpenAI-compatible provider"
  });
  if (!picked) {
    return;
  }

  const baseUrl = picked.custom || picked.local
    ? await vscode.window.showInputBox({
      title: "OpenAI-compatible base URL",
      prompt: "Base URL ending in /v1",
      value: picked.local ? "http://localhost:1234/v1" : "https://api.example.com/v1",
      ignoreFocusOut: true
    })
    : picked.baseUrl;

  if (!baseUrl) {
    return;
  }

  const model = picked.custom || picked.local
    ? await vscode.window.showInputBox({
      title: "Model",
      prompt: "Model name sent to /chat/completions",
      value: picked.local ? "local-model" : "gpt-4.1-mini",
      ignoreFocusOut: true
    })
    : picked.model;

  if (!model) {
    return;
  }

  const config = vscode.workspace.getConfiguration("aiTranslator");
  await config.update("baseUrl", baseUrl.replace(/\/+$/, ""), vscode.ConfigurationTarget.Global);
  await config.update("model", model, vscode.ConfigurationTarget.Global);

  const saveKey = await vscode.window.showInformationMessage(
    "Provider configured. Save or update API key now?",
    "Save API Key",
    "Skip"
  );
  if (saveKey === "Save API Key") {
    await promptStoreApiKey(secrets);
  }

  void vscode.window.showInformationMessage(`LingoPilot: provider set to ${model}.`);
}
