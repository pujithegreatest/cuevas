import React from "react";
import { requireNativeViewManager, requireOptionalNativeModule } from "expo-modules-core";

export type GradeCameraRef = { capture(grade: number[]): Promise<string> };
export type GradeCameraProps = {
  ref?: React.Ref<GradeCameraRef>;
  facing: "front" | "back";
  grade: number[];
  onReady: () => void;
  onFailure: () => void;
  style?: { flex: number };
};
export const hasGradedCamera = !!requireOptionalNativeModule("CuevasStoryGrade");
export default hasGradedCamera ? requireNativeViewManager<GradeCameraProps>("CuevasStoryGrade") : () => null;
