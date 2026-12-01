import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import manifest from "../../firebase/functions/story-art/manifest.json";
import { VIDEO_ART } from "../utils/storyVideoArtSources";
import type { StoryFilter } from "../types/story";

export default function VideoStoryArt({filter, live, width, height, positionMs, tint}: {
  filter: StoryFilter; live: boolean; width: number; height: number; positionMs?: number; tint: string | null;
}) {
  const baseKey = ((live ? "live-" : "static-") + filter) as keyof typeof manifest;
  const compactKey = ("v2-" + baseKey) as keyof typeof manifest;
  const key = Object.hasOwn(manifest, compactKey) ? compactKey : baseKey;
  const grid = manifest[key]?.grid ?? 1;
  const [idleMs, setIdleMs] = useState(0);
  const timed = positionMs !== undefined;
  useEffect(() => {
    if (timed || grid === 1) return;
    const start = Date.now();
    setIdleMs(0);
    const timer = setInterval(() => setIdleMs(Date.now() - start), 125);
    return () => clearInterval(timer);
  }, [timed, grid, key]);
  if (!VIDEO_ART[key]) return null;
  const frame = Math.floor(Math.max(0, positionMs ?? idleMs) / 125) % (grid * grid);
  return <View pointerEvents="none" style={{position:"absolute",left:0,top:0,width,height,overflow:"hidden",backgroundColor:tint ?? "transparent"}}>
    <Image source={VIDEO_ART[key]} contentFit="fill" transition={0} allowDownscaling={false}
      style={{position:"absolute",width:width*grid,height:height*grid,left:-(frame%grid)*width,top:-Math.floor(frame/grid)*height}} />
  </View>;
}
