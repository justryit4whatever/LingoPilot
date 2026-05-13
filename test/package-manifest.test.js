const assert = require("node:assert/strict");
const fs = require("node:fs");

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const vscodeignore = fs.readFileSync(".vscodeignore", "utf8");
const npmignore = fs.readFileSync(".npmignore", "utf8");
const gitignore = fs.readFileSync(".gitignore", "utf8");
const readme = fs.readFileSync("README.md", "utf8");
const lockfile = fs.readFileSync("package-lock.json", "utf8");

{
  assert.equal(fs.existsSync(pkg.main), true, `${pkg.main} must exist after compile`);
  assert.equal(fs.existsSync("scripts/smoke-extension-host.sh"), true);
  assert.equal(fs.existsSync("LICENSE"), true);
  assert.equal(fs.existsSync("CONTRIBUTING.md"), true);
  assert.equal(fs.existsSync("SECURITY.md"), true);
  assert.equal(fs.existsSync("CHANGELOG.md"), true);
  assert.equal(fs.existsSync("CODE_OF_CONDUCT.md"), true);
}

{
  assert.equal(pkg.name, "lingo-pilot");
  assert.equal(pkg.displayName, "LingoPilot");
  assert.equal(pkg.publisher, "justryit4whatever");
  assert.equal(pkg.license, "MIT");
  assert.equal(pkg.repository.url, "https://github.com/justryit4whatever/LingoPilot.git");
  assert.equal(pkg.bugs.url, "https://github.com/justryit4whatever/LingoPilot/issues");
  assert.equal(pkg.homepage, "https://github.com/justryit4whatever/LingoPilot#readme");
  assert.equal(pkg.icon, "media/icon.png");
  assert.equal(fs.existsSync(pkg.icon), true);
}

{
  const commands = pkg.contributes.commands.map((item) => item.command);
  const activationEvents = new Set(pkg.activationEvents);

  for (const command of commands) {
    assert.equal(
      activationEvents.has(`onCommand:${command}`),
      true,
      `${command} must have a matching activation event`
    );
  }
}

{
  assert.equal(pkg.activationEvents.includes("onStartupFinished"), false);
}

{
  assert.equal(vscodeignore.includes("node_modules/**"), false);
  assert.equal(vscodeignore.includes("scripts/**"), true);
  assert.equal(vscodeignore.includes(".gitignore"), true);
  assert.equal(vscodeignore.includes(".npmignore"), true);
  assert.equal(vscodeignore.includes("package-lock.json"), true);
  assert.equal(vscodeignore.includes("*.vsix"), true);
  assert.equal(vscodeignore.includes("*.tgz"), true);
  assert.equal(npmignore.includes("src/"), true);
  assert.equal(npmignore.includes("test/"), true);
  assert.equal(npmignore.includes("scripts/"), true);
  assert.equal(npmignore.includes("*.tgz"), true);
  assert.equal(gitignore.includes(".env"), true);
  assert.equal(gitignore.includes(".ai-translator/"), true);
  assert.equal(gitignore.includes("*.vsix"), true);
  assert.equal(gitignore.includes("*.tgz"), true);
}

{
  assert.equal(readme.includes("## Privacy and Data Handling"), true);
  assert.equal(readme.includes("## Asset Provenance"), true);
  assert.equal(readme.includes("SecretStorage"), true);
  assert.equal(lockfile.includes("registry.npmmirror.com"), false);
  assert.equal(lockfile.includes("registry.npmjs.org"), true);
}

{
  const contextCommands = new Set(pkg.contributes.menus["editor/context"].map((item) => item.command));
  assert.deepEqual(Array.from(contextCommands).sort(), [
    "aiTranslator.insertBilingual",
    "aiTranslator.replaceInline",
    "aiTranslator.translateSelection"
  ]);
}
