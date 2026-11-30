import React, { forwardRef, useState } from "react";
import { View, Text } from "react-native";
import { Image } from "expo-image";
import ViewShot from "react-native-view-shot";
import { Post } from "../types/feed";
import { completeLinkPreview, formatRelativeTime } from "../utils/linkPreview";

import { postVideoShareLayout, isPostVideo } from "../utils/postVideoLayout";
interface Props {
  post: Post;
  variant?: "default" | "instagramVideoOverlay" | "videoOverlay";
  linkPreviewOverride?: Post["linkPreview"] | null;
}
  videoAspect?: number;

const STORY_BG = "#081920";
const STORY_SCANLINE = "rgba(207,239,236,0.08)";
const STORY_SCANLINE_STEP = 10;
const STORY_SCANLINE_HEIGHT = 2;

const PostShareableCard = forwardRef<ViewShot, Props>(function PostShareableCard(
  { post, variant = "default", linkPreviewOverride, videoAspect = 1 },
  ref,
) {
  const [exportImgAspect, setExportImgAspect] = useState<number | null>(null);
  const isVideoOverlay = variant !== "default";
  const mediaList = (post.images || []).filter(Boolean);
  const linkPreview = completeLinkPreview(linkPreviewOverride ?? post.linkPreview, post.content);

  const renderScanlines = (left: number, top: number, width: number, height: number) => {
    const count = Math.ceil(height / STORY_SCANLINE_STEP);
    return Array.from({ length: count }).map((_, index) => (
      <View
        key={`scanline-${left}-${top}-${index}`}
        style={{
          position: "absolute",
          left,
          top: top + index * STORY_SCANLINE_STEP,
          width,
          height: STORY_SCANLINE_HEIGHT,
          backgroundColor: STORY_SCANLINE,
        }}
      />
    ));
  };

  const renderStoryBackgroundBlock = (left: number, top: number, width: number, height: number) => (
    <React.Fragment key={`story-bg-${left}-${top}-${width}-${height}`}>
      <View style={{ position: "absolute", left, top, width, height, backgroundColor: STORY_BG }} />
      {renderScanlines(left, top, width, height)}
    </React.Fragment>
  );

  const renderAuthorHeader = () => (
    <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 20 }}>
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: 30,
          backgroundColor: "#06A7A1",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ color: "white", fontWeight: "bold", fontSize: 28 }}>
          {post.author[0].toUpperCase()}
        </Text>
      </View>
      <View style={{ marginLeft: 16 }}>
        <Text style={{ fontWeight: "bold", fontSize: 24, color: "#1F2937" }}>
          {post.author}
        </Text>
        <Text style={{ fontSize: 16, color: "#6B7280", marginTop: 4 }}>
          {formatRelativeTime(post.timestamp)}
        </Text>
      </View>
    </View>
  );

  const renderMissionShare = () => {
    if (!post.missionShare) return null;
    const mission = post.missionShare;
    return (
      <View
        style={{
          borderRadius: 22,
          borderWidth: 2,
          borderColor: "#06A7A1",
          backgroundColor: "#F8FFFE",
          padding: 22,
          marginBottom: 20,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <View
            style={{
              width: 70,
              height: 70,
              borderRadius: 22,
              backgroundColor: "#062B31",
              alignItems: "center",
              justifyContent: "center",
              marginRight: 18,
            }}
          >
            <Image source={require("../../assets/coin.gif")} style={{ width: 48, height: 48 }} contentFit="contain" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#06A7A1", fontSize: 16, fontWeight: "900", marginBottom: 4 }}>
              @{mission.businessHandle || "cuevas-partner"}
            </Text>
            <Text style={{ color: "#10252B", fontSize: 26, fontWeight: "900" }} numberOfLines={2}>
              {mission.title}
            </Text>
          </View>
          {mission.points ? (
            <Text style={{ color: "#06A7A1", fontSize: 24, fontWeight: "900", marginLeft: 12 }}>
              +{mission.points} ₡
            </Text>
          ) : null}
        </View>
        {mission.description ? (
          <Text style={{ color: "#5F6B73", fontSize: 18, lineHeight: 26, marginTop: 18 }} numberOfLines={3}>
            {mission.description}
          </Text>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 16 }}>
          {[mission.location, mission.eventDate, mission.difficulty]
            .filter(Boolean)
            .map((label) => (
              <Text
                key={String(label)}
                style={{
                  color: "#5F6B73",
                  fontSize: 15,
                  fontWeight: "800",
                  borderRadius: 999,
                  backgroundColor: "rgba(6,167,161,0.10)",
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  marginRight: 8,
                  marginBottom: 8,
                }}
              >
                {String(label)}
              </Text>
            ))}
        </View>
      </View>
    );
  };

  if (isVideoOverlay && mediaList.length === 1 && isPostVideo(mediaList[0])) {
    const { canvasW, canvasH, card, video, header: headerH, border: borderW } =
      postVideoShareLayout(videoAspect, !!post.content, variant === "instagramVideoOverlay");
    const { x: cardX, y: cardY, width: cardW } = card;
    const mediaY = video.y;
    const mediaH = video.height + borderW;
    const sideW = video.x - cardX;
    const cardBottom = cardY + card.height;

    return (
      <View
        style={{ position: "absolute", left: -10000, width: canvasW, height: canvasH }}
        pointerEvents="none"
      >
        <ViewShot ref={ref} options={{ format: "png", width: canvasW * 2 / 3, height: canvasH * 2 / 3 }}>
          <View
            style={{
              width: canvasW,
              height: canvasH,
              backgroundColor: "transparent",
            }}
          >
            {renderStoryBackgroundBlock(0, 0, canvasW, cardY)}
            {renderStoryBackgroundBlock(0, cardY, cardX, cardBottom - cardY)}
            {renderStoryBackgroundBlock(cardX + cardW, cardY, canvasW - cardX - cardW, cardBottom - cardY)}
            {renderStoryBackgroundBlock(0, cardBottom, canvasW, canvasH - cardBottom)}

            <View
              style={{
                position: "absolute",
                left: cardX,
                top: cardY,
                width: cardW,
                height: headerH,
                overflow: "hidden",
                backgroundColor: "#E8F1F2",
                padding: 28,
                borderTopLeftRadius: 28,
                borderTopRightRadius: 28,
              }}
            >
              {renderAuthorHeader()}

              {post.content && (
                <Text numberOfLines={2} style={{ fontSize: 22, lineHeight: 32, color: "#1F2937" }}>
                  {post.content}
                </Text>
              )}
            </View>

            <View style={{ position: "absolute", left: cardX, top: mediaY, width: sideW, height: mediaH, backgroundColor: "#E8F1F2" }} />
            <View style={{ position: "absolute", left: video.x + video.width, top: mediaY, width: cardX + cardW - video.x - video.width, height: mediaH, backgroundColor: "#E8F1F2" }} />
            <View style={{ position: "absolute", left: cardX, top: cardBottom - borderW, width: cardW, height: borderW, backgroundColor: "#E8F1F2" }} />
            <View style={{ position: "absolute", left: cardX, top: cardBottom - 46, width: borderW, height: 46, backgroundColor: "#E8F1F2", borderBottomLeftRadius: 28 }} />
            <View style={{ position: "absolute", left: cardX + cardW - borderW, top: cardBottom - 46, width: borderW, height: 46, backgroundColor: "#E8F1F2", borderBottomRightRadius: 28 }} />

            <Text
              style={{
                color: "white",
                fontSize: 28,
                fontWeight: "600",
                textAlign: "center",
                position: "absolute",
                bottom: 60,
                left: 0,
                right: 0,
              }}
            >
              tools by ecothot
            </Text>
          </View>
        </ViewShot>
      </View>
    );
  }

  return (
    <View
      style={{ position: "absolute", left: -10000, width: 1080, height: 1920 }}
      pointerEvents="none"
    >
      <ViewShot ref={ref} options={{ format: "png", quality: 0.9 }}>
        <View
          style={{
            width: 1080,
            height: 1920,
            backgroundColor: STORY_BG,
            padding: 50,
            paddingBottom: 120,
            justifyContent: "center",
          }}
        >
          {renderScanlines(0, 0, 1080, 1920)}

          <View
            style={{
              backgroundColor: "#E8F1F2",
              borderRadius: 24,
              padding: 32,
            }}
          >
            {renderAuthorHeader()}

            {post.content && (
              <Text style={{ fontSize: 22, lineHeight: 32, color: "#1F2937", marginBottom: 20 }}>
                {post.content}
              </Text>
            )}

            {renderMissionShare()}

            {post.images && post.images.length > 0 && (
              <View style={{ marginBottom: 20 }}>
                {post.images.length === 1 ? (
                  <Image
                    source={{ uri: post.images[0] }}
                    style={{
                      width: "100%",
                      aspectRatio: exportImgAspect || 1,
                      borderRadius: 16,
                    }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                    onLoad={(e: any) => {
                      const w = e?.source?.width;
                      const h = e?.source?.height;
                      if (w && h) setExportImgAspect(w / h);
                    }}
                  />
                ) : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    {post.images.slice(0, 4).map((uri, index) => (
                      <Image
                        key={index}
                        source={{ uri }}
                        style={{
                          width: post.images!.length === 2 ? "49%" : "48%",
                          aspectRatio: 1,
                          borderRadius: 12,
                        }}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    ))}
                  </View>
                )}
              </View>
            )}

            {linkPreview && (
              <View
                style={{
                  borderRadius: 16,
                  borderWidth: 1,
                  borderColor: "#D1D5DB",
                  overflow: "hidden",
                  backgroundColor: "#F9FAFB",
                }}
              >
                {linkPreview.thumbnail && (
                  <Image
                    source={{ uri: linkPreview.thumbnail }}
                    style={{ width: "100%", height: 300 }}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                )}
                <View style={{ padding: 20 }}>
                  <Text style={{ fontSize: 16, color: "#6B7280", marginBottom: 8 }}>
                    {linkPreview.domain}
                  </Text>
                  <Text
                    style={{ fontSize: 20, fontWeight: "bold", color: "#1F2937", marginBottom: 8 }}
                  >
                    {linkPreview.title}
                  </Text>
                  {linkPreview.description && (
                    <Text style={{ fontSize: 16, color: "#6B7280" }} numberOfLines={3}>
                      {linkPreview.description}
                    </Text>
                  )}
                </View>
              </View>
            )}
          </View>

          <Text
            style={{
              color: "white",
              fontSize: 28,
              fontWeight: "600",
              textAlign: "center",
              position: "absolute",
              bottom: 60,
              left: 0,
              right: 0,
            }}
          >
            tools by ecothot
          </Text>
        </View>
      </ViewShot>
    </View>
  );
});

export default PostShareableCard;
