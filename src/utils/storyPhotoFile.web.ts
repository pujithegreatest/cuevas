export async function preserveStoryPhoto(uri: string) { return uri; }
export function releaseStoryPhoto(_uri: string) {}
import html2canvas from "html2canvas";
import type { View } from "react-native";
export async function snapshotStoryPhoto(ref: React.RefObject<View | null>) {
  const element = ref.current as unknown as HTMLElement;
  if (!element) throw new Error("Missing photo canvas");
  const canvas = await html2canvas(element, { backgroundColor:"#000",useCORS:true,logging:false });
  return canvas.toDataURL("image/jpeg",0.96);
}
export function downloadStoryPhoto(uri: string) {
  const a=document.createElement("a"); a.href=uri; a.download="cuevas-story.jpg"; a.click(); return true;
}
