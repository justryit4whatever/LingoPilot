const assert = require("node:assert/strict");
const {
  looksTranslatable,
  protectTechnicalText,
  splitTranslatableLine
} = require("../dist/protection.js");

{
  const input = "Run `npm install` in /tmp/app and open https://example.com/docs.";
  const protectedText = protectTechnicalText(input);

  assert.equal(protectedText.text.includes("npm install"), false);
  assert.equal(protectedText.text.includes("https://example.com/docs"), false);
  assert.equal(protectedText.restore(protectedText.text), input);
}

{
  const input = [
    "```ts",
    "const command = `npm install`;",
    "```",
    "",
    "Use [the guide](https://example.com/guide)."
  ].join("\n");
  const protectedText = protectTechnicalText(input);

  assert.equal(protectedText.text.includes("const command"), false);
  assert.equal(protectedText.text.includes("[the guide]"), false);
  assert.equal(protectedText.restore(protectedText.text), input);
}

{
  const input = "| Command | Description |\n| --- | --- |\n| `npm install` | Install dependencies from https://example.com/docs. |";
  const protectedText = protectTechnicalText(input);

  assert.equal(protectedText.text.includes("npm install"), false);
  assert.equal(protectedText.text.includes("https://example.com/docs"), false);
  assert.equal(protectedText.restore(protectedText.text), input);
}

{
  const input = "Read [the API guide](https://example.com/api) before calling client.create().";
  const protectedText = protectTechnicalText(input);

  assert.equal(protectedText.text.includes("[the API guide]"), false);
  assert.equal(protectedText.text.includes("client.create()"), false);
  assert.equal(protectedText.restore(protectedText.text), input);
}

{
  const line = splitTranslatableLine("/// 获取用户配置");

  assert.equal(line.prefix, "/// ");
  assert.equal(line.body, "获取用户配置");
  assert.equal(line.suffix, "");
}

{
  assert.equal(looksTranslatable("foo.bar"), false);
  assert.equal(looksTranslatable("这是一个基于事件总线的架构"), true);
  assert.equal(looksTranslatable("Added sandbox permission validation"), true);
}
