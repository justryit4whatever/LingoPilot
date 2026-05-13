const assert = require("node:assert/strict");
const {
  collectUiStringCandidatesFromText,
  isLikelyUserFacing
} = require("../dist/uiStringCore.js");

{
  const source = [
    "const title = \"Save changes\";",
    "const api = \"https://example.com/api\";",
    "const cls = \"text-sm\";",
    "const cta = 'Deploy now';"
  ].join("\n");

  const candidates = collectUiStringCandidatesFromText(source).map((item) => item.text);
  assert.deepEqual(candidates, ["Save changes", "Deploy now"]);
}

{
  assert.equal(isLikelyUserFacing("Save changes"), true);
  assert.equal(isLikelyUserFacing("https://example.com"), false);
  assert.equal(isLikelyUserFacing("button.primary"), false);
  assert.equal(isLikelyUserFacing("删除项目"), true);
}
