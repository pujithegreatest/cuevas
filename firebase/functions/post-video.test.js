const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const sharp = require("sharp");
const ffmpeg = require("ffmpeg-static");
const { preparePostVideo } = require("./post-video-upload");
const {
  postVideoShareFrame, postVideoShareFilter, postShareSource, fetchShareSource,
  needsLandscapeShareTier, validatePostGif, GIF_SHARE_INPUT_ARGS,
  postShareTimingArgs,
} = require("./post-video-share");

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
    "-map", "0:a?", ...postShareTimingArgs(false),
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

test("GIF sharing accepts original Wix attachments, not arbitrary hosts or other media formats", async () => {
  assert.equal(postShareSource("https://static.wixstatic.com/media/example_123~mv2.gif", true).hostname, "static.wixstatic.com");
  for (const uri of [
    "http://static.wixstatic.com/media/example.gif",
    "https://example.com/media/example.gif",
    "https://static.wixstatic.com/media/example.jpg",
    "https://static.wixstatic.com/media/example.gif/v1/fill/preview.jpg",
  ]) assert.throws(() => postShareSource(uri, true), /Unsupported/);
  const still = file("still.gif");
  await sharp({ create: { width: 64, height: 64, channels: 3, background: "#00bbff" } }).jpeg().toFile(still);
  await assert.rejects(validatePostGif(still), /not a GIF/);
});

test("video card exports keep 28 seconds even when the audio track is shorter", async () => {
  const frame = { x: 168, y: 670, width: 744, height: 744 };
  const overlay = file("timing-overlay.png");
  const { outWidth, outHeight } = postVideoShareFrame(frame);
  await sharp({ create: { width: outWidth, height: outHeight, channels: 4, background: "#00000000" } }).png().toFile(overlay);
  const source = file("thirty-seconds.mp4");
  ff("-f", "lavfi", "-i", "color=teal:s=120x120:r=24:d=30", "-f", "lavfi",
    "-i", "sine=frequency=440:duration=1", "-c:v", "libx264", "-c:a", "aac", source);
  const output = file("twenty-eight-seconds.mp4");
  ff("-i", source, "-i", overlay, "-filter_complex", postVideoShareFilter(frame),
    "-map", "[outv]", "-map", "0:a?", ...postShareTimingArgs(false),
    "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", output);
  const frames = ff("-i", output, "-map", "0:v", "-f", "framemd5", "-").toString().split("\n");
  const frameCount = frames.filter((line) => /^0,/.test(line)).length;
  assert.ok(frameCount >= 28 * 24 - 1 && frameCount <= 28 * 24, `expected 28s within one frame, got ${frameCount} frames`);
  assert.deepEqual(postShareTimingArgs(true), ["-t", "8", "-shortest"]);
});

test("animated GIF frames repeat inside both light and dark portrait Story cards", async () => {
  const gif = file("two-colors.gif");
  ff("-f", "lavfi", "-i", "color=red:s=160x90:r=2:d=1,drawbox=w=iw:h=ih:color=blue:t=fill:enable='gte(t,0.5)'",
    "-loop", "-1", gif);
  await validatePostGif(gif);
  for (const [theme, matteColor] of [["light", "#FBFFFE"], ["dark", "#132B34"]]) {
    const frame = { x: 168, y: 800, width: 744, height: 480, matteColor };
    const { left, top, w, h, outWidth, outHeight } = postVideoShareFrame(frame);
    const overlay = file(theme + ".png");
    await sharp({ create: { width: outWidth, height: outHeight, channels: 4, background: matteColor } })
      .composite([{ input: Buffer.alloc(w * h * 4, 255), raw: { width: w, height: h, channels: 4 }, left, top, blend: "dest-out" }])
      .png().toFile(overlay);
    const output = file(theme + ".mp4");
    ff(...GIF_SHARE_INPUT_ARGS, "-i", gif, "-i", overlay, "-filter_complex", postVideoShareFilter(frame, true),
      "-map", "[outv]", "-t", "2", "-c:v", "libx264", "-pix_fmt", "yuv420p", output);
    const offset = (x, y) => (y * outWidth + x) * 3;
    const mediaOffset = offset(left + w / 2, top + h / 2);
    let rgb;
    for (const [time, channel] of [["0.15", 0], ["0.65", 2], ["1.15", 0]]) {
      rgb = ff("-ss", time, "-i", output, "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-");
      assert.equal(rgb.length, outWidth * outHeight * 3);
      assert.ok(rgb[mediaOffset + channel] > 160, `${theme} ${time}: ${rgb.subarray(mediaOffset, mediaOffset + 3)}`);
    }
    const matteOffset = offset(left + w / 2, top + 4);
    const inRange = theme === "light" ? (value) => value > 225 : (value) => value < 70;
    assert.ok(inRange(rgb[offset(40, 40)]), "card color");
    assert.ok(inRange(rgb[matteOffset]), "letterbox color");
  }
});
