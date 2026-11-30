const IDS = "heatwave hologram vaporwave infrared glitch matrix void noir sepia acid arctic dream neon xray thermal predator scanner chrome radioactive".split(" ");
const unit = (value) => Number.isFinite(value) && value >= 0 && value <= 1;

function publishedPhotoFilters(raw) {
  const filters = {};
  for (const id of IDS) {
    const value = raw?.[id];
    if (!value || typeof value !== "object") continue;
    const settings = {};
    for (const field of ["intensity", "tintOpacity", "effectsOpacity"]) {
      if (unit(value[field])) settings[field] = value[field];
    }
    if (typeof value.tintColor === "string" && /^#[0-9a-f]{6}$/i.test(value.tintColor)) settings.tintColor = value.tintColor;
    if (Array.isArray(value.matrix) && value.matrix.length === 20 &&
        value.matrix.every((n) => Number.isFinite(n) && Math.abs(n) <= 8) &&
        value.matrix.slice(15).every((n, i) => n === (i === 3 ? 1 : 0))) {
      settings.matrix = value.matrix;
    }
    if (Object.keys(settings).length) filters[id] = settings;
  }
  return { schemaVersion: 1, filters };
}

function publishedVideoFilters(raw) {
  const filters = {};
  for (const id of IDS) {
    const value = raw?.[id];
    if (typeof value?.tintColor === "string" && /^#[0-9a-f]{6}$/i.test(value.tintColor) && unit(value.tintOpacity)) {
      filters[id] = { tintColor: value.tintColor, tintOpacity: value.tintOpacity };
    }
  }
  return filters;
}

module.exports = { publishedPhotoFilters, publishedVideoFilters };
