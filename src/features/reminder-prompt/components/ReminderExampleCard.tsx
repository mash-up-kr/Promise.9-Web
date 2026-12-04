import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Text } from "@promise9/ui/text/Text";
import { useEffect, useState } from "react";
import { Image, View } from "react-native";
import Animated, {
  Easing,
  Keyframe,
  ReduceMotion,
} from "react-native-reanimated";

import {
  EXAMPLE_CARD_COPY,
  EXAMPLE_MOTION,
  EXAMPLE_TITLES,
} from "../reminderPrompt.constants";

const APP_ICON = require("@/assets/images/icon-small.png");

const ROTATION_STEPS = EXAMPLE_TITLES.length * EXAMPLE_MOTION.rounds;
const STEP_MS = EXAMPLE_MOTION.holdMs + EXAMPLE_MOTION.slideMs;
const TITLE_HEIGHT = 18;

// 불투명도가 먼저 끝난다 — 위치 이동(0.5초) 중 투명도 구간(0.35초)의 비율.
const FADE_END_PERCENT = Math.round(
  (EXAMPLE_MOTION.appearFadeMs / EXAMPLE_MOTION.appearSlideMs) * 100,
);

const easeOut = Easing.out(Easing.ease);

const appearing = new Keyframe({
  0: { opacity: 0, transform: [{ translateY: -EXAMPLE_MOTION.appearSlidePx }] },
  [FADE_END_PERCENT]: { opacity: 1, easing: easeOut },
  100: { opacity: 1, transform: [{ translateY: 0 }], easing: easeOut },
})
  .delay(EXAMPLE_MOTION.appearDelayMs)
  .duration(EXAMPLE_MOTION.appearSlideMs)
  .reduceMotion(ReduceMotion.System);

const titleIn = new Keyframe({
  0: { transform: [{ translateY: TITLE_HEIGHT }], opacity: 0 },
  100: { transform: [{ translateY: 0 }], opacity: 1, easing: easeOut },
})
  .duration(EXAMPLE_MOTION.slideMs)
  .reduceMotion(ReduceMotion.System);

const titleOut = new Keyframe({
  0: { transform: [{ translateY: 0 }], opacity: 1 },
  100: {
    transform: [{ translateY: -TITLE_HEIGHT }],
    opacity: 0,
    easing: easeOut,
  },
})
  .duration(EXAMPLE_MOTION.slideMs)
  .reduceMotion(ReduceMotion.System);

/** 리마인드 푸시가 어떻게 보이는지 보여 주는 예시 알림 — 본문 제목이 3바퀴 돌고 첫 제목에서 멈춘다. */
export function ReminderExampleCard() {
  const isReduceMotion = useReduceMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (isReduceMotion !== false || step >= ROTATION_STEPS) return;
    const timer = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [isReduceMotion, step]);

  // 도는 중에 동작 줄이기가 켜져도 첫 제목으로 돌아가 멈춘다.
  const title = isReduceMotion
    ? EXAMPLE_TITLES[0]
    : EXAMPLE_TITLES[step % EXAMPLE_TITLES.length];

  return (
    <Animated.View
      entering={appearing}
      accessible
      accessibilityLabel={`${EXAMPLE_CARD_COPY.appName} 알림 예시, ${EXAMPLE_CARD_COPY.title}`}
      className="flex-row items-center gap-2.5 rounded-[20px] border border-transparent bg-gray-700 px-3.5 py-3"
    >
      <Image source={APP_ICON} className="size-9 rounded-[10px]" />
      <View className="flex-1 gap-0.5">
        <View className="flex-row justify-between">
          <Text variant="label-2-semibold" className="text-text-strong">
            {EXAMPLE_CARD_COPY.appName}
          </Text>
          <Text variant="caption-2" className="text-text-alternative">
            {EXAMPLE_CARD_COPY.time}
          </Text>
        </View>
        <Text variant="body-3">{EXAMPLE_CARD_COPY.title}</Text>
        {/* 회전하는 예시 제목은 스크린리더가 읽지 않는다 — 카드 라벨이 대신한다. */}
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: TITLE_HEIGHT }}
          className="overflow-hidden"
        >
          <Animated.View
            key={title}
            entering={step > 0 ? titleIn : undefined}
            exiting={titleOut}
            className="absolute inset-x-0"
          >
            <Text variant="body-3" className="text-text-alternative">
              {title}
            </Text>
          </Animated.View>
        </View>
      </View>
    </Animated.View>
  );
}
