import * as FS from "expo-file-system/legacy";
import { captureRef } from "react-native-view-shot";
import type { View } from "react-native";

export function snapshotStoryPhoto(ref: React.RefObject<View | null>) {
  return captureRef(ref, {format:"jpg", quality:0.96, result:"tmpfile", handleGLSurfaceViewOnAndroid:true});
}
export function downloadStoryPhoto(_uri: string) { return false; }

const storyDir = () => FS.documentDirectory ? FS.documentDirectory + "cuevas-story-photos/" : null;
export async function preserveStoryPhoto(uri: string) {
  const dir = storyDir();
  if (!dir) throw new Error("Story storage unavailable");
  await FS.makeDirectoryAsync(dir, { intermediates: true });
  const dest = dir + Date.now() + "-" + Math.random().toString(36).slice(2) + ".jpg";
  await FS.copyAsync({ from: uri, to: dest });
  return dest;
}
export function releaseStoryPhoto(uri: string) {
  const dir = storyDir();
  if (dir && uri.startsWith(dir) && /^[\w-]+\.jpg$/.test(uri.slice(dir.length))) {
    void FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
