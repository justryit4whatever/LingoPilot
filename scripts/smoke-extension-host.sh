#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
USER_DATA_DIR="${TMPDIR:-/tmp}/ai-translator-vscode-user-data"
EXTENSIONS_DIR="${TMPDIR:-/tmp}/ai-translator-vscode-extensions"
WORKSPACE_DIR="${TMPDIR:-/tmp}/ai-translator-vscode-workspace"

mkdir -p "$USER_DATA_DIR" "$EXTENSIONS_DIR" "$WORKSPACE_DIR"

cd "$ROOT_DIR"
npm run compile

code \
  --new-window "$WORKSPACE_DIR" \
  --user-data-dir "$USER_DATA_DIR" \
  --extensions-dir "$EXTENSIONS_DIR" \
  --extensionDevelopmentPath="$ROOT_DIR"

echo "Opened VS Code Extension Development Host for AI Translator."
echo "Run 'AI Translator: Configure Provider' from the Command Palette to verify commands are visible."
