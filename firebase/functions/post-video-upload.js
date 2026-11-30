const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { onRequest } = require("firebase-functions/v2/https");
const ffmpeg = require("ffmpeg-static");

const MAX_BYTES = 24 * 1024 * 1024;
const EXTENDED_ACCOUNT = "b6fb6381-c26f-4ca8-92fd-b324d4f3d1cb";
const run = promisify(execFile);
const inputArgs = (file) => ["-hide_banner", "-nostdin", "-protocol_whitelist", "file,pipe", "-f", "mov", "-i", file];

class VideoError extends Error {}

function hasExtendedVideoTier(uid) {
  return uid === EXTENDED_ACCOUNT;
}

async function verifyVideoAccount(req) {
  const token = /^Bearer (\S+)$/.exec(req.get("Authorization") || "")?.[1];
  return token ? admin.auth().verifyIdToken(token, true).catch(() => null) : null;
}

function readVideoInfo(stderr) {
  const input = stderr.split("Output #0", 1)[0];
  const stream = input.match(/Video: (\w+)[^\r\n]*/);
  const dims = stream?.[0].match(/,\s*(\d{2,5})x(\d{2,5})(?:\s|,)/);
  const duration = input.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!dims || !duration) throw new VideoError("Could not read this video. Choose a valid MP4 or MOV.");
  const seconds = Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]);
  const rotation = Number(input.match(/rotation of (-?[\d.]+) degrees/)?.[1] ?? 0);
  const sar = stream[0].match(/SAR (\d+):(\d+)/);
  const width = Number(dims[1]), height = Number(dims[2]);
  const ratio = width / height * (sar ? Number(sar[1]) / Number(sar[2]) : 1);
  const aspect = Math.abs(rotation) % 180 > 45 && Math.abs(rotation) % 180 < 135 ? 1 / ratio : ratio;
  if (seconds <= 0 || !Number.isFinite(aspect) || aspect < 0.25 || aspect > 4 || Math.max(width, height) > 4096) {
    throw new VideoError("This video's dimensions or duration are not supported.");
  }
  return { aspect, seconds, canCopy: stream[1] === "h264" && /\byuv420p\b/.test(stream[0]), hasAac: /Audio: aac\b/.test(input) };
}

async function preparePostVideo(input, output, { camera, extended }) {
  const start = Date.now();
  let probe;
  try {
    probe = await run(ffmpeg, [...inputArgs(input), "-map", "0:V:0", "-t", "0", "-c", "copy", "-f", "null", "-"],
      { timeout: 8000, maxBuffer: 128 * 1024 });
  } catch {
    throw new VideoError("Could not read this video. Choose a valid MP4 or MOV.");
  }
  const info = readVideoInfo(probe.stderr);
  if (info.seconds > (extended ? 600 : 15) + 0.1) throw new VideoError("The video exceeds your posting time limit.");
  if (!camera && !extended && info.aspect > 1.01) throw new VideoError("Landscape feed uploads require the extended video tier.");
  const square = camera && Math.abs(info.aspect - 1) > 0.005;
  const copy = info.canCopy && !square;
  const filters = square
    ? "crop='2*floor(min(iw,ih)/2)':'2*floor(min(iw,ih)/2)',scale='min(720,iw)':'min(720,ih)',setsar=1"
    : "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2";
  await run(ffmpeg, [...inputArgs(input), "-map", "0:V:0", "-map", "0:a:0?", "-map_metadata", "-1",
    ...(copy ? ["-c:v", "copy"] : ["-vf", filters, "-c:v", "libx264", "-threads", "2", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p"]),
    ...(info.hasAac ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "96k"]),
    "-movflags", "+faststart", "-y", output], { timeout: 85000, maxBuffer: 512 * 1024 });
  return { aspect: camera ? 1 : info.aspect, copy, prepareMs: Date.now() - start };
}

const postVideoUpload = onRequest({ region: "us-central1", cors: true, timeoutSeconds: 120,
  memory: "1GiB", cpu: 2, concurrency: 1, maxInstances: 5 }, async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST required." });
  const claims = await verifyVideoAccount(req);
  if (!claims) return res.status(401).json({ error: "Sign in again to upload this video." });
  if (!Buffer.isBuffer(req.rawBody) || !req.rawBody.length || req.rawBody.length > MAX_BYTES) {
    return res.status(413).json({ error: "The fast upload limit is 24 MB." });
  }
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "cuevas-post-video-"));
    const input = path.join(dir, "input.mov"), output = path.join(dir, "output.mp4");
    await fs.writeFile(input, req.rawBody);
    const result = await preparePostVideo(input, output, {
      camera: req.get("X-Cuevas-Video-Frame") === "square", extended: hasExtendedVideoTier(claims.uid),
    });
    const bucket = admin.storage().bucket();
    const key = `post-videos/${crypto.randomUUID()}.mp4`, downloadToken = crypto.randomUUID();
    const start = Date.now();
    await bucket.upload(output, { destination: key, metadata: { contentType: "video/mp4",
      cacheControl: "public, max-age=86400", metadata: { firebaseStorageDownloadTokens: downloadToken } } });
    console.info("[postVideoUpload]", { bytes: req.rawBody.length, copy: result.copy, prepareMs: result.prepareMs, storageMs: Date.now() - start });
    const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(key)}?alt=media&token=${downloadToken}`;
    return res.status(200).json({ url, aspect: result.aspect });
  } catch (error) {
    if (error instanceof VideoError) return res.status(422).json({ error: error.message });
    console.error("[postVideoUpload] preparation failed", { code: error.code, killed: error.killed });
    return res.status(503).json({ error: "Could not prepare this video. Try again." });
  } finally {
    if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
});

module.exports = { postVideoUpload, preparePostVideo, readVideoInfo, hasExtendedVideoTier, verifyVideoAccount };
