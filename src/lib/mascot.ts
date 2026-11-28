import heroAsset from "@/assets/meell-mascot-hero.png.asset.json";
import avatarAsset from "@/assets/meell-mascot-avatar.png.asset.json";

export const OFFICIAL_MASCOT_HERO_URL = heroAsset.url;
export const OFFICIAL_MASCOT_AVATAR_URL = avatarAsset.url;

export function resolveMascotUrl(
  customSignedUrl?: string | null,
  variant: "avatar" | "hero" = "avatar",
): string {
  if (customSignedUrl && customSignedUrl.trim().length > 0) {
    return customSignedUrl;
  }
  return variant === "hero" ? OFFICIAL_MASCOT_HERO_URL : OFFICIAL_MASCOT_AVATAR_URL;
}
