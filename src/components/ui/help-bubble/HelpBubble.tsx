import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { pointerEventsStyles } from "@promise9/ui/lib/pointerEvents";
import { type ReactNode, useMemo } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  Keyframe,
  ReduceMotion,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

const TAIL_WIDTH = 12;
const TAIL_HEIGHT = 8;
const APPEAR_MS = 200;
const APPEAR_EASING = Easing.bezier(0, 0, 0.15, 1);

// SEED Help Bubble 등장: 꼬리 끝 기준 scale 0.9→1 + opacity 0→1, 200ms, cubic-bezier(0,0,0.15,1).
// 동작 줄이기면 크기 변화 없이 opacity 만 바꾼다 — 그래서 Reanimated 의 System 대신 직접 고른다.
function createAppearing(delay: number, isScaled: boolean) {
  return new Keyframe({
    0: isScaled ? { opacity: 0, transform: [{ scale: 0.9 }] } : { opacity: 0 },
    100: isScaled
      ? { opacity: 1, transform: [{ scale: 1 }], easing: APPEAR_EASING }
      : { opacity: 1, easing: APPEAR_EASING },
  })
    .delay(delay)
    .duration(APPEAR_MS)
    .reduceMotion(ReduceMotion.Never);
}

export interface HelpBubbleProps {
  /** 꼬리가 말풍선 아래(대상이 아래)면 "down". 생략하면 꼬리 없이 그린다. left 는 말풍선 왼쪽에서 꼬리까지(px). */
  tail?: { direction: "up" | "down"; left: number };
  /** 등장 전에 기다리는 시간(ms) — 튜토리얼은 스포트라이트가 먼저 페이드한다. */
  delay?: number;
  children: ReactNode;
}

/** 흰 말풍선(시안 Help Bubble 721:13939). 내용 · 닫기 버튼 · 화면 읽기 처리는 쓰는 곳이 채운다. */
export function HelpBubble({ tail, delay = 0, children }: HelpBubbleProps) {
  const isReduceMotion = useReduceMotion();
  const appearing = useMemo(
    () => createAppearing(delay, isReduceMotion === false),
    [delay, isReduceMotion],
  );
  // 등장 애니메이션은 처음 그릴 때만 쓰인다 — 설정을 읽은 뒤에 그려야 동작 줄이기를 따른다(길어야 0.5초).
  if (isReduceMotion === null) return null;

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
        {children}
      </View>
      {tail?.direction === "down" && <Tail left={tail.left} direction="down" />}
    </Animated.View>
  );
}

/** 꼬리 폭 — 꼬리를 말풍선 가운데에 두려면 left 를 (폭 - HELP_BUBBLE_TAIL_WIDTH) / 2 로 준다. */
export const HELP_BUBBLE_TAIL_WIDTH = TAIL_WIDTH;

function Tail({ left, direction }: { left: number; direction: "up" | "down" }) {
  return (
    <Svg
      width={TAIL_WIDTH}
      height={TAIL_HEIGHT}
      style={[pointerEventsStyles.none, { marginLeft: left }]}
    >
      <Path
        d={direction === "down" ? "M0 0H12L6 8Z" : "M0 8H12L6 0Z"}
        fill="#ffffff"
      />
    </Svg>
  );
}
