import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Video, ResizeMode, AVPlaybackStatus } from "expo-av";
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import StoryFilteredImage from "./StoryFilteredImage";
import { StoryFilter } from "../types/story";
import { usePhotoFilterConfig } from "../state/photoFilterConfig";
import { photoFilterMatrix } from "../utils/photoFilterMatrix";
import { storyHudFrame } from "../utils/storyCaptureFrame";
import type { StoryCaptureFrame } from "../utils/storyCaptureFrame";
import LiveCameraMotion from "./LiveCameraMotion";
import VideoStoryArt from "./VideoStoryArt";
import type { MotionPreset } from "./LiveCameraMotion";

type HudClock = { startedAtMs: number; capturedAtMs?: number };
export const HudClockContext = createContext<HudClock | undefined>(undefined);

interface StoryFilterCanvasProps {
  uri: string;
  filter: StoryFilter;
  width: number;
  height: number;
  contentFit?: "cover" | "contain";
  mediaType?: "image" | "video";
  videoShouldPlay?: boolean;
  videoLooping?: boolean;
  videoMuted?: boolean;
  videoStartMs?: number;
  videoEndMs?: number;
  onVideoLoad?: (durationMs: number) => void;
  onVideoTrimComplete?: () => void;
  heatwaveAnimated?: boolean;
  effectMode?: "static" | "live";
  captureFrame?: StoryCaptureFrame;
  onPhotoReady?: (uri: string) => void;
}

const HUD_SCALE = 0.44;

function CompactHudArtwork({ width, height, children }: React.PropsWithChildren<{ width: number; height: number }>) {
  return (
    <View pointerEvents="none" style={{
      position: "absolute", width, height,
      left: width * ((1 - HUD_SCALE) / 2 - 0.04),
      top: height * 0.29,
      transform: [{ scale: HUD_SCALE }],
    }}>
      {children}
    </View>
  );
}

function CompactHudSvg({ width, height, children }: React.PropsWithChildren<{ width: number; height: number }>) {
  return (
    <CompactHudArtwork width={width} height={height}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        {children}
      </Svg>
    </CompactHudArtwork>
  );
}

const FILTER_HUD_TITLES: Partial<Record<StoryFilter, [string, string]>> = {
  heatwave: ["Heatwave", "#ffe0a6"],
  hologram: ["Holo ID", "#8efcff"],
  glitch: ["Signal", "#fca8ee"],
  matrix: ["Code ID", "#a6ff8b"],
  scanner: ["Sweep", "#7effdc"],
  xray: ["Bone", "#dbf6ff"],
  infrared: ["IR Lock", "#ffb6a6"],
  neon: ["Circuit", "#82f5ff"],
  vaporwave: ["Synth", "#ffc0ff"],
  thermal: ["Heatmap", "#ffca68"],
  predator: ["Tracker", "#ffaf9c"],
  chrome: ["LiDAR", "#dbeafe"],
  radioactive: ["Rad", "#d9f98b"],
  void: ["Gravity", "#c5baff"],
};

function FilterHudTitle({ filter, width, height }: { filter: StoryFilter; width: number; height: number }) {
  const title = FILTER_HUD_TITLES[filter];
  if (!title || height < 96 || width < 96) return null;
  const [label, accent] = title;
  return (
    <View pointerEvents="none" style={[styles.hudTitle, {
      right: Math.max(6, width * 0.04),
      bottom: Math.max(6, height * 0.0375),
      borderColor: `${accent}66`,
    }]}>
      <Text allowFontScaling={false} style={[styles.hudTitleText, { color: accent }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

// 4x5 ColorMatrix tables per filter
const MATRICES: Record<StoryFilter, number[] | null> = {
  none: null,

  heatwave: [
    0.35, 0.1, 1.35, 0, -0.04,
    0.58, 0.18, 0.64, 0, -0.02,
    1.25, -0.12, 0.22, 0, 0.02,
    0, 0, 0, 1, 0,
  ],

  hologram: [
    0.2, 0.4, 0.5, 0, 0,
    0.1, 1.1, 0.5, 0, 0.02,
    0.2, 0.45, 1.3, 0, 0.04,
    0, 0, 0, 1, 0,
  ],

  vaporwave: [
    1.2, 0.1, 0.5, 0, 0.04,
    0.2, 0.7, 0.4, 0, 0,
    0.6, 0.2, 1.1, 0, 0.04,
    0, 0, 0, 1, 0,
  ],

  infrared: [
    1.5, 0.6, 0.2, 0, -0.1,
    0.0, 1.2, 0.4, 0, -0.15,
    0.8, 0.2, 0.0, 0, 0.05,
    0, 0, 0, 1, 0,
  ],

  matrix: [
    0.0, 0.4, 0.0, 0, 0,
    0.1, 1.4, 0.2, 0, 0.04,
    0.0, 0.3, 0.0, 0, 0,
    0, 0, 0, 1, 0,
  ],

  void: [
    0.9, 0.9, 0.9, 0, -0.35,
    0.9, 0.9, 0.9, 0, -0.35,
    0.95, 0.95, 0.95, 0, -0.3,
    0, 0, 0, 1, 0,
  ],

  glitch: [
    1.05, 0.0, 0.0, 0, 0,
    0.0, 1.05, 0.0, 0, 0,
    0.0, 0.0, 1.1, 0, 0,
    0, 0, 0, 1, 0,
  ],

  noir: [
    0.5, 0.5, 0.5, 0, -0.1,
    0.5, 0.5, 0.5, 0, -0.1,
    0.5, 0.5, 0.5, 0, -0.1,
    0, 0, 0, 1, 0,
  ],

  sepia: [
    0.393, 0.769, 0.189, 0, 0,
    0.349, 0.686, 0.168, 0, 0,
    0.272, 0.534, 0.131, 0, 0,
    0, 0, 0, 1, 0,
  ],

  acid: [
    0.6, 1.0, 0.0, 0, 0,
    0.2, 1.4, 0.2, 0, 0.04,
    0.0, 0.6, 0.1, 0, 0,
    0, 0, 0, 1, 0,
  ],

  arctic: [
    0.6, 0.2, 0.4, 0, 0.1,
    0.2, 0.9, 0.6, 0, 0.12,
    0.4, 0.6, 1.4, 0, 0.18,
    0, 0, 0, 1, 0,
  ],

  dream: [
    1.0, 0.2, 0.1, 0, 0.12,
    0.1, 0.95, 0.25, 0, 0.12,
    0.2, 0.2, 1.0, 0, 0.18,
    0, 0, 0, 1, 0,
  ],

  neon: [
    1.6, 0.0, 0.4, 0, 0,
    0.0, 1.1, 0.3, 0, 0,
    0.6, 0.0, 1.6, 0, 0.05,
    0, 0, 0, 1, 0,
  ],

  xray: [
    -1, 0, 0, 0, 1,
    0, -1, 0, 0, 1,
    0, 0, -1, 0, 1,
    0, 0, 0, 1, 0,
  ],

  thermal: [
    1.8, 0.4, 0.0, 0, -0.15,
    0.0, 0.6, 1.0, 0, -0.05,
    1.4, 0.0, 0.5, 0, -0.1,
    0, 0, 0, 1, 0,
  ],

  predator: [
    0.0, 1.2, 0.0, 0, 0.1,
    1.6, 0.0, 0.0, 0, -0.05,
    0.0, 0.0, 0.4, 0, -0.05,
    0, 0, 0, 1, 0,
  ],

  scanner: [
    0.0, 0.3, 0.6, 0, 0,
    0.1, 1.3, 1.1, 0, 0.05,
    0.0, 1.0, 0.4, 0, 0,
    0, 0, 0, 1, 0,
  ],

  chrome: [
    0.6, 0.7, 0.7, 0, 0.05,
    0.6, 0.7, 0.7, 0, 0.05,
    0.7, 0.8, 0.9, 0, 0.08,
    0, 0, 0, 1, 0,
  ],

  radioactive: [
    0.4, 1.4, 0.2, 0, 0.04,
    0.6, 1.2, 0.0, 0, 0,
    0.0, 0.3, 0.1, 0, 0,
    0, 0, 0, 1, 0,
  ],
};

export function useStoryPhotoGrade(filter: StoryFilter) {
  const override = usePhotoFilterConfig(s => s.filters[filter]);
  return useMemo(() => photoFilterMatrix(MATRICES[filter], override), [filter, override]);
}

function ScanlineOverlay({ height, step = 3, opacity = 0.18 }: {
  width: number;
  height: number;
  step?: number;
  opacity?: number;
}) {
  const lines: React.ReactElement[] = [];
  for (let y = 0; y < height; y += step) {
    lines.push(
      <View
        key={y}
        style={{
          position: "absolute",
          top: y,
          left: 0,
          right: 0,
          height: 1,
          backgroundColor: "#000",
          opacity,
        }}
      />
    );
  }
  return <>{lines}</>;
}

// Color-tint overlays approximate the look of each filter when applied to video,
// since Skia color matrix only runs on the still-image branch.
export const VIDEO_TINTS: Record<StoryFilter, string | null> = {
  none: null,
  heatwave: "rgba(13,0,140,0.26)",
  hologram: "rgba(0,230,208,0.35)",
  vaporwave: "rgba(255,0,200,0.18)",
  infrared: "rgba(200,0,80,0.28)",
  matrix: "rgba(0,200,0,0.22)",
  void: "rgba(0,0,0,0.4)",
  glitch: "rgba(0,220,255,0.18)",
  noir: "rgba(0,0,0,0.35)",
  sepia: "rgba(112,66,20,0.4)",
  acid: "rgba(150,255,0,0.28)",
  arctic: "rgba(60,160,255,0.32)",
  dream: "rgba(255,180,230,0.28)",
  neon: "rgba(255,0,180,0.28)",
  xray: "rgba(255,255,255,0.5)",
  thermal: "rgba(255,80,0,0.35)",
  predator: "rgba(180,0,30,0.32)",
  scanner: "rgba(0,220,180,0.28)",
  chrome: "rgba(180,200,220,0.3)",
  radioactive: "rgba(120,255,0,0.32)",
};

function LivePreviewColorLayer({
  filter,
  width,
  height,
}: {
  filter: StoryFilter;
  width: number;
  height: number;
}) {
  switch (filter) {
    case "scanner":
      return (
        <>
          <LinearGradient
            colors={["rgba(0,255,200,0.44)", "rgba(0,80,140,0.22)", "rgba(0,10,12,0.32)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "vaporwave":
      return (
        <LinearGradient
          colors={["rgba(255,0,220,0.35)", "rgba(0,220,255,0.18)", "rgba(26,0,80,0.26)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      );
    case "chrome":
      return (
        <>
          <LinearGradient
            colors={["rgba(255,255,255,0.28)", "rgba(190,210,255,0.18)", "rgba(0,12,36,0.28)"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(215,230,255,0.16)" }]} />
        </>
      );
    case "xray":
      return (
        <LinearGradient
          colors={["rgba(245,255,255,0.36)", "rgba(180,210,255,0.18)", "rgba(0,14,42,0.2)"]}
          style={StyleSheet.absoluteFill}
        />
      );
    case "matrix":
      return (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,255,90,0.34)" }]} />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "infrared":
      return (
        <LinearGradient
          colors={["rgba(255,35,92,0.32)", "rgba(255,180,0,0.2)", "rgba(42,0,70,0.3)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      );
    case "thermal":
      return (
        <LinearGradient
          colors={["rgba(255,90,0,0.3)", "rgba(255,232,60,0.18)", "rgba(0,110,255,0.18)"]}
          style={StyleSheet.absoluteFill}
        />
      );
    case "predator":
      return (
        <LinearGradient
          colors={["rgba(255,75,38,0.26)", "rgba(0,0,0,0.16)", "rgba(80,0,0,0.28)"]}
          style={StyleSheet.absoluteFill}
        />
      );
    case "neon":
      return (
        <LinearGradient
          colors={["rgba(0,245,255,0.24)", "rgba(255,57,216,0.22)", "rgba(0,0,0,0.2)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      );
    case "glitch":
      return (
        <>
          <View style={[StyleSheet.absoluteFill, { left: -4, right: 4, backgroundColor: "rgba(255,0,60,0.24)" }]} />
          <View style={[StyleSheet.absoluteFill, { left: 4, right: -4, backgroundColor: "rgba(0,220,255,0.22)" }]} />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "radioactive":
      return (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(120,255,0,0.34)" }]} />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "void":
      return (
        <LinearGradient
          colors={["rgba(0,0,0,0.48)", "rgba(92,55,170,0.2)", "rgba(0,0,0,0.42)"]}
          style={StyleSheet.absoluteFill}
        />
      );
    default: {
      const liveTint = VIDEO_TINTS[filter];
      if (!liveTint) return null;
      return (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: liveTint },
          ]}
          pointerEvents="none"
        />
      );
    }
  }
}

function HeatwaveGrid({ width, height }: { width: number; height: number }) {
  const lines: React.ReactElement[] = [];
  const verticalStep = Math.max(18, Math.round(width / 18));
  const horizontalStep = Math.max(18, Math.round(height / 28));
  for (let x = 0; x <= width; x += verticalStep) {
    lines.push(
      <View
        key={`v-${x}`}
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: x,
          width: 1,
          backgroundColor: "rgba(0,255,255,0.055)",
        }}
      />
    );
  }
  for (let y = 0; y <= height; y += horizontalStep) {
    lines.push(
      <View
        key={`h-${y}`}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: y,
          height: 1,
          backgroundColor: "rgba(255,255,255,0.045)",
        }}
      />
    );
  }
  return <>{lines}</>;
}



function HeatwaveThermalMap({ width, height, tick, animated = true }: { width: number; height: number; tick: number; animated?: boolean }) {
  const phase = animated ? tick : 8;
  const drift = Math.sin(phase * 0.32) * width * 0.018;
  const scanY = height * (0.18 + ((phase % 24) / 24) * 0.62);
  const bands = Array.from({ length: 9 }).map((_, index) => {
    const y = height * (0.08 + index * 0.105) + Math.sin(phase * 0.2 + index) * 8;
    const warm = index % 3 === 1;
    return { y, warm };
  });

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgLinearGradient id="heatBase" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#2d006e" stopOpacity="0.62" />
          <Stop offset="0.28" stopColor="#2636ff" stopOpacity="0.46" />
          <Stop offset="0.56" stopColor="#00a7ff" stopOpacity="0.34" />
          <Stop offset="0.76" stopColor="#ff4c00" stopOpacity="0.26" />
          <Stop offset="1" stopColor="#fff1b0" stopOpacity="0.20" />
        </SvgLinearGradient>
        <SvgLinearGradient id="thermalBand" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#1437ff" stopOpacity="0.08" />
          <Stop offset="0.24" stopColor="#006dff" stopOpacity="0.18" />
          <Stop offset="0.5" stopColor="#19ffd5" stopOpacity="0.16" />
          <Stop offset="0.72" stopColor="#ffdb35" stopOpacity="0.14" />
          <Stop offset="1" stopColor="#ff3b00" stopOpacity="0.12" />
        </SvgLinearGradient>
        <SvgLinearGradient id="warmEdge" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#fff6c7" stopOpacity="0.22" />
          <Stop offset="0.45" stopColor="#ff6f00" stopOpacity="0.18" />
          <Stop offset="1" stopColor="#00e5ff" stopOpacity="0.12" />
        </SvgLinearGradient>
      </Defs>
      <Rect x="0" y="0" width={width} height={height} fill="url(#heatBase)" />
      {bands.map((band, index) => (
        <Path
          key={`heat-band-${index}`}
          d={`M ${-width * 0.1} ${band.y} C ${width * 0.18 + drift} ${band.y - 42}, ${width * 0.48 - drift} ${band.y + 46}, ${width * 1.1} ${band.y - 24} L ${width * 1.1} ${band.y + 62} C ${width * 0.62} ${band.y + 90}, ${width * 0.32} ${band.y + 26}, ${-width * 0.1} ${band.y + 82} Z`}
          fill={band.warm ? "url(#warmEdge)" : "url(#thermalBand)"}
          opacity={band.warm ? 0.55 : 0.42}
        />
      ))}
      <Rect x="0" y={scanY} width={width} height="2" fill="#caffff" opacity="0.18" />
      <Path
        d={`M ${width * 0.02} ${height * 0.86} C ${width * 0.22} ${height * 0.76}, ${width * 0.44} ${height * 0.85}, ${width * 0.62} ${height * 0.72} L ${width} ${height * 0.78} L ${width} ${height} L 0 ${height} Z`}
        fill="#002fff"
        opacity="0.18"
      />
    </Svg>
  );
}

function HeatwaveThermoGun({
  width,
  height,
  centerX,
  centerY,
  tick,
}: {
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  tick: number;
}) {
  const phase = (tick % 18) / 18;
  const arcOpacity = 0.35 + Math.sin(tick * 0.8) * 0.12;

  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path
        d={`M ${centerX - width * 0.5} ${centerY + height * 0.24} C ${centerX - width * 0.26} ${centerY - height * 0.28}, ${centerX + width * 0.26} ${centerY - height * 0.28}, ${centerX + width * 0.5} ${centerY + height * 0.24}`}
        stroke="#00c8ff"
        strokeWidth="5"
        strokeOpacity={arcOpacity}
        fill="none"
      />
      <Path
        d={`M ${centerX - width * 0.37} ${centerY + height * 0.18} C ${centerX - width * 0.18} ${centerY - height * 0.14}, ${centerX + width * 0.18} ${centerY - height * 0.14}, ${centerX + width * 0.37} ${centerY + height * 0.18}`}
        stroke="#2ef0ff"
        strokeWidth="4"
        strokeOpacity="0.28"
        fill="none"
      />
      <Path
        d={`M ${centerX - width * 0.23} ${centerY + height * 0.1} C ${centerX - width * 0.1} ${centerY - height * 0.04}, ${centerX + width * 0.1} ${centerY - height * 0.04}, ${centerX + width * 0.23} ${centerY + height * 0.1}`}
        stroke="#82faff"
        strokeWidth="2.5"
        strokeOpacity="0.32"
        fill="none"
      />
      <Rect
        x={centerX - width * 0.16}
        y={centerY - height * 0.17}
        width={width * 0.32}
        height={height * 0.2}
        stroke="#8afcff"
        strokeWidth="1.6"
        strokeOpacity="0.72"
        strokeDasharray="6 5"
        fill="rgba(0,255,255,0.025)"
      />
      <Rect
        x={centerX - width * 0.26}
        y={centerY - height * 0.01}
        width={width * 0.52}
        height={height * 0.3}
        stroke="#00d8ff"
        strokeWidth="1.2"
        strokeOpacity="0.44"
        strokeDasharray="8 7"
        fill="rgba(0,110,255,0.025)"
      />
      <Path
        d={`M ${width * 0.08} ${centerY + height * 0.23} L ${centerX - width * 0.08} ${centerY + height * 0.02} L ${centerX - width * 0.02} ${centerY - height * 0.02}`}
        stroke="#00eaff"
        strokeWidth="2.2"
        strokeOpacity="0.78"
        fill="none"
      />
      <Path
        d={`M ${width * 0.07} ${centerY + height * 0.23} L ${width * 0.14} ${centerY + height * 0.29} L ${width * 0.2} ${centerY + height * 0.2}`}
        stroke="#d9ffff"
        strokeWidth="2"
        strokeOpacity="0.72"
        fill="none"
      />
      <Rect
        x={centerX - 11 - phase * 14}
        y={centerY - 11 - phase * 14}
        width={22 + phase * 28}
        height={22 + phase * 28}
        stroke="#8afcff"
        strokeWidth="1.4"
        strokeOpacity={0.62 - phase * 0.36}
        fill="none"
      />
      <Path d={`M ${centerX - 24} ${centerY} L ${centerX + 24} ${centerY} M ${centerX} ${centerY - 24} L ${centerX} ${centerY + 24}`} stroke="#aaffff" strokeWidth="1.5" strokeOpacity="0.86" />
    </Svg>
  );
}

function HeatwaveHud({ width, height, animated = true }: { width: number; height: number; animated?: boolean }) {
  const clock = useContext(HudClockContext);
  const tick = useHudTick(animated, 550);
  const centerX = width * (0.5 + Math.sin(tick * 0.31) * 0.045);
  const centerY = height * (0.41 + Math.cos(tick * 0.24) * 0.03);

  return (
    <>
      <HeatwaveThermalMap width={width} height={height} tick={tick} animated={animated || clock?.capturedAtMs !== undefined} />
      <HeatwaveGrid width={width} height={height} />
      <ScanlineOverlay width={width} height={height} />
      {width >= 96 && height >= 96 && (
        <CompactHudArtwork width={width} height={height}>
          <HeatwaveThermoGun width={width} height={height} centerX={centerX} centerY={centerY} tick={tick} />
        </CompactHudArtwork>
      )}
      <FilterHudTitle filter="heatwave" width={width} height={height} />
    </>
  );
}

function useHudTick(enabled = true, intervalMs = 500) {
  const clock = useContext(HudClockContext);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!enabled || clock?.capturedAtMs !== undefined) return;
    if (clock) setTick(storyHudFrame(clock, intervalMs));
    const id = setInterval(() => setTick((value) => clock ? storyHudFrame(clock, intervalMs) : value + 1), intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs, clock]);
  return clock?.capturedAtMs !== undefined ? storyHudFrame(clock, intervalMs) : tick;
}

const MOTION_PRESETS: ReadonlySet<StoryFilter> = new Set(["hologram", "glitch", "xray", "infrared", "thermal", "radioactive"]);

function AnimatedCameraPreset({ preset, width, height }: { preset: MotionPreset; width: number; height: number }) {
  const tick = useHudTick(true, 65);
  return (
    <CompactHudArtwork width={width} height={height}>
      <LiveCameraMotion preset={preset} width={width} height={height} tick={tick} />
    </CompactHudArtwork>
  );
}

function FaceRecognitionHud({
  width,
  height,
  accent = "#00ffc8",
}: {
  width: number;
  height: number;
  accent?: string;
}) {
  const tick = useHudTick(true, 430);
  const faceW = width * 0.48;
  const faceH = height * 0.28;
  const faceX = width * 0.5 - faceW / 2 + Math.sin(tick * 0.55) * 5;
  const faceY = height * 0.25 + Math.cos(tick * 0.38) * 4;
  const scanY = faceY + (((tick % 12) + 1) / 13) * faceH;
  const dot = [
    [0.31, 0.34],
    [0.44, 0.32],
    [0.56, 0.32],
    [0.69, 0.34],
    [0.5, 0.47],
    [0.38, 0.62],
    [0.5, 0.68],
    [0.62, 0.62],
  ];

  return (
    <>
      <LinearGradient
        colors={["rgba(0,0,0,0.06)", `${accent}16`, "rgba(0,0,0,0.18)"]}
        style={StyleSheet.absoluteFill}
      />
      <CompactHudSvg width={width} height={height}>
        <Rect
          x={faceX}
          y={faceY}
          width={faceW}
          height={faceH}
          rx={18}
          stroke={accent}
          strokeWidth={2}
          strokeOpacity={0.78}
          strokeDasharray="12 8"
          fill="rgba(0,0,0,0.02)"
        />
        <Rect
          x={faceX + faceW * 0.09}
          y={faceY + faceH * 0.17}
          width={faceW * 0.82}
          height={faceH * 0.66}
          rx={14}
          stroke="#e9ffff"
          strokeWidth={1}
          strokeOpacity={0.34}
          fill="none"
        />
        <Line x1={faceX - 18} y1={scanY} x2={faceX + faceW + 18} y2={scanY} stroke={accent} strokeWidth={3} strokeOpacity={0.7} />
        <Line x1={faceX + faceW * 0.5} y1={faceY - 18} x2={faceX + faceW * 0.5} y2={faceY + faceH + 18} stroke={accent} strokeWidth={1} strokeOpacity={0.35} />
        <Line x1={faceX - 12} y1={faceY + faceH * 0.5} x2={faceX + faceW + 12} y2={faceY + faceH * 0.5} stroke={accent} strokeWidth={1} strokeOpacity={0.35} />
        {dot.map(([x, y], index) => (
          <Circle
            key={`face-dot-${index}`}
            cx={faceX + faceW * x}
            cy={faceY + faceH * y}
            r={index === 4 ? 4 : 3}
            fill={accent}
            opacity={index === tick % dot.length ? 0.95 : 0.55}
          />
        ))}
        <Path
          d={`M ${faceX + faceW * 0.34} ${faceY + faceH * 0.71} C ${faceX + faceW * 0.43} ${faceY + faceH * 0.82}, ${faceX + faceW * 0.57} ${faceY + faceH * 0.82}, ${faceX + faceW * 0.66} ${faceY + faceH * 0.71}`}
          stroke={accent}
          strokeWidth={2}
          strokeOpacity={0.72}
          fill="none"
        />
      </CompactHudSvg>
    </>
  );
}

function NeonCircuitHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 360);
  const accent = "#00f5ff";
  const pink = "#ff39d8";
  const nodes = [
    [0.15, 0.26],
    [0.32, 0.2],
    [0.5, 0.31],
    [0.69, 0.22],
    [0.84, 0.34],
    [0.7, 0.55],
    [0.48, 0.62],
    [0.28, 0.52],
  ];
  return (
    <>
      <LinearGradient
        colors={["rgba(0,245,255,0.1)", "rgba(255,57,216,0.13)", "rgba(0,0,0,0.18)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <CompactHudSvg width={width} height={height}>
        {nodes.map((node, index) => {
          const next = nodes[(index + 1) % nodes.length];
          return (
            <Line
              key={`neon-line-${index}`}
              x1={width * node[0]}
              y1={height * node[1]}
              x2={width * next[0]}
              y2={height * next[1]}
              stroke={index % 2 ? pink : accent}
              strokeWidth={2}
              strokeOpacity={0.42}
            />
          );
        })}
        {nodes.map((node, index) => (
          <Circle
            key={`neon-node-${index}`}
            cx={width * node[0]}
            cy={height * node[1]}
            r={index === tick % nodes.length ? 8 : 4}
            fill={index % 2 ? pink : accent}
            opacity={index === tick % nodes.length ? 0.8 : 0.5}
          />
        ))}
        <Circle cx={width * 0.5} cy={height * 0.42} r={width * 0.18} stroke={accent} strokeWidth={2} strokeOpacity={0.45} fill="none" />
        <Circle cx={width * 0.5} cy={height * 0.42} r={width * 0.1} stroke={pink} strokeWidth={2} strokeOpacity={0.55} fill="none" />
        <Line x1={width * 0.36} y1={height * 0.42} x2={width * 0.64} y2={height * 0.42} stroke="#e9ffff" strokeWidth={1} strokeOpacity={0.42} />
        <Line x1={width * 0.5} y1={height * 0.3} x2={width * 0.5} y2={height * 0.54} stroke="#e9ffff" strokeWidth={1} strokeOpacity={0.42} />
      </CompactHudSvg>
    </>
  );
}

function SynthLawHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 480);
  const accent = "#ff4dff";
  return (
    <>
      <LinearGradient
        colors={["rgba(255,77,255,0.14)", "rgba(0,234,255,0.12)", "rgba(20,0,48,0.24)"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <CompactHudSvg width={width} height={height}>
        <Path
          d={`M ${width * 0.08} ${height * 0.61} L ${width * 0.27} ${height * 0.39} L ${width * 0.48} ${height * 0.58} L ${width * 0.72} ${height * 0.35} L ${width * 0.92} ${height * 0.57}`}
          stroke="#00eaff"
          strokeWidth={2}
          strokeOpacity={0.6}
          fill="none"
        />
        {Array.from({ length: 7 }).map((_, index) => (
          <Line
            key={`synth-horizon-${index}`}
            x1={width * (0.04 + index * 0.15)}
            y1={height * 0.74}
            x2={width * (0.22 + index * 0.09)}
            y2={height * 0.52}
            stroke={accent}
            strokeWidth={1}
            strokeOpacity={0.24}
          />
        ))}
        {Array.from({ length: 4 }).map((_, index) => (
          <Rect
            key={`synth-card-${index}`}
            x={width * (0.18 + index * 0.16)}
            y={height * (0.22 + Math.sin(tick * 0.4 + index) * 0.015)}
            width={width * 0.12}
            height={height * 0.08}
            rx={8}
            stroke={index % 2 ? "#00eaff" : accent}
            strokeWidth={1.5}
            strokeOpacity={0.58}
            fill="rgba(0,0,0,0.12)"
          />
        ))}
      </CompactHudSvg>
    </>
  );
}

function MatrixIdentityHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 360);
  const accent = "#58ff39";
  return (
    <>
      <LinearGradient colors={["rgba(0,80,0,0.16)", "rgba(0,0,0,0.18)"]} style={StyleSheet.absoluteFill} />
      <CompactHudSvg width={width} height={height}>
        {Array.from({ length: 8 }).map((_, index) => (
          <SvgText
            key={`matrix-code-${index}`}
            x={width * (0.08 + index * 0.11)}
            y={height * (0.16 + ((tick + index * 3) % 15) * 0.035)}
            fill={accent}
            fontSize="9"
            fontWeight="900"
            opacity={0.28 + (index % 3) * 0.12}
          >
            {index % 2 ? "01 10 11" : "ID 74 A9"}
          </SvgText>
        ))}
        <Rect x={width * 0.24} y={height * 0.24} width={width * 0.52} height={height * 0.34} rx={16} stroke={accent} strokeWidth={2} strokeOpacity={0.62} fill="rgba(0,40,0,0.06)" />
        <Line x1={width * 0.24} y1={height * 0.41} x2={width * 0.76} y2={height * 0.41} stroke={accent} strokeWidth={1} strokeOpacity={0.5} />
        <Line x1={width * 0.5} y1={height * 0.24} x2={width * 0.5} y2={height * 0.58} stroke={accent} strokeWidth={1} strokeOpacity={0.5} />
      </CompactHudSvg>
    </>
  );
}

function ScannerGateHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 420);
  const accent = "#00ffc8";
  const gateY = height * (0.2 + ((tick % 14) / 14) * 0.42);
  return (
    <>
      <LinearGradient colors={["rgba(0,255,200,0.12)", "rgba(0,80,140,0.18)"]} style={StyleSheet.absoluteFill} />
      <CompactHudSvg width={width} height={height}>
        <Rect x={width * 0.13} y={height * 0.17} width={width * 0.74} height={height * 0.5} rx={12} stroke={accent} strokeWidth={1.6} strokeOpacity={0.48} fill="none" />
        <Rect x={width * 0.18} y={gateY} width={width * 0.64} height={24} fill={accent} opacity={0.12} />
        <Line x1={width * 0.13} y1={gateY} x2={width * 0.87} y2={gateY} stroke={accent} strokeWidth={3} strokeOpacity={0.72} />
        {Array.from({ length: 5 }).map((_, index) => (
          <Rect
            key={`scan-target-${index}`}
            x={width * (0.22 + index * 0.12)}
            y={height * (0.28 + (index % 2) * 0.18)}
            width={width * 0.08}
            height={height * 0.07}
            rx={6}
            stroke="#e9ffff"
            strokeWidth={1.2}
            strokeOpacity={0.36}
            fill="none"
          />
        ))}
      </CompactHudSvg>
    </>
  );
}

function LidarDepthHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 440);
  const accent = "#dbeafe";
  return (
    <>
      <LinearGradient
        colors={["rgba(255,255,255,0.12)", "rgba(140,165,190,0.12)", "rgba(10,16,26,0.18)"]}
        style={StyleSheet.absoluteFill}
      />
      <CompactHudSvg width={width} height={height}>
        {Array.from({ length: 7 }).map((_, index) => {
          const scale = 0.12 + index * 0.075;
          return (
            <Rect
              key={`lidar-box-${index}`}
              x={width * (0.5 - scale)}
              y={height * (0.37 - scale * 0.55)}
              width={width * scale * 2}
              height={height * scale}
              rx={8}
              stroke={index === tick % 7 ? "#00eaff" : accent}
              strokeWidth={1.2}
              strokeOpacity={0.18 + index * 0.055}
              fill="none"
            />
          );
        })}
        {Array.from({ length: 18 }).map((_, index) => (
          <Circle
            key={`lidar-dot-${index}`}
            cx={width * (0.12 + ((index * 37) % 76) / 100)}
            cy={height * (0.2 + ((index * 23) % 46) / 100)}
            r={index % 4 === tick % 4 ? 3.5 : 2}
            fill={index % 3 ? accent : "#00eaff"}
            opacity={0.38}
          />
        ))}
      </CompactHudSvg>
    </>
  );
}

function VoidPortalHud({ width, height }: { width: number; height: number }) {
  const tick = useHudTick(true, 520);
  const accent = "#9b87ff";
  const cx = width * 0.5;
  const cy = height * 0.38;
  return (
    <>
      <LinearGradient colors={["rgba(0,0,0,0.46)", "rgba(76,29,149,0.18)", "rgba(0,0,0,0.52)"]} style={StyleSheet.absoluteFill} />
      <CompactHudSvg width={width} height={height}>
        {[0.08, 0.15, 0.24, 0.34].map((radius, index) => (
          <Circle
            key={`void-ring-${index}`}
            cx={cx + Math.sin(tick * 0.2 + index) * 4}
            cy={cy + Math.cos(tick * 0.18 + index) * 4}
            r={width * radius}
            stroke={index % 2 ? "#00eaff" : accent}
            strokeWidth={1.6}
            strokeOpacity={0.42 - index * 0.05}
            fill={index === 0 ? "rgba(0,0,0,0.22)" : "none"}
          />
        ))}
        {Array.from({ length: 20 }).map((_, index) => (
          <Circle
            key={`void-star-${index}`}
            cx={width * (0.08 + ((index * 29) % 84) / 100)}
            cy={height * (0.16 + ((index * 17) % 54) / 100)}
            r={index % 5 === tick % 5 ? 2.8 : 1.4}
            fill={index % 2 ? accent : "#00eaff"}
            opacity={0.25 + (index % 3) * 0.12}
          />
        ))}
      </CompactHudSvg>
    </>
  );
}

export function FilterEffects({
  filter,
  width,
  height,
  heatwaveAnimated = true,
  cameraHud = false,
}: {
  filter: StoryFilter;
  width: number;
  height: number;
  heatwaveAnimated?: boolean;
  cameraHud?: boolean;
}) {
  switch (filter) {
    case "heatwave":
      return <HeatwaveHud width={width} height={height} animated={heatwaveAnimated} />;
    case "hologram":
      return (
        <>
          <LinearGradient
            colors={["rgba(0,255,240,0.15)", "rgba(0,100,255,0.1)"]}
            style={[StyleSheet.absoluteFill]}
          />
          {height >= 96 && <ScanlineOverlay width={width} height={height} step={5} opacity={0.12} />}
        </>
      );
    case "vaporwave":
      return (
        <LinearGradient
          colors={["rgba(255,0,200,0.18)", "rgba(0,200,255,0.18)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "infrared":
      return (
        <LinearGradient
          colors={[
            "rgba(40,0,80,0.25)",
            "rgba(0,0,0,0)",
            "rgba(255,180,0,0.18)",
          ]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "matrix":
      return (
        <>
          <LinearGradient
            colors={["rgba(0,80,0,0.15)", "rgba(0,30,0,0.25)"]}
            style={[StyleSheet.absoluteFill]}
          />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "void":
      return (
        <LinearGradient
          colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0)", "rgba(0,0,0,0.45)"]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "glitch":
      return (
        <>
          <View
            style={{
              position: "absolute",
              top: 0,
              left: -3,
              right: 3,
              bottom: 0,
              backgroundColor: "rgba(255,0,40,0.18)",
            }}
          />
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 3,
              right: -3,
              bottom: 0,
              backgroundColor: "rgba(0,220,255,0.15)",
            }}
          />
          {height >= 96 && (
            <>
              <ScanlineOverlay width={width} height={height} step={4} opacity={0.1} />
              <View style={{ position: "absolute", top: height * 0.28, left: 0,
                width: width * 0.24, height: 2, backgroundColor: "rgba(0,230,255,0.55)" }} />
              <View style={{ position: "absolute", top: height * 0.68, right: 0,
                width: width * 0.32, height: 3, backgroundColor: "rgba(255,0,112,0.42)" }} />
            </>
          )}
        </>
      );
    case "neon":
      return (
        <>
          <LinearGradient
            colors={["rgba(255,0,180,0.18)", "rgba(0,220,255,0.18)"]}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={[StyleSheet.absoluteFill]}
          />
          <View
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: height * 0.18,
              height: 1.5,
              backgroundColor: "rgba(255,0,180,0.45)",
            }}
          />
        </>
      );
    case "xray":
      return (
        <LinearGradient
          colors={["rgba(0,255,255,0.18)", "rgba(255,255,255,0.1)"]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "thermal":
      return (
        <>
          <LinearGradient
            colors={[
              "rgba(255,0,0,0.22)",
              "rgba(255,150,0,0.15)",
              "rgba(255,255,0,0.18)",
              "rgba(0,80,255,0.18)",
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[StyleSheet.absoluteFill]}
          />
          {!cameraHud && <FilterHudTitle filter={filter} width={width} height={height} />}
        </>
      );
    case "predator":
      return (
        <>
          <LinearGradient
            colors={["rgba(120,0,0,0.45)", "rgba(255,80,0,0.18)", "rgba(0,0,0,0.45)"]}
            style={[StyleSheet.absoluteFill]}
          />
          <ScanlineOverlay width={width} height={height} />
          {!cameraHud && width >= 96 && height >= 96 && (
            <CompactHudArtwork width={width} height={height}>
                <View
                  style={{
                    position: "absolute",
                    left: width / 2 - 0.5,
                    top: 0,
                    bottom: 0,
                    width: 1,
                    backgroundColor: "rgba(255,80,0,0.35)",
                  }}
                  pointerEvents="none"
                />
                <View
                  style={{
                    position: "absolute",
                    top: height / 2 - 0.5,
                    left: 0,
                    right: 0,
                    height: 1,
                    backgroundColor: "rgba(255,80,0,0.35)",
                  }}
                  pointerEvents="none"
                />
            </CompactHudArtwork>
          )}
        </>
      );
    case "scanner":
      return (
        <>
          <LinearGradient
            colors={["rgba(0,255,200,0.15)", "rgba(0,80,140,0.18)"]}
            style={[StyleSheet.absoluteFill]}
          />
          <ScanlineOverlay width={width} height={height} />
          {!cameraHud && width >= 96 && height >= 96 && (
            <CompactHudArtwork width={width} height={height}>
                <View
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: height * 0.38,
                    height: 2,
                    backgroundColor: "rgba(0,255,200,0.55)",
                  }}
                  pointerEvents="none"
                />
                <View
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: height * 0.42,
                    height: 14,
                    backgroundColor: "rgba(0,255,200,0.08)",
                  }}
                  pointerEvents="none"
                />
            </CompactHudArtwork>
          )}
        </>
      );
    case "chrome":
      return (
        <LinearGradient
          colors={[
            "rgba(255,255,255,0.18)",
            "rgba(180,200,230,0.08)",
            "rgba(80,90,110,0.18)",
            "rgba(255,255,255,0.18)",
          ]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "radioactive":
      return (
        <>
          <LinearGradient
            colors={["rgba(120,255,0,0.22)", "rgba(0,40,0,0.32)"]}
            style={[StyleSheet.absoluteFill]}
          />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    default:
      return null;
  }
}

function LiveFilterEffects({
  filter,
  width,
  height,
}: {
  filter: StoryFilter;
  width: number;
  height: number;
}) {
  if (MOTION_PRESETS.has(filter)) {
    return <AnimatedCameraPreset preset={filter as MotionPreset} width={width} height={height} />;
  }
  switch (filter) {
    case "vaporwave":
      return <SynthLawHud width={width} height={height} />;
    case "matrix":
      return <MatrixIdentityHud width={width} height={height} />;
    case "void":
      return <VoidPortalHud width={width} height={height} />;
    case "noir":
      return (
        <LinearGradient
          colors={["rgba(0,0,0,0.55)", "rgba(0,0,0,0.1)", "rgba(0,0,0,0.6)"]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "sepia":
      return (
        <LinearGradient
          colors={["rgba(112,66,20,0.18)", "rgba(196,164,132,0.12)"]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "acid":
      return (
        <>
          <LinearGradient
            colors={["rgba(150,255,0,0.18)", "rgba(255,255,0,0.12)"]}
            style={[StyleSheet.absoluteFill]}
          />
          <ScanlineOverlay width={width} height={height} />
        </>
      );
    case "arctic":
      return (
        <LinearGradient
          colors={["rgba(220,240,255,0.25)", "rgba(60,160,255,0.18)"]}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "dream":
      return (
        <LinearGradient
          colors={["rgba(255,180,230,0.18)", "rgba(180,220,255,0.18)"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill]}
        />
      );
    case "neon":
      return <NeonCircuitHud width={width} height={height} />;
    case "predator":
      return <FaceRecognitionHud width={width} height={height} accent="#ff4d26" />;
    case "scanner":
      return <ScannerGateHud width={width} height={height} />;
    case "chrome":
      return <LidarDepthHud width={width} height={height} />;
    default:
      return null;
  }
}

export function LiveFilterHud({
  filter,
  width,
  height,
  animated = true,
  showColorLayer = true,
}: {
  filter: StoryFilter;
  width: number;
  height: number;
  animated?: boolean;
  showColorLayer?: boolean;
}) {
  if (filter === "none") return null;
  if (filter === "heatwave") {
    return (
      <HeatwaveHud
        width={width}
        height={height}
        animated={animated}
      />
    );
  }
  return (
    <>
      {showColorLayer ? (
        <LivePreviewColorLayer filter={filter} width={width} height={height} />
      ) : null}
      <FilterEffects
        filter={filter}
        width={width}
        height={height}
        cameraHud
      />
      <LiveFilterEffects filter={filter} width={width} height={height} />
      <FilterHudTitle filter={filter} width={width} height={height} />
    </>
  );
}

export function LivePhotoEffect({ filter, width, height, clock, gradeBaked = false }: {
  filter: StoryFilter; width: number; height: number; clock: HudClock; gradeBaked?: boolean;
}) {
  if (filter === "none" || width <= 0 || height <= 0) return null;
  const scale = width / 360;
  return (
    <HudClockContext.Provider value={clock}>
      <View pointerEvents="none" style={{
        position: "absolute", width: 360, height: 640,
        left: (width - 360) / 2, top: (height - 640) / 2,
        transform: [{ scale }],
      }}>
        <LiveFilterHud filter={filter} width={360} height={640} showColorLayer={!gradeBaked} />
      </View>
    </HudClockContext.Provider>
  );
}

export default function StoryFilterCanvas({
  uri,
  filter,
  width,
  height,
  contentFit = "cover",
  mediaType = "image",
  videoShouldPlay = false,
  videoLooping = false,
  videoMuted = true,
  videoStartMs,
  videoEndMs,
  onVideoLoad,
  onVideoTrimComplete,
  heatwaveAnimated = mediaType === "video" && videoShouldPlay,
  effectMode = "static",
  captureFrame,
  onPhotoReady,
}: StoryFilterCanvasProps) {
  const override = usePhotoFilterConfig((state) =>
    mediaType === "image" && effectMode === "static" && filter !== "none" ? state.filters[filter] : undefined);
  const matrix = useMemo(() => photoFilterMatrix(MATRICES[filter], override), [filter, override]);
  const videoOverride = usePhotoFilterConfig((state) =>
    mediaType === "video" && effectMode === "static" && filter !== "none" ? state.videoFilters[filter] : undefined);
  const videoTint = videoOverride
    ? videoOverride.tintOpacity > 0
      ? `rgba(${parseInt(videoOverride.tintColor.slice(1, 3), 16)},${parseInt(videoOverride.tintColor.slice(3, 5), 16)},${parseInt(videoOverride.tintColor.slice(5, 7), 16)},${videoOverride.tintOpacity})`
      : null
    : VIDEO_TINTS[filter];
  const videoRef = useRef<Video | null>(null);
  const didSeekRef = useRef(false);
  const completedRef = useRef(false);
  const [videoPositionMs, setVideoPositionMs] = useState(videoStartMs ?? 0);

  useEffect(() => {
    if (mediaType !== "video" || videoShouldPlay) return;
    videoRef.current?.pauseAsync().catch(() => {});
  }, [mediaType, videoShouldPlay]);

  if (mediaType === "video") {
    const handleStatus = (status: AVPlaybackStatus) => {
      if (!status.isLoaded) return;
      if (filter !== "none") setVideoPositionMs(status.positionMillis);
      if (typeof videoEndMs === "number" && videoEndMs > 0) {
        const pos = status.positionMillis || 0;
        if (pos >= videoEndMs - 30) {
          if (videoLooping) {
            const startTarget = videoStartMs || 0;
            videoRef.current?.setPositionAsync(startTarget).catch(() => {});
          } else if (!completedRef.current) {
            completedRef.current = true;
            videoRef.current?.pauseAsync().catch(() => {});
            if (onVideoTrimComplete) onVideoTrimComplete();
          }
        }
      }
    };

    return (
      <View style={{ width, height, overflow: "hidden", backgroundColor: "#000" }}>
        <Video
          ref={videoRef}
          source={{ uri }}
          style={{ width, height }}
          resizeMode={
            contentFit === "cover" ? ResizeMode.COVER : ResizeMode.CONTAIN
          }
          shouldPlay={videoShouldPlay}
          isLooping={videoLooping && !videoEndMs}
          isMuted={videoMuted}
          volume={videoMuted ? 0 : 1}
          onLoad={(status: any) => {
            if (status?.durationMillis && onVideoLoad) {
              onVideoLoad(status.durationMillis);
            }
            if (
              !didSeekRef.current &&
              typeof videoStartMs === "number" &&
              videoStartMs > 0
            ) {
              didSeekRef.current = true;
              videoRef.current
                ?.setPositionAsync(videoStartMs)
                .catch(() => {});
            }
          }}
          onPlaybackStatusUpdate={handleStatus}
          progressUpdateIntervalMillis={50}
        />
        <VideoStoryArt filter={filter} live={effectMode === "live"} width={width} height={height}
          positionMs={videoPositionMs} tint={videoTint} />
      </View>
    );
  }

  if (captureFrame && (effectMode === "live" || filter === "none")) {
    return (
      <View style={{ width, height, overflow: "hidden", backgroundColor: "#000" }}>
        <Image source={{ uri }} style={{ width, height }} contentFit="cover" onLoad={() => onPhotoReady?.(uri)} />
        {effectMode === "live" && <LivePhotoEffect filter={filter} width={width} height={height} clock={captureFrame} gradeBaked={captureFrame.gradeBaked} />}
      </View>
    );
  }
  return (
    <View style={{ width, height, overflow: "hidden", backgroundColor: "#000" }}>
      <StoryFilteredImage key={uri} uri={uri} width={width} height={height} contentFit={contentFit} matrix={matrix} onReady={onPhotoReady} />

      {effectMode === "live" ? (
        <LiveFilterHud
          filter={filter}
          width={width}
          height={height}
          animated={heatwaveAnimated}
          showColorLayer={false}
        />
      ) : override?.effectsOpacity === 0 ? null : override?.effectsOpacity !== undefined ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: override.effectsOpacity }]}>
          <FilterEffects filter={filter} width={width} height={height} heatwaveAnimated={heatwaveAnimated} />
        </View>
      ) : (
        <FilterEffects filter={filter} width={width} height={height} heatwaveAnimated={heatwaveAnimated} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hudTitle: {
    position: "absolute",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderWidth: 1,
    borderRadius: 4,
    backgroundColor: "rgba(5,13,24,0.75)",
  },
  hudTitleText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: "700",
  },
});
