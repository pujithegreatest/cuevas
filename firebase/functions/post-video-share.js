const { createWriteStream } = require("node:fs");
const { open } = require("node:fs/promises");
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

const GIF_SHARE_SECONDS = 8;
const VIDEO_SHARE_SECONDS = 28;
const SHARE_FPS = 24;
const GIF_SHARE_INPUT_ARGS = ["-ignore_loop", "1", "-f", "gif"];

function postShareTimingArgs(gif) {
  // Short audio should not cut the video short.
  return ["-t", String(gif ? GIF_SHARE_SECONDS : VIDEO_SHARE_SECONDS), ...(!gif ? ["-af", "apad"] : []), "-shortest"];
}

function postVideoShareFilter(frame, gif = false) {
  const { left, top, w, h, outWidth, outHeight } = postVideoShareFrame(frame);
  const matte = typeof frame.matteColor === "string" && /^#[0-9a-f]{6}$/i.test(frame.matteColor)
    ? "0x" + frame.matteColor.slice(1) : "0x081920";
  const fill = gif ? "black@0" : matte;
  const fit = Math.abs(w - h) <= 2
    ? `scale='ceil(max(${w},${h}*dar)/2)*2':'ceil(max(${h},${w}/dar)/2)*2',setsar=1,crop=${w}:${h}`
    : `scale='trunc(min(${w},${h}*dar)/2)*2':'trunc(min(${h},${w}/dar)/2)*2',setsar=1,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=${fill}`;
  const pad = `pad=${outWidth}:${outHeight}:${left}:${top}:color=${fill}`;
  // Repeat the scaled frames, not demuxer packets: packet looping truncates the final GIF frame's delay.
  const gifLoop = `loop=loop=-1:size=${GIF_SHARE_SECONDS * SHARE_FPS},setpts=N/(${SHARE_FPS}*TB)`;
  const media = gif
    ? `[0:v]fps=${SHARE_FPS},format=rgba,${fit},${gifLoop},${pad}[gif];color=c=${matte}:size=${outWidth}x${outHeight}:rate=${SHARE_FPS}[matte];[matte][gif]overlay=format=yuv420:shortest=1[video]`
    : `[0:v]fps=${SHARE_FPS},${fit},${pad}[video]`;
  return `${media};[video][1:v]overlay=0:0:format=yuv420,format=yuv420p[outv]`;
}

function postShareSource(input, gif = false) {
  const url = new URL(input);
  const storage = url.hostname === "firebasestorage.googleapis.com" &&
    /^\/v0\/b\/ecothot-social-media\.(?:firebasestorage\.app|appspot\.com)\/o\/post-videos%2f/i.test(url.pathname);
  const wix = url.hostname === "video.wixstatic.com" && url.pathname.startsWith("/video/");
  const wixGif = url.hostname === "static.wixstatic.com" && /^\/media\/[a-z0-9_~-]+\.gif$/i.test(url.pathname);
  if (url.protocol !== "https:" || url.port || url.username || url.password || !(gif ? wixGif : storage || wix)) {
    throw new Error("Unsupported post media source");
  }
  return url;
}

async function fetchShareSource(input, file, gif = false) {
  const url = postShareSource(input, gif);
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(25000) });
  if (!response.ok || !response.body) throw new Error("Source media is not ready");
  const maxBytes = (gif ? 16 : 120) * 1024 * 1024;
  let bytes = 0;
  await pipeline(Readable.fromWeb(response.body), new Transform({
    transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      callback(bytes > maxBytes ? new Error("Source media is too large") : null, chunk);
    },
  }), createWriteStream(file));
  return bytes;
}

async function validatePostGif(file) {
  const handle = await open(file, "r");
  try {
    const header = Buffer.alloc(10);
    const { bytesRead } = await handle.read(header);
    if (bytesRead !== header.length || !/^GIF8[79]a$/.test(header.toString("ascii", 0, 6))) {
      throw new Error("Source is not a GIF");
    }
    const width = header.readUInt16LE(6), height = header.readUInt16LE(8);
    if (!width || !height || width > 4096 || height > 4096 || width * height > 8_000_000) {
      throw new Error("GIF dimensions exceed the share limit");
    }
  } finally {
    await handle.close();
  }
}

function needsLandscapeShareTier(frame) {
  // Layout rounds the opening to whole pixels before sending it.
  return frame?.canvas === "landscape" ||
    (Number.isSafeInteger(frame?.width) && Number.isSafeInteger(frame?.height) && frame.width > frame.height * 1.01 + 1);
}

module.exports = { postVideoShareFilter, postVideoShareFrame, postShareSource, fetchShareSource, needsLandscapeShareTier, validatePostGif, GIF_SHARE_INPUT_ARGS, VIDEO_SHARE_SECONDS, postShareTimingArgs };
