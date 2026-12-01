const path = require("node:path");
const manifest = require("./story-art/manifest.json");

function artRecipe(filter, live, startMs, tint, artVersion = 1) {
  const baseId = (live ? "live-" : "static-") + filter;
  const compactId = "v2-" + baseId;
  const id = artVersion === 2 && Object.hasOwn(manifest, compactId) ? compactId : baseId;
  if (!Object.hasOwn(manifest, id)) throw Error("Unknown story artwork");
  const { w, h, grid } = manifest[id];
  const t = Math.max(0, Math.min(Number(startMs) || 0, 86400000)) / 1000;
  const tick = "floor((t+" + t.toFixed(3) + ")*8+0.00001)";
  const base = "[0:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=30,format=rgba[base]";
  // Decode the atlas once. Crop on the output frame clock, including trim offset.
  const hud = "[1:v]format=rgba,loop=loop=-1:size=1:start=0,setpts=N/(30*TB),crop="+w+":"+h+
    ":x='mod("+tick+","+grid+")*"+w+"':y='mod(floor("+tick+"/"+grid+"),"+grid+")*"+h+"',scale=720:1280[hud]";
  const layers = [base,hud];
  if (tint) layers.push("color=c=0x"+tint.color+":s=720x1280:r=30,format=rgba,colorchannelmixer=aa="+tint.alpha+"[tint]",
    "[base][tint]overlay=format=auto:shortest=1[graded]");
  layers.push((tint?"[graded]":"[base]")+"[hud]overlay=format=auto:shortest=1,format=yuv420p[outv]");
  return { asset:path.join(__dirname,"story-art",id+".webp"), graph:layers.join(";") };
}

function recipeTint(defaultTint, setting) {
  if (!setting || !/^#[0-9a-f]{6}$/i.test(setting.tintColor) || !Number.isFinite(setting.tintOpacity)
      || setting.tintOpacity < 0 || setting.tintOpacity > 1) return defaultTint;
  return setting.tintOpacity ? {color:setting.tintColor.slice(1),alpha:setting.tintOpacity} : null;
}
module.exports = { artRecipe, recipeTint };
