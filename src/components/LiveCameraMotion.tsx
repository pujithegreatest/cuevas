import React, { useId } from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polygon, Rect, Stop, Text } from "react-native-svg";

export type MotionPreset = "hologram" | "glitch" | "xray" | "infrared" | "thermal" | "radioactive";
const TAU = 2 * Math.PI;
const orbit = (x: number) => (1 - Math.cos(x * TAU)) / 2;
const angle = (x: number) => x * TAU;
const gapFrame = "M118 220h-30v30m154-30h30v30m-184 122v30h30m154 0h30v-30";
const colors: Record<MotionPreset, [string, string, string]> = {
  hologram: ["#8EFCFF", "#CBA9FF", "#071827"],
  glitch: ["#FCA8EE", "#68F5DA", "#220F2A"],
  xray: ["#DBF6FF", "#73A6FF", "#111D36"],
  infrared: ["#FF9B83", "#F7DEE0", "#260C1D"],
  thermal: ["#FFCA68", "#F983B9", "#321421"],
  radioactive: ["#D9F98B", "#E7FFF3", "#111F20"],
};
const labels: Record<MotionPreset, string> = {
  hologram: "HOLO ID", glitch: "SIGNAL", xray: "BONE", infrared: "IR LOCK",
  thermal: "THERMAL FIELD", radioactive: "RAD",
};

export default function LiveCameraMotion({ preset, width, height, tick }: {
  preset: MotionPreset; width: number; height: number; tick: number;
}) {
  const [light, accent, dark] = colors[preset];
  const foilId = `camera-foil-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const foil = `url(#${foilId})`;
  const phase = (tick % 120) / 120;
  const shimmer = orbit(phase * 2);
  const bars = Array.from({ length: 30 }, (_, i) => {
    const shape = 0.4 + 0.6 * Math.abs(Math.sin(i * 0.65));
    return Math.round((8 + 43 * orbit(phase * 4 + i * 0.07)) * shape);
  });
  let artwork: React.ReactNode;

  switch (preset) {
    case "hologram": {
      const rotation = angle(phase);
      const vertices = Array.from({ length: 8 }, (_, i) => {
        const a = i * TAU / 8 + rotation;
        return [180 + Math.cos(a) * 51, 283 + Math.sin(a) * 70];
      });
      const outline = vertices.map(([x, y]) => `${x},${y}`).join(" ");
      artwork = <>
        <Ellipse cx={180} cy={285} rx={105} ry={33} transform="rotate(-26 180 285)" fill="none" stroke={accent} opacity={0.65} strokeDasharray="5 4" />
        <Ellipse cx={180} cy={285} rx={98} ry={24} transform="rotate(23 180 285)" fill="none" stroke={light} opacity={0.42} />
        <Polygon points={outline} fill={foil} fillOpacity={0.2} stroke={light} strokeWidth={1.1} />
        {vertices.map(([x, y], i) => <G key={i}>
          <Line x1={x} y1={y} x2={180 + Math.sin(rotation) * 18} y2={286} stroke={accent} opacity={0.65} />
          <Circle cx={x} cy={y} r={i % 2 === 0 ? 2.8 : 1.5} fill={light} />
        </G>)}
        <Circle cx={180 + Math.cos(rotation) * 93} cy={285 + Math.sin(rotation) * 26} r={4} fill={light} />
      </>;
      break;
    }
    case "glitch": {
      const y = 278;
      const row = bars.map((h, i) => `${69 + i * 7.6},${y + (i % 2 ? h : -h)}`).join(" ");
      artwork = <>
        <Rect x={58} y={214} width={244} height={132} fill={dark} opacity={0.48} stroke={accent} strokeOpacity={0.55} />
        {[236, 257, 278, 299, 320].map((n) => <Line key={n} x1={65} y1={n} x2={295} y2={n} stroke={accent} opacity={0.24} strokeDasharray="2 5" />)}
        {bars.map((h, i) => <Rect key={i} x={69 + i * 7.6} y={329 - h * 0.34} width={4} height={h * 0.34} fill={i % 3 ? accent : light} opacity={0.23} />)}
        <Polygon points={`69,${y} ${row} 290,${y}`} fill={foil} fillOpacity={0.25} stroke={light} strokeWidth={1.25} />
        <Rect x={68 + phase * 222} y={224} width={3} height={106} fill={light} opacity={0.72} />
      </>;
      break;
    }
    case "xray": {
      const lift = 6 * Math.sin(angle(phase * 2));
      artwork = <>
        <Path d={gapFrame} stroke={accent} strokeWidth={1} opacity={0.55} fill="none" />
        <Path d="M142 241Q156 231 180 243Q204 231 218 241M180 237v132M166 343Q180 365 194 343" stroke={light} opacity={0.7} fill="none" />
        {Array.from({ length: 7 }, (_, i) => {
          const y = 248 + i * 12;
          const reach = 40 + 12 * Math.sin(i / 6 * Math.PI);
          const rib = `M177 ${y}Q${180 - reach} ${y - 12} ${180 - reach} ${y + 5}Q${180 - reach} ${y + 13} 165 ${y + 15} M183 ${y}Q${180 + reach} ${y - 12} ${180 + reach} ${y + 5}Q${180 + reach} ${y + 13} 195 ${y + 15}`;
          return <G key={i}>
            <Path d={rib} stroke={accent} strokeWidth={5} opacity={0.28} fill="none" />
            <Path d={rib} stroke={light} strokeWidth={1.1} opacity={0.8} fill="none" />
          </G>;
        })}
        <Path d="M91 332h27l7-11 10 21 8-10h16m41 0h20l7-8 6 16 9-8h27" transform={`translate(0 ${lift})`} stroke={accent} strokeWidth={1.1} fill="none" />
        <Rect x={114} y={225 + orbit(phase * 2) * 143} width={132} height={10} fill={foil} opacity={0.64} />
      </>;
      break;
    }
    case "infrared": {
      const aperture = 27 + shimmer * 24;
      artwork = <>
        <Path d={gapFrame} stroke={light} strokeWidth={1.4} opacity={0.7} fill="none" />
        <G transform={`rotate(${phase * 180} 180 310)`}>
          <Polygon points="180,249 232,279 232,341 180,371 128,341 128,279" stroke={accent} strokeDasharray="7 6" opacity={0.7} fill="none" />
          <Circle cx={180} cy={310} r={aperture} fill="none" stroke={light} strokeDasharray="17 12" strokeWidth={1.5} opacity={0.84} />
        </G>
        <Path d="M141 310h25m28 0h25m-39-39v25m0 28v25" stroke={light} strokeWidth={1.3} fill="none" />
        <Circle cx={180} cy={310} r={2.5 + shimmer * 2} fill={accent} opacity={0.9} />
        <Path d="M95 279h13m-13 11h7m-7 11h7m-7 11h13m-13 11h7m-7 11h7m-7 11h13" stroke={light} opacity={0.7} fill="none" />
      </>;
      break;
    }
    case "thermal":
      artwork = <>
        {Array.from({ length: 9 }, (_, ring) => {
          const radius = 18 + ring * 9;
          const points = Array.from({ length: 64 }, (_, i) => {
            const a = i * TAU / 64;
            const r = radius + Math.sin(a * 3 + angle(phase * 2) + ring * 0.18) * 7 + Math.cos(a * 2 - angle(phase) + ring * 0.25) * 6;
            return `${180 + Math.cos(a) * r},${308 + Math.sin(a) * r * 0.85}`;
          });
          return <Polygon key={ring} points={points.join(" ")} fill={ring < 4 ? foil : "none"} fillOpacity={0.06} stroke={ring % 3 === 0 ? light : accent} strokeWidth={ring % 3 === 0 ? 1.45 : 0.75} opacity={0.85 - ring * 0.052} />;
        })}
        {Array.from({ length: 8 }, (_, i) => <Rect key={i} x={280} y={242 + i * 14} width={i % 2 ? 6 : 11} height={8} fill={i < 4 ? light : accent} opacity={0.89 - i * 0.07} />)}
        <Path d="M174 308h12m-6-6v12" stroke={light} opacity={0.8} fill="none" />
      </>;
      break;
    case "radioactive": {
      const needleAngle = -148 + shimmer * 112;
      const active = Math.floor(5 + shimmer * 16);
      artwork = <>
        <Path d="M109 316a71 71 0 0 1 142 0" fill="none" stroke={light} strokeWidth={1.2} opacity={0.6} />
        {Array.from({ length: 17 }, (_, i) => {
          const a = Math.PI + i * Math.PI / 16;
          const outer = 75;
          const inner = i % 4 ? 69 : 63;
          return <Line key={i} x1={180 + inner * Math.cos(a)} y1={316 + inner * Math.sin(a)} x2={180 + outer * Math.cos(a)} y2={316 + outer * Math.sin(a)} stroke={light} strokeWidth={i % 4 ? 1 : 2} opacity={0.72} />;
        })}
        <Line x1={180} y1={316} x2={242} y2={316} transform={`rotate(${needleAngle} 180 316)`} stroke={accent} strokeWidth={2.2} />
        <Circle cx={180} cy={316} r={4} fill={light} />
        <Rect x={103} y={344} width={154} height={24} fill={dark} opacity={0.62} stroke={accent} />
        {Array.from({ length: 23 }, (_, i) => <Rect key={i} x={111 + i * 6} y={350} width={3.4} height={12} fill={light} opacity={i < active ? 0.9 : 0.15} />)}
      </>;
      break;
    }
  }

  return (
    <Svg width={width} height={height} viewBox="0 0 360 640" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs><LinearGradient id={foilId} x1="0" x2="1" y1="0" y2="1"><Stop offset="0" stopColor={light} /><Stop offset="0.55" stopColor={accent} /><Stop offset="1" stopColor={dark} stopOpacity="0.05" /></LinearGradient></Defs>
      {artwork}
      <Path d="M80 423h185l13 13v21H80Z" fill={dark} opacity={0.8} stroke={accent} strokeWidth={0.7} />
      <Path d="M80 423h28m170 34h-32" fill="none" stroke={light} strokeWidth={2} />
      <Text x={92} y={446} fill={light} fontFamily="monospace" fontSize={11} fontWeight="bold">{labels[preset]}</Text>
      {[0, 1, 2, 3].map((i) => <Rect key={i} x={241 + i * 7} y={441} width={4} height={5} fill={light} opacity={0.26 + 0.74 * orbit(phase * 3 - i / 4)} />)}
    </Svg>
  );
}
