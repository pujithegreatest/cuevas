const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(path.join(__dirname, "../src/components/StoryFilterCanvas.tsx"), "utf8");
const tree = ts.createSourceFile("filters.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const node = tree.statements.flatMap(s => Array.from(s.declarationList?.declarations ?? []))
  .find(d => d.name.getText(tree) === "MATRICES");
module.exports = require("node:vm").runInNewContext("(" + node.initializer.getText(tree) + ")");
if (require.main === module) process.stdout.write(JSON.stringify(module.exports));
