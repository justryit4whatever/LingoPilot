# Security Policy

## Supported Versions

LingoPilot is currently pre-1.0. Security fixes are handled on the latest published version.

## Reporting a Vulnerability

Please do not open a public issue for vulnerabilities involving API keys, prompt/data leakage, command injection, filesystem writes, or unsafe package contents.

Report security issues privately through GitHub Security Advisories for:

https://github.com/justryit4whatever/LingoPilot/security/advisories

If advisories are not available, contact the maintainer through the GitHub repository and request a private reporting channel.

## Sensitive Data Handling

- API keys should be stored through VS Code SecretStorage.
- Local `.env` files, VSIX artifacts, and `.ai-translator/` workspace data should not be committed.
- Translation requests are sent to the configured OpenAI-compatible provider. Review `README.md` for data handling details.
