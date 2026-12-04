import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import { Ellipsis } from "lucide-react-native";
import { useEffect } from "react";
import { Image, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { HIGHLIGHT_MOTION, ILLUSTRATION_COPY } from "../shareGuide.constants";
import type { ShareGuideVariant } from "../shareGuideVariant";

// 52pt@3x 에 icon-small(120px)은 흐려서 원본을 쓴다.
const APP_ICON = require("@/assets/images/icon.png");

const IOS_ICON_RADIUS = "rounded-xl";
const ANDROID_ICON_RADIUS = "rounded-[18px]";

interface ShareSheetIllustrationProps {
  variant: ShareGuideVariant;
}

/** OS 공유 시트를 본뜬 와이어프레임 — 링띵동 칸이 어디 있는지 보여 준다. */
export function ShareSheetIllustration({
  variant,
}: ShareSheetIllustrationProps) {
  const isIOSSheet = variant === "ios";

  return (
    <View
      accessible
      accessibilityLabel={ILLUSTRATION_COPY.label}
      className="w-full overflow-hidden rounded-[20px] bg-gray-700"
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className={
          isIOSSheet
            ? "items-start gap-3.5 py-[18px] pl-[18px]"
            : "items-center gap-3.5 px-[18px] pt-2.5 pb-[18px]"
        }
      >
        {isIOSSheet ? (
          <IOSShareSheet />
        ) : (
          <AndroidShareSheet isSamsung={variant === "samsung"} />
        )}
      </View>
    </View>
  );
}

// 오른쪽 여백 없이 5칸을 두어 마지막 칸이 잘린다 — 앱 줄이 옆으로 이어진다는 표현.
function IOSShareSheet() {
  return (
    <>
      <View className="flex-row items-center gap-3">
        <View className="size-10 rounded-[10px] bg-gray-600" />
        <PreviewTitle />
      </View>
      <View className="h-px w-[299px] bg-gray-500" />
      <View className="flex-row items-start gap-4">
        <PlaceholderCell radius={IOS_ICON_RADIUS} />
        <LingDingDongCell radius={IOS_ICON_RADIUS} />
        <PlaceholderCell radius={IOS_ICON_RADIUS} />
        <PlaceholderCell radius={IOS_ICON_RADIUS} />
        <PlaceholderCell radius={IOS_ICON_RADIUS} />
      </View>
      <View className="h-px w-[299px] bg-gray-500" />
      <View className="h-11 w-[299px] rounded-xl bg-gray-600" />
    </>
  );
}

function AndroidShareSheet({ isSamsung }: { isSamsung: boolean }) {
  return (
    <>
      <View className="h-1 w-8 rounded-[2px] bg-gray-500" />
      <View className="w-full flex-row items-center gap-3">
        <View className="size-10 rounded-lg bg-gray-600" />
        <View className="gap-1.5">
          <PreviewTitle />
          <View className="h-2 w-[120px] rounded-[4px] bg-gray-600" />
        </View>
      </View>
      {isSamsung ? (
        <View className="w-full flex-row items-center gap-3">
          <View className="rounded-full bg-gray-600 px-2.5 py-2">
            <View className="h-2.5 w-16 rounded-[5px] bg-gray-500" />
          </View>
          {[0, 1, 2, 3].map((device) => (
            <View key={device} className="size-7 rounded-full bg-gray-600" />
          ))}
        </View>
      ) : (
        <View className="w-full flex-row gap-2">
          <View className="h-7 w-16 rounded-[14px] bg-gray-600" />
          <View className="h-7 w-16 rounded-[14px] bg-gray-600" />
        </View>
      )}
      <View className="h-px w-full bg-gray-500" />
      <View className="flex-row items-start gap-6">
        <PlaceholderCell radius={ANDROID_ICON_RADIUS} />
        <LingDingDongCell radius={ANDROID_ICON_RADIUS} />
        <PlaceholderCell radius={ANDROID_ICON_RADIUS} />
        {isSamsung ? (
          <View className="items-center gap-1.5">
            <View
              className={`size-[52px] items-center justify-center bg-gray-600 ${ANDROID_ICON_RADIUS}`}
            >
              <Icon iconNode={Ellipsis} className="text-text-strong" />
            </View>
            <CellName>{ILLUSTRATION_COPY.more}</CellName>
          </View>
        ) : (
          <PlaceholderCell radius={ANDROID_ICON_RADIUS} />
        )}
      </View>
    </>
  );
}

function PreviewTitle() {
  return (
    <Text variant="body-3" className="text-opacity-white-100">
      {ILLUSTRATION_COPY.previewTitle}
    </Text>
  );
}

function CellName({ children }: { children: string }) {
  return (
    <Text variant="caption-3" className="text-opacity-white-100">
      {children}
    </Text>
  );
}

function PlaceholderCell({ radius }: { radius: string }) {
  return (
    <View className="items-center gap-1.5">
      <View className={`size-[52px] bg-gray-600 ${radius}`} />
      <View className="h-3 w-10 rounded-md bg-gray-600" />
    </View>
  );
}

function LingDingDongCell({ radius }: { radius: string }) {
  const isReduceMotion = useReduceMotion();
  const scale = useSharedValue(1);
  const highlightStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  useEffect(() => {
    if (isReduceMotion !== false) return;
    scale.value = withDelay(
      HIGHLIGHT_MOTION.delayMs,
      withSequence(
        withTiming(HIGHLIGHT_MOTION.scale, {
          duration: HIGHLIGHT_MOTION.growMs,
        }),
        withTiming(1, { duration: HIGHLIGHT_MOTION.shrinkMs }),
      ),
      ReduceMotion.System,
    );
  }, [isReduceMotion, scale]);

  return (
    <Animated.View style={highlightStyle} className="items-center gap-1.5">
      <Image source={APP_ICON} className={`size-[52px] ${radius}`} />
      <CellName>{ILLUSTRATION_COPY.appName}</CellName>
    </Animated.View>
  );
}
