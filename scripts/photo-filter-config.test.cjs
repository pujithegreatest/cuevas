const test = require("node:test");
const assert = require("node:assert/strict");
const { publishedPhotoFilters, publishedVideoFilters } = require("../firebase/functions/photo-filter-config");
const { photoFilterMatrix } = require("../src/utils/photoFilterMatrix.ts");

const original = [2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 1, 0];

test("public config exposes only supported photo filters and visual fields", () => {
  assert.deepEqual(publishedPhotoFilters({
    heatwave: { intensity: 0.5, effectsOpacity: 0, tintColor: "#00E6D0", privateNote: "not public" },
    original: { intensity: 0 }, none: { intensity: 0 },
    noir: { matrix: [...original.slice(0, 19), 8], effectsOpacity: 4, tintColor: "red" },
  }), {
    schemaVersion: 1,
    filters: { heatwave: { intensity: 0.5, effectsOpacity: 0, tintColor: "#00E6D0" } },
  });
});

test("photo matrix keeps defaults on reset and preserves alpha through tinting", () => {
  assert.equal(photoFilterMatrix(original), original);
  const mixed = photoFilterMatrix(original, { intensity: 0.5, tintColor: "#00FF00", tintOpacity: 0.5 });
  assert.equal(mixed[0], 0.75);
  assert.equal(mixed[9], 0.5);
  assert.deepEqual(mixed.slice(15), original.slice(15));
  const custom = original.map((n, i) => i === 0 ? -1 : n);
  assert.equal(photoFilterMatrix(original, { matrix: custom }), custom);
});

test("video config permits a zero-opacity tint but requires a complete valid tint", () => {
  assert.deepEqual(publishedVideoFilters({
    heatwave: { tintColor: "#00E6D0", tintOpacity: 0, effectsOpacity: 0 },
    noir: { tintColor: "#FFFFFF" },
    glitch: { tintColor: "#ZZ0000", tintOpacity: 0.1 },
    none: { tintColor: "#FFFFFF", tintOpacity: 1 },
  }), { heatwave: { tintColor: "#00E6D0", tintOpacity: 0 } });
});
