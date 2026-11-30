export type StoryCaptureFrame = { startedAtMs: number; capturedAtMs: number; gradeBaked?: boolean };

export function portraitStorySize(maxWidth: number, maxHeight: number) {
  const width = Math.min(maxWidth, maxHeight * 9 / 16);
  return { width, height: width * 16 / 9 };
}

export function storyHudFrame(clock: { startedAtMs: number; capturedAtMs?: number }, intervalMs: number, now = Date.now()) {
  return Math.max(0, Math.floor(((clock.capturedAtMs ?? now) - clock.startedAtMs) / intervalMs));
}
