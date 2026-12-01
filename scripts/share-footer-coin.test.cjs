const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");
const { PNG } = require("pngjs");

test("share footer embeds the exact static coin without an image dependency", () => {
  const root = path.join(__dirname, "..");
  const source = fs.readFileSync(path.join(root, "src/components/CuevasShareFooter.tsx"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  });
  const compiled = { exports: {} };
  const importForTest = (name) => {
    if (name === "react-native") return { StyleSheet: { create: (styles) => styles }, View: "view", Text: "text" };
    if (name === "react-native-svg") return { __esModule: true, default: "svg", Path: "path" };
    assert.equal(name, "react", "footer should not load an image asset");
    return require(name);
  };
  new Function("require", "module", "exports", outputText)(importForTest, compiled, compiled.exports);

  const [wordmark, coin] = compiled.exports.CuevasShareFooter({ coinSize: 28 }).props.children;
  assert.equal(wordmark.props.children, "cuevas");
  assert.equal(coin.type, "svg");
  assert.equal(coin.props.width, 28);
  assert.equal(coin.props.viewBox, "0 0 48 48");
  const pixels = new Uint32Array(48 * 48);
  for (const shape of coin.props.children) {
    const color = Number.parseInt(shape.props.fill.slice(1) + "ff", 16);
    for (const [, column, row, length] of shape.props.d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      const start = Number(row) * 48 + Number(column);
      pixels.fill(color, start, start + Number(length));
    }
  }
  const original = PNG.sync.read(fs.readFileSync(path.join(root, "assets/image-1764330193.png")));
  const raster = Buffer.alloc(original.data.length);
  for (let y = 0; y < original.height; y++) {
    for (let x = 0; x < original.width; x++) {
      const color = pixels[Math.floor(y / 5) * 48 + Math.floor(x / 5)];
      raster.writeUInt32BE(color, (y * original.width + x) * 4);
    }
  }
  assert.deepEqual(raster, original.data);
});
