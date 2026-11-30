import { useEffect } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import type { StoryFilter } from "../types/story";
import type { PhotoFilterOverride } from "../utils/photoFilterMatrix";

type Filters = Partial<Record<StoryFilter, PhotoFilterOverride>>;
type VideoFilters = Partial<Record<StoryFilter, { tintColor: string; tintOpacity: number }>>;
const ENDPOINT = "https://us-central1-ecothot-social-media.cloudfunctions.net/photoFilterConfig";
export const usePhotoFilterConfig = create<{ filters: Filters; videoFilters: VideoFilters }>(() => ({ filters: {}, videoFilters: {} }));
let inFlight: Promise<void> | undefined;

function refreshPhotoFilters() {
  if (inFlight) return inFlight;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  inFlight = fetch(ENDPOINT, { signal: controller.signal, headers: { Accept: "application/json" } })
    .then(async (response) => {
      if (!response.ok) return;
      const payload = await response.json();
      if (payload?.schemaVersion === 1 && payload.filters && typeof payload.filters === "object" && !Array.isArray(payload.filters)) {
        const videoFilters = payload.videoFilters;
        usePhotoFilterConfig.setState({
          filters: payload.filters,
          videoFilters: videoFilters && typeof videoFilters === "object" && !Array.isArray(videoFilters) ? videoFilters : {},
        });
      }
    })
    .catch(() => { /* Keep the current appearance when offline. */ })
    .finally(() => { clearTimeout(timeout); inFlight = undefined; });
  return inFlight;
}

export function useRefreshPhotoFilters(visible: boolean) {
  useEffect(() => {
    if (!visible) return;
    void refreshPhotoFilters();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refreshPhotoFilters();
    });
    return () => subscription.remove();
  }, [visible]);
}
