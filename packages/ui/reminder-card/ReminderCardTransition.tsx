import {
  type PropsWithChildren,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Animated, Easing, type LayoutChangeEvent, View } from "react-native";

import { useReduceMotion } from "../hooks/useReduceMotion";
import { ReminderOffRow } from "./ReminderCard";

// className 을 그대로 받도록 NativeWind 가 감싼 View 로 애니메이티드 컴포넌트를 만든다(SkeletonBlock 과 같다).
const AnimatedView = Animated.createAnimatedComponent(View);

interface Transition {
  fromHeight: number;
  toHeight: number | null;
  outgoing: ReactNode;
}

/**
 * 리마인드 안내 줄 ↔ 카드 전환(시안 Smart Animate 250ms ease-out). 높이를 펼치거나 접으며 둘을 교차해 흐리게 한다.
 * iOS 공유 익스텐션에서도 쓰여 Reanimated 대신 RN Animated 로 그린다(shareExtension.bundle.test).
 * 높이는 레이아웃 속성이라 native driver 를 쓸 수 없다.
 */
export function ReminderCardTransition({ children }: PropsWithChildren) {
  const isOn = children != null && children !== false;
  const isReduceMotionEnabled = useReduceMotion();
  const progress = useRef(new Animated.Value(1)).current;
  const height = useRef(0);
  // 끌 때는 카드가 접히는 동안 남아 있어야 하는데 부모는 이미 카드를 그리지 않는다 — 마지막 카드를 기억한다.
  const lastCard = useRef<ReactNode>(children);
  const [previousIsOn, setPreviousIsOn] = useState(isOn);
  const [transition, setTransition] = useState<Transition | null>(null);

  // 바뀐 렌더에서 곧바로 전환을 세운다 — effect 로 미루면 새 내용이 한 프레임 전체 높이로 보인다.
  if (previousIsOn !== isOn) {
    setPreviousIsOn(isOn);
    // 높이를 아직 못 잰 첫 그리기·동작 줄이기(읽기 전 포함)는 바로 바꾼다.
    const shouldAnimate = isReduceMotionEnabled === false && height.current > 0;
    setTransition(
      shouldAnimate
        ? {
            fromHeight: height.current,
            toHeight: null,
            outgoing: isOn ? <ReminderOffRow /> : lastCard.current,
          }
        : null,
    );
  }

  useEffect(() => {
    if (isOn) lastCard.current = children;
  });

  useLayoutEffect(() => {
    if (transition) progress.setValue(0);
  }, [transition, progress]);

  const toHeight = transition?.toHeight ?? null;
  useEffect(() => {
    if (toHeight === null) return;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 250,
      easing: Easing.bezier(0, 0, 0.58, 1),
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished) setTransition(null);
    });
    return () => animation.stop();
  }, [toHeight, progress]);

  const incoming = isOn ? children : <ReminderOffRow />;
  const recordHeight = (event: LayoutChangeEvent) => {
    height.current = event.nativeEvent.layout.height;
  };
  // 전환 여부와 상관없이 같은 트리를 그린다 — 구조가 바뀌면 전환이 끝날 때 카드가 다시 마운트된다.
  return (
    <AnimatedView
      testID="reminder-card-transition"
      className={transition ? "overflow-hidden" : undefined}
      style={
        transition && {
          height:
            toHeight === null
              ? transition.fromHeight
              : progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [transition.fromHeight, toHeight],
                }),
        }
      }
      onLayout={recordHeight}
    >
      {transition && (
        <AnimatedView
          className="absolute inset-x-0 top-0"
          style={{
            opacity: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0],
            }),
            pointerEvents: "none",
          }}
        >
          {transition.outgoing}
        </AnimatedView>
      )}
      <AnimatedView
        testID="reminder-card-transition-incoming"
        style={{ opacity: transition ? progress : 1 }}
        onLayout={(event) => {
          const measured = event.nativeEvent.layout.height;
          setTransition((current) =>
            current && current.toHeight === null
              ? { ...current, toHeight: measured }
              : current,
          );
        }}
      >
        {incoming}
      </AnimatedView>
    </AnimatedView>
  );
}
