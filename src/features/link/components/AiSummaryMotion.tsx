import { Text } from "@promise9/ui/text/Text";
import MaskedView from "@react-native-masked-view/masked-view";
import { LinearGradient } from "expo-linear-gradient";
import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  type EasingFunction,
  type LayoutRectangle,
  StyleSheet,
  View,
} from "react-native";
import { AI_SUMMARY_MOTION } from "../link.constants";

// AI 요약 카드의 모션 조각 — 네이티브는 RN Animated + MaskedView, 웹은 AiSummaryMotion.web.tsx(CSS).
// isAnimated 가 false(동작 줄이기 · 설정을 읽기 전)면 움직이지 않는 모습만 그린다.
export interface MotionProps {
  isAnimated: boolean;
}

const TURN_EASING = Easing.inOut(Easing.ease);
// 네이티브 드라이버는 interpolate 의 easing 을 지원하지 않아 곡선을 12칸으로 나눠 준다. 마지막 칸은 쉼이다.
const TURN_STEPS = Array.from({ length: 13 }, (_, index) => index / 12);
const TURN_RATIO =
  AI_SUMMARY_MOTION.sparkleTurnMs / AI_SUMMARY_MOTION.sparkleCycleMs;
const TURN_RANGE = {
  inputRange: [...TURN_STEPS.map((step) => step * TURN_RATIO), 1],
  outputRange: [
    ...TURN_STEPS.map((step) => `${TURN_EASING(step) * 360}deg`),
    "360deg",
  ],
};
const REVEAL_EASING = Easing.bezier(0.2, 0, 0, 1);
const CLEAR_YELLOW = "rgba(255, 254, 102, 0)";
const SHINE = "#f2f2f4";
const CLEAR_SHINE = "rgba(242, 242, 244, 0)";

// 네이티브 반복은 애니메이션 하나만 돌릴 수 있어(sequence 는 JS 가 구간마다 다시 건다) 0→1 한 번을 반복하고
// 쉼 같은 구간은 interpolate 로 만든다(SkeletonBlock 과 같은 방식).
function useLoopProgress(
  isAnimated: boolean,
  duration: number,
  easing: EasingFunction = Easing.linear,
) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isAnimated) {
      progress.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration,
        easing,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, isAnimated, duration, easing]);
  return progress;
}

/** 카드 테두리(1px) — 빛이 yellow-300 → 주황으로 돌아간다. 부모는 rounded-[20px] 에 relative 여야 한다. */
export function GlowBorder({ isAnimated }: MotionProps) {
  const [layout, setLayout] = useState<LayoutRectangle | null>(null);
  const progress = useLoopProgress(isAnimated, AI_SUMMARY_MOTION.glowCycleMs);
  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  // 회전해도 카드 모서리까지 덮도록 대각선 길이의 정사각형을 돌린다.
  const side = layout ? Math.hypot(layout.width, layout.height) : 0;

  return (
    <MaskedView
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => setLayout(event.nativeEvent.layout)}
      // 테두리 모양만 남겨 카드 안쪽(반투명 배경)은 그대로 비친다.
      maskElement={
        <View className="flex-1 rounded-[20px] border border-white" />
      }
    >
      {isAnimated ? null : (
        <View
          style={{ flex: 1, backgroundColor: AI_SUMMARY_MOTION.ringColor }}
        />
      )}
      {isAnimated && layout ? (
        // ponytail: 네이티브엔 conic-gradient 가 없어 한쪽만 밝은 선형 그라데이션을 돌려 비슷하게 낸다.
        <Animated.View
          style={{
            position: "absolute",
            width: side,
            height: side,
            left: (layout.width - side) / 2,
            top: (layout.height - side) / 2,
            transform: [{ rotate }],
          }}
        >
          <LinearGradient
            colors={[
              CLEAR_YELLOW,
              CLEAR_YELLOW,
              AI_SUMMARY_MOTION.glowFrom,
              AI_SUMMARY_MOTION.glowTo,
            ]}
            locations={[0, 0.5, 0.8, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1 }}
          />
        </Animated.View>
      ) : null}
    </MaskedView>
  );
}

/** ✦ 를 세로축으로 1.2초 돌리고 0.9초 쉰다. */
export function SpinningSparkle({
  isAnimated,
  children,
}: PropsWithChildren<MotionProps>) {
  const progress = useLoopProgress(
    isAnimated,
    AI_SUMMARY_MOTION.sparkleCycleMs,
  );
  const rotateY = progress.interpolate(TURN_RANGE);
  return (
    <Animated.View style={{ transform: [{ perspective: 400 }, { rotateY }] }}>
      {children}
    </Animated.View>
  );
}

/** 요약 중 문구 — 글자 위로 빛 띠가 1.6초마다 지나간다. */
export function ShineText({
  isAnimated,
  children,
}: MotionProps & { children: string }) {
  const [width, setWidth] = useState(0);
  const progress = useLoopProgress(isAnimated, AI_SUMMARY_MOTION.shineCycleMs);
  const text = (
    <Text
      variant="heading-3-medium"
      className="text-text-neutral"
      numberOfLines={1}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {children}
    </Text>
  );
  if (!isAnimated) return text;

  const translateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-width, width],
  });
  return (
    <MaskedView
      // 빛 띠가 글자 모양 안에서만 보이게 같은 글을 마스크로 쓴다. 읽히는 글은 아래 text 하나다.
      maskElement={
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text variant="heading-3-medium" numberOfLines={1}>
            {children}
          </Text>
        </View>
      }
    >
      {text}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}
      >
        <LinearGradient
          colors={[CLEAR_SHINE, SHINE, CLEAR_SHINE]}
          locations={[0.25, 0.5, 0.75]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ flex: 1 }}
        />
      </Animated.View>
    </MaskedView>
  );
}

/** 완료된 요약 글이 위에서 아래로 800ms 동안 나타난다(200ms 뒤 시작). */
export function RevealMask({
  isAnimated,
  children,
}: MotionProps & { children: ReactNode }) {
  const [height, setHeight] = useState(0);
  const [isRevealed, setIsRevealed] = useState(!isAnimated);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isRevealed || height === 0) return;
    const reveal = Animated.timing(progress, {
      toValue: 1,
      duration: AI_SUMMARY_MOTION.revealMs,
      delay: AI_SUMMARY_MOTION.revealDelayMs,
      easing: REVEAL_EASING,
      useNativeDriver: true,
    });
    reveal.start(({ finished }) => {
      if (finished) setIsRevealed(true);
    });
    return () => reveal.stop();
  }, [isRevealed, height, progress]);

  if (isRevealed) return children;

  // 글 높이의 3배인 마스크(위 1/3 불투명 → 1/2 부터 투명)를 아래쪽이 보이는 데서 위쪽이 보이는 데로 올린다.
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-2 * height, 0],
  });
  return (
    <MaskedView
      maskElement={
        <Animated.View
          style={{
            height: height * 3,
            // 높이를 재기 전에는 글을 가려 둔다.
            opacity: height === 0 ? 0 : 1,
            transform: [{ translateY }],
          }}
        >
          <LinearGradient
            colors={["white", "white", "transparent", "transparent"]}
            locations={[0, 1 / 3, 0.5, 1]}
            style={{ flex: 1 }}
          />
        </Animated.View>
      }
    >
      <View onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
        {children}
      </View>
    </MaskedView>
  );
}
