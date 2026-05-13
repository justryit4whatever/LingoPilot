const assert = require("node:assert/strict");
const {
  applyJsonEdit,
  flattenStrings,
  isMissingOrEmpty,
  parseJsoncObjectValue,
  setNestedValue
} = require("../dist/i18nCore.js");

{
  const parsed = parseJsoncObjectValue([
    "{",
    "  // keep this comment",
    "  \"welcome\": \"Welcome\",",
    "}"
  ].join("\n"));

  assert.equal(parsed.errors.length, 0);
  assert.deepEqual(flattenStrings(parsed.value).map((entry) => entry.path.join(".")), ["welcome"]);
}

{
  const target = {
    welcome: "欢迎",
    nested: {
      empty: ""
    }
  };

  assert.equal(isMissingOrEmpty(target, ["welcome"]), false);
  assert.equal(isMissingOrEmpty(target, ["missing"]), true);
  assert.equal(isMissingOrEmpty(target, ["nested", "empty"]), true);
}

{
  const target = {};
  setNestedValue(target, ["settings", "save"], "保存");
  assert.deepEqual(target, { settings: { save: "保存" } });
}

{
  const content = [
    "{",
    "  // Existing locale comments should survive.",
    "  \"welcome\": \"欢迎\"",
    "}"
  ].join("\n");

  const updated = applyJsonEdit(content, ["settings", "save"], "保存");
  assert.equal(updated.includes("// Existing locale comments should survive."), true);
  assert.equal(updated.includes("\"save\": \"保存\""), true);
  assert.equal(updated.includes("\"welcome\": \"欢迎\""), true);
}
