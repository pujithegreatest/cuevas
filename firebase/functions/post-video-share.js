const { createWriteStream } = require("node:fs");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");

function postVideoShareFrame(frame) {
  const { x, y, width, height, canvas } = frame || {};
  if (canvas !== undefined && canvas !== "landscape" && canvas !== "square") throw new Error("Invalid share canvas");
  const outWidth = canvas === "landscape" ? 1280 : 720;
  const outHeight = canvas ? 720 : 1280;
  if (![x, y, width, height].every(Number.isSafeInteger) ||
      x < 0 || y < 0 || width < 100 || height < 100 ||
      x + width > outWidth * 1.5 || y + height > outHeight * 1.5) throw new Error("Invalid share frame");
  const left = Math.round(x / 3) * 2, top = Math.round(y / 3) * 2;
  const w = Math.round((x + width) / 3) * 2 - left;
  const h = Math.round((y + height) / 3) * 2 - top;
  return { left, top, w, h, outWidth, outHeight };
}

function postVideoShareFilter(frame) {
  const { left, top, w, h, outWidth, outHeight } = postVideoShareFrame(frame);
  const fit = Math.abs(w - h) <= 2
    ? `scale='ceil(max(${w},${h}*dar)/2)*2':'ceil(max(${h},${w}/dar)/2)*2',setsar=1,crop=${w}:${h}`
    : `scale='trunc(min(${w},${h}*dar)/2)*2':'trunc(min(${h},${w}/dar)/2)*2',setsar=1,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2`;
  // Pad the moving clip once, then apply the static transparent card in one blend.
  return `[0:v]fps=24,${fit},pad=${outWidth}:${outHeight}:${left}:${top}:color=0x081920[video];[video][1:v]overlay=0:0:format=yuv420,format=yuv420p[outv]`;
}

async function fetchShareSource(input, file) {
  const url = new URL(input);
  const storage = url.hostname === "firebasestorage.googleapis.com" &&
    /^\/v0\/b\/ecothot-social-media\.(?:firebasestorage\.app|appspot\.com)\/o\/post-videos%2f/i.test(url.pathname);
  const wix = url.hostname === "video.wixstatic.com" && url.pathname.startsWith("/video/");
  if (url.protocol !== "https:" || url.port || url.username || url.password || !(storage || wix)) {
    throw new Error("Unsupported post video source");
  }
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(25000) });
  if (!response.ok || !response.body) throw new Error("Source video is not ready");
  const maxBytes = 120 * 1024 * 1024;
  let bytes = 0;
  await pipeline(Readable.fromWeb(response.body), new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxBytes ? new Error("Source video is too large") : null, chunk);
    },
  }), createWriteStream(file));
  return bytes;
}

function needsLandscapeShareTier(frame) {
  // Layout rounds the opening to whole pixels before sending it.
  return frame?.canvas === "landscape" ||
    (Number.isSafeInteger(frame?.width) && Number.isSafeInteger(frame?.height) && frame.width > frame.height * 1.01 + 1);
}

module.exports = { postVideoShareFilter, postVideoShareFrame, fetchShareSource, needsLandscapeShareTier };
