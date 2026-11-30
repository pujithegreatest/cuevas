import { useEffect, useState } from "react";
import { cuevasAccountToken, messagingIdentity } from "../services/directMessages";
import { useAppStore } from "../state/appStore";

const EXTENDED_VIDEO_ACCOUNTS = new Set(["b6fb6381-c26f-4ca8-92fd-b324d4f3d1cb"]);
const STANDARD = { postSeconds: 15, storyMs: 15000, landscapePosts: false };
const EXTENDED = { postSeconds: 600, storyMs: 60000, landscapePosts: true };

export async function landscapeVideoShareToken(email?: string | null) {
  if (!email) return undefined;
  const uid = await messagingIdentity().catch(() => null);
  if (uid && EXTENDED_VIDEO_ACCOUNTS.has(uid)) return cuevasAccountToken(email);
}

export function useVideoLimits(visible: boolean) {
  const email = useAppStore((state) => state.userEmail);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  useEffect(() => {
    setVerifiedEmail(null);
    if (!visible || !email) return;
    let active = true;
    messagingIdentity().then((uid) => {
      if (active && EXTENDED_VIDEO_ACCOUNTS.has(uid)) setVerifiedEmail(email);
    }).catch(() => { /* Without a verified account, keep the standard limits. */ });
    return () => { active = false; };
  }, [visible, email]);
  return visible && email && verifiedEmail === email ? EXTENDED : STANDARD;
}
