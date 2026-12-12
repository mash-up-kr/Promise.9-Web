import { Text } from "@promise9/ui/text/Text";
import { useEffect, useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Pressable,
  View,
} from "react-native";
import Animated, {
  Easing,
  Keyframe,
  ReduceMotion,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

// SEED Help Bubble 등장: 꼬리 끝 기준 scale 0.9→1 + opacity 0→1, 200ms, cubic-bezier(0,0,0.15,1). 스포트라이트가 먼저 200ms 페이드.
const appearing = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.9 }] },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.bezier(0, 0, 0.15, 1),
  },
})
  .delay(200)
  .duration(200)
  .reduceMotion(ReduceMotion.System);

const TAIL_WIDTH = 12;
const TAIL_HEIGHT = 8;

export interface HelpBubbleProps {
  stepLabel: string;
  title: string;
  description: string;
  /** 꼬리가 말풍선 아래(대상이 아래)면 "down". 대상을 못 찾았으면 생략 — 꼬리 없이 그린다. */
  tail?: { direction: "up" | "down"; left: number };
  onSkip: () => void;
  onNext?: () => void;
}

/** 튜토리얼 말풍선(시안 Help Bubble 721:13939). 읽기 순서: 단계·제목·설명 → [다음] → 건너뛰기. */
export function HelpBubble({
  stepLabel,
  title,
  description,
  tail,
  onSkip,
  onNext,
}: HelpBubbleProps) {
  const textRef = useRef<View>(null);

  useEffect(function focusBubbleForScreenReader() {
    // 진입 애니메이션 뒤에 옮겨야 VoiceOver 가 놓치지 않는다.
    const timer = setTimeout(() => {
      const tag = findNodeHandle(textRef.current);
      if (tag !== null) AccessibilityInfo.setAccessibilityFocus(tag);
    }, 400);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Animated.View
      entering={appearing}
      style={{
        transformOrigin: tail
          ? `${tail.left + TAIL_WIDTH / 2}px ${tail.direction === "down" ? "100%" : "0%"}`
          : "center",
      }}
    >
      {tail?.direction === "up" && <Tail left={tail.left} direction="up" />}
      <View className="rounded-xl bg-opacity-white-100 px-4 py-3.5">
        <View ref={textRef} accessible className="gap-1">
          {/* 건너뛰기 자리를 비워 둔다 — 버튼은 읽기 순서 맨 뒤에 그린다. */}
          <Text variant="body-4" className="pr-16 text-gray-400">
            {stepLabel}
          </Text>
          <Text variant="heading-3" className="text-gray-900">
            {title}
          </Text>
          <Text variant="caption-1" className="text-gray-400">
            {description}
          </Text>
        </View>
        {onNext && (
          <View className="mt-1 items-end">
            <Pressable
              accessibilityRole="button"
              onPress={onNext}
              hitSlop={8}
              className="rounded-[14px] bg-gray-900 px-3.5 py-1.5"
            >
              <Text
                variant="label-2-semibold"
                className="text-opacity-white-100"
              >
                다음
              </Text>
            </Pressable>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          onPress={onSkip}
          // 44pt 터치 영역. 대상이 바로 위에 있으면(말풍선이 아래) 위로는 넓히지 않는다.
          hitSlop={{
            top: tail?.direction === "up" ? 0 : 13,
            bottom: 13,
            left: 8,
            right: 16,
          }}
          className="absolute top-3.5 right-4 pl-2"
        >
          <Text variant="caption-1" className="text-text-alternative">
            건너뛰기
          </Text>
        </Pressable>
      </View>
      {tail?.direction === "down" && <Tail left={tail.left} direction="down" />}
    </Animated.View>
  );
}

function Tail({ left, direction }: { left: number; direction: "up" | "down" }) {
  return (
    <Svg
      width={TAIL_WIDTH}
      height={TAIL_HEIGHT}
      style={{ marginLeft: left }}
      pointerEvents="none"
    >
      <Path
        d={direction === "down" ? "M0 0H12L6 8Z" : "M0 8H12L6 0Z"}
        fill="#ffffff"
      />
    </Svg>
  );
}
