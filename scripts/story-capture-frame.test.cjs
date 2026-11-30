const test = require("node:test");
const assert = require("node:assert/strict");
const { portraitStorySize, storyHudFrame } = require("../src/utils/storyCaptureFrame.ts");

test("camera, editor and viewer can use the same portrait frame within different bounds", () => {
  for (const [width, height] of [[390, 844], [358, 506.4], [320, 440], [1024, 768]]) {
    const frame = portraitStorySize(width, height);
    assert.ok(frame.width <= width);
    assert.ok(frame.height <= height + 1e-6);
    assert.ok(Math.abs(frame.width / frame.height - 9 / 16) < 1e-8);
  }
});

test("captured HUDs preserve their phase across playback and export", () => {
  const clock = { startedAtMs: 1000, capturedAtMs: 1665 };
  for (const interval of [65, 250, 360, 430, 550]) {
    const live = storyHudFrame({ startedAtMs: 1000 }, interval, 1665);
    assert.equal(storyHudFrame(clock, interval, 9000), live);
    assert.equal(storyHudFrame(clock, interval, 30000), live);
  }
});
