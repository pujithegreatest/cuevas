export type PhotoFilterOverride = {
  intensity?: number;
  tintColor?: string;
  tintOpacity?: number;
  effectsOpacity?: number;
  matrix?: number[];
};

const IDENTITY = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];

export function photoFilterMatrix(defaultMatrix: number[] | null, override?: PhotoFilterOverride) {
  if (!override) return defaultMatrix;
  const matrix = override.matrix ?? defaultMatrix;
  const tint = override.tintColor;
  const opacity = tint ? override.tintOpacity ?? 0.3 : 0;
  const mix = override.intensity ?? 1;
  if (!matrix && !opacity) return null;
  if (mix === 1 && !opacity) return matrix;

  return IDENTITY.map((identity, index) => {
    const value = identity + ((matrix ?? IDENTITY)[index] - identity) * mix;
    const channel = Math.floor(index / 5);
    if (!tint || !opacity || channel >= 3) return value;
    const offset = index % 5 === 4 ? parseInt(tint.slice(1 + channel * 2, 3 + channel * 2), 16) / 255 : 0;
    return value * (1 - opacity) + offset * opacity;
  });
}
