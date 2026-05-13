const assert = require("node:assert/strict");
const {
  collectCodeCommentTextSegments,
  collectMarkdownTextSegments,
  findTrailingBlockComment,
  findTrailingLineComment
} = require("../dist/documentCore.js");

{
  const segments = collectMarkdownTextSegments([
    "# Title",
    "",
    "This is the first paragraph.",
    "It should stay together.",
    "",
    "```ts",
    "const label = \"Do not translate\";",
    "```",
    "",
    "| Term | Meaning |",
    "| --- | --- |",
    "| Runtime | Runtime |",
    "",
    "Second paragraph."
  ]);

  assert.deepEqual(segments.map((item) => item.text), [
    "This is the first paragraph.\nIt should stay together.",
    "Second paragraph."
  ]);
}

{
  const segments = collectCodeCommentTextSegments([
    "const url = \"https://example.com//not-comment\";",
    "const value = 1; // describe the value",
    "const size = 1; /* describe the size */",
    "// first comment line",
    "// second comment line",
    "// eslint-disable-next-line no-console",
    "console.log(value); // print the value"
  ]);

  assert.deepEqual(segments.map((item) => item.text), [
    "// describe the value",
    "/* describe the size */",
    "// first comment line\n// second comment line",
    "// print the value"
  ]);
  assert.equal(segments[2].preserveLinePrefixes, true);
}

{
  assert.equal(findTrailingLineComment("const value = \"http://a//b\";"), undefined);
  assert.deepEqual(findTrailingLineComment("const value = 1; // explain value"), {
    start: 17,
    text: "// explain value"
  });
  assert.deepEqual(findTrailingBlockComment("const value = 1; /* explain value */"), {
    start: 17,
    text: "/* explain value */"
  });
  assert.equal(findTrailingBlockComment("const value = \"/* not comment */\";"), undefined);
}

{
  const segments = collectCodeCommentTextSegments([
    "const value = 1; /* internal note */ // user-facing note"
  ]);

  assert.deepEqual(segments.map((item) => item.text), [
    "// user-facing note"
  ]);
}
