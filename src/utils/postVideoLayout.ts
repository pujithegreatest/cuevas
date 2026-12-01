type VideoSize = { width: number; height: number; orientation?: string };

export function postVideoAspect(size: VideoSize): number | undefined {
  const { width, height, orientation } = size;
  if (!(width > 0) || !(height > 0)) return;
  const ratio = width / height;
  const displayed = (orientation === "portrait" && ratio > 1) || (orientation === "landscape" && ratio < 1)
    ? 1 / ratio : ratio;
  return validAspect(displayed);
}

function validAspect(value: number): number | undefined {
  return Number.isFinite(value) && value >= 1 / 4 && value <= 4 ? value : undefined;
}

export function isLandscapePostVideo(aspect: number) {
  return aspect > 1.01;
}

export function isPostVideo(uri: string | undefined): boolean {
  return !!uri && (/\.(mp4|mov|m4v|avi|webm)(?:[?#]|$)|[&#]kind=video(?:&|$)|[&#]mime=video(?:%2[fF]|\/)/i.test(uri)
    || uri.includes("video.wixstatic.com/video/"));
}

// The fragment travels through the existing media URL fields and is never sent to the CDN.
export function postVideoAspectHint(uri: string | undefined) {
  const hash = uri?.split("#", 2)[1] || "";
  return validAspect(Number(new URLSearchParams(hash).get("cuevasAspect")));
}

export function withPostVideoAspect(uri: string, aspect: number | undefined) {
  if (!aspect || !validAspect(aspect)) return uri;
  const [base, hash] = uri.split("#", 2);
  const params = new URLSearchParams(hash);
  params.set("cuevasAspect", String(Number(aspect.toFixed(6))));
  return base + "#" + params.toString();
}

export type PostVideoShareFrame = { x: number; y: number; width: number; height: number; canvas?: "square" | "landscape"; matteColor?: string };

export function postVideoShareLayout(aspect: number, hasCaption: boolean, instagram = true) {
  const ratio = validAspect(aspect) ?? 1;
  const canvas: PostVideoShareFrame["canvas"] = instagram ? undefined : isLandscapePostVideo(ratio) ? "landscape" : ratio >= 0.99 ? "square" : undefined;
  const canvasW = canvas === "landscape" ? 1920 : 1080;
  const canvasH = canvas ? 1080 : 1920;
  const border = 8, header = hasCaption ? 192 : 132;
  const maxVideoHeight = canvas ? 650 : 1040;
  const videoWidth = Math.min(canvas === "landscape" ? 1152 : 744, Math.round(maxVideoHeight * ratio));
  const videoHeight = Math.round(videoWidth / ratio);
  const width = canvas ? videoWidth + 2 * border : 760;
  const x = Math.round((canvasW - width) / 2);
  const cardHeight = header + videoHeight + border;
  const y = Math.round((canvasH - cardHeight) / 2);
  const video: PostVideoShareFrame = {
    x: Math.round((canvasW - videoWidth) / 2), y: y + header, width: videoWidth, height: videoHeight, canvas,
  };
  return {
    canvasW, canvasH, card: { x, y, width, height: cardHeight }, border, header, video,
  };
}
