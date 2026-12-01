const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const sharp = require("sharp");
const ffmpeg = require("ffmpeg-static");
const { preparePostVideo } = require("./post-video-upload");
const { postVideoShareFrame, postVideoShareFilter, fetchShareSource, needsLandscapeShareTier } = require("./post-video-share");

let dir;
const file = (name) => path.join(dir, name);
const ff = (...args) => execFileSync(ffmpeg, ["-v", "error", "-y", ...args], { maxBuffer: 4 * 1024 * 1024 });
before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "cuevas-video-test-")); });
after(() => fs.rmSync(dir, { recursive: true, force: true }));

test("landscape uploads require the extended tier, preserving 16:9 with compatible codecs", async () => {
  const source = file("wide.mp4");
  ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=24:d=1", "-c:v", "libx264", source);
  await assert.rejects(preparePostVideo(source, file("wide-rejected.mp4"), {}), /Landscape feed uploads/);
  const result = await preparePostVideo(source, file("wide-out.mp4"), { extended: true });
  assert.equal(result.aspect, 16 / 9);
  assert.equal(result.copy, true);
  const raw = ff("-i", file("wide-out.mp4"), "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-");
  assert.equal(raw.length, 640 * 360 * 3);
});

test("standard accounts can upload rotated portrait video and camera recordings are square", async () => {
  const source = file("natural.mp4"), portrait = file("portrait.mp4"), square = file("square.mp4");
  ff("-f", "lavfi", "-i", "testsrc2=s=640x360:r=24:d=1", "-c:v", "libx264", source);
  ff("-i", source, "-c", "copy", "-metadata:s:v:0", "rotate=90", portrait);
  const accepted = await preparePostVideo(portrait, file("portrait-out.mp4"), {});
  assert.equal(accepted.aspect, 9 / 16);
  assert.equal(ff("-i", file("portrait-out.mp4"), "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-").length, 360 * 640 * 3);
  const captured = await preparePostVideo(portrait, square, { camera: true });
  assert.equal(captured.aspect, 1);
  assert.equal(ff("-i", square, "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-").length, 360 ** 2 * 3);
});

test("share card keeps both edges of a landscape video in the portrait export", async () => {
  const frame = { x: 168, y: 800, width: 744, height: 419 };
  const { left, top, w, h } = postVideoShareFrame(frame);
  assert.equal(needsLandscapeShareTier(frame), true);
  assert.equal(needsLandscapeShareTier({ ...frame, height: frame.width }), false);
  assert.equal(needsLandscapeShareTier({ ...frame, width: 419, height: 744 }), false);
  assert.equal(needsLandscapeShareTier(), false);
  const png = file("overlay.png");
  await sharp({ create: { width: 720, height: 1280, channels: 4, background: "#123456" } })
    .composite([{ input: Buffer.alloc(w * h * 4, 255), raw: { width: w, height: h, channels: 4 }, left, top, blend: "dest-out" }])
    .png().toFile(png);
  const raw = ff("-f", "lavfi", "-i", "color=red:s=640x360:d=1,drawbox=x=320:y=0:w=320:h=360:color=blue:t=fill",
    "-i", png, "-filter_complex", postVideoShareFilter(frame), "-map", "[outv]",
    "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-");
  assert.equal(raw.length, 720 * 1280 * 3);
  const offset = (x, y) => (y * 720 + x) * 3;
  assert.ok(raw[offset(left + 12, top + h / 2)] > 200);
  assert.ok(raw[offset(left + w - 12, top + h / 2) + 2] > 200);
  assert.ok(raw[offset(40, 40)] < 80);
  assert.throws(() => postVideoShareFrame({ ...frame, x: -1 }), /Invalid share frame/);
  assert.match(postVideoShareFilter({ x: 384, y: 300, width: 1152, height: 648, canvas: "landscape" }), /pad=1280:720:/);
  assert.match(postVideoShareFilter({ x: 210, y: 300, width: 648, height: 648, canvas: "square" }), /pad=720:720:/);
  await assert.rejects(fetchShareSource("http://example.com/video/file.mp4", file("no")), /Unsupported/);
});
