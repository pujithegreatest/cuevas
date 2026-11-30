import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import { cuevasAccountToken } from "../services/directMessages";
import { isLandscapePostVideo, withPostVideoAspect } from "./postVideoLayout";

export type PostVideoUpload = { aspect: number; durationMs: number; camera: boolean };
const endpoint = "https://us-central1-ecothot-social-media.cloudfunctions.net/postVideoUpload";
const MAX_BYTES = 24 * 1024 * 1024;

export async function tryUploadPostVideo(encoded: string, info: PostVideoUpload, email?: string) {
  const [uri, hash] = encoded.split("#", 2);
  const mime = new URLSearchParams(hash).get("mime") || "";
  const landscape = !info.camera && isLandscapePostVideo(info.aspect);
  const token = await cuevasAccountToken(email);
  if (landscape && !token) throw new Error("Sign in again to upload landscape video.");
  if (!token || info.durationMs > 60000 || !/^video\/(mp4|quicktime|x-m4v)$/.test(mime)) return null;

  const headers = { Authorization: "Bearer " + token, "Content-Type": "application/octet-stream",
    "X-Cuevas-Video-Frame": info.camera ? "square" : "original" };
  let response: { status: number; body: string };
  const started = Date.now();
  if (Platform.OS === "web") {
    const file = await (await fetch(uri)).blob();
    if (file.size > MAX_BYTES) return null;
    const r = await fetch(endpoint, { method: "POST", headers, body: file });
    response = { status: r.status, body: await r.text() };
  } else {
    const file = await FileSystem.getInfoAsync(uri);
    if (!file.exists || file.size > MAX_BYTES) return null;
    response = await FileSystem.uploadAsync(endpoint, uri, {
      httpMethod: "POST", uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT, headers,
    });
  }
  console.info("[postVideoUpload]", { status: response.status, elapsedMs: Date.now() - started });
  if (response.status === 413 || response.status === 404 || (!landscape && response.status === 401)) return null;
  const data = JSON.parse(response.body);
  if (response.status !== 200 || typeof data.url !== "string") {
    throw new Error(typeof data.error === "string" ? data.error : "Could not upload this video.");
  }
  return withPostVideoAspect(data.url, data.aspect);
}
