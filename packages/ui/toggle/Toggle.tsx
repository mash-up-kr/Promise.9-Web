import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, View } from "react-native";

import { isWeb } from "../constants/platform.constants";
import { useReduceMotion } from "../hooks/useReduceMotion";

// Figma Toggle Switch: 44×24 pill. RN Switch 는 플랫폼별 렌더가 달라 시안(트랙 On=gray-50/
// Off=gray-400, 노브 On=20px/Off=16px 모두 gray-800)을 표현할 수 없어 직접 그린다.
// 전환은 시안 Smart Animate(200ms ease-out) — 노브는 20px 하나를 옮기고 줄여(중심 x 12→32, 16→20px),
// 트랙 색은 켜짐 색 레이어를 겹쳐 흐리게 해 transform·opacity 만으로 네이티브 드라이버에서 돈다.
const KNOB_TRAVEL = 20;
const KNOB_OFF_SCALE = 0.8;
// className 을 그대로 받도록 NativeWind 가 감싼 View 로 애니메이티드 컴포넌트를 만든다(SkeletonBlock 과 같다).
const AnimatedView = Animated.createAnimatedComponent(View);

export interface ToggleTrackProps {
  isOn: boolean;
}

// 누르기 동작 없는 그림만 — 행 전체가 스위치인 ListRow 처럼 바깥 Pressable 이 동작을 갖는 곳에서 쓴다.
export function ToggleTrack({ isOn }: ToggleTrackProps) {
  const isReduceMotionEnabled = useReduceMotion();
  const progress = useRef(new Animated.Value(isOn ? 1 : 0)).current;
  // 동작 줄이기 설정이 읽혀도 값이 그대로면 다시 움직이지 않게 마지막 값을 기억한다.
  const previousIsOn = useRef(isOn);

  useEffect(() => {
    if (previousIsOn.current === isOn) return;
    previousIsOn.current = isOn;
    const toValue = isOn ? 1 : 0;
    // 설정을 읽기 전(null)에도 바로 바꾼다 — 동작 줄이기 사용자에게 움직임이 보이지 않게.
    if (isReduceMotionEnabled !== false) {
      progress.setValue(toValue);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue,
      duration: 200,
      easing: Easing.bezier(0, 0, 0.58, 1),
      // react-native-web 은 native driver 가 없어 켜면 경고만 남긴다.
      useNativeDriver: !isWeb,
    });
    animation.start();
    return () => animation.stop();
  }, [isOn, isReduceMotionEnabled, progress]);

  return (
    <View className="h-6 w-11 flex-row items-center rounded-full bg-gray-400 p-0.5">
      <AnimatedView
        className="absolute inset-0 rounded-full bg-gray-50"
        style={{ opacity: progress }}
      />
      <AnimatedView
        className="size-5 rounded-full bg-gray-800"
        style={{
          transform: [
            {
              translateX: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, KNOB_TRAVEL],
              }),
            },
            {
              scale: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [KNOB_OFF_SCALE, 1],
              }),
            },
          ],
        }}
      />
    </View>
  );
}

export interface ToggleProps {
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel?: string;
}

export function Toggle({ value, onChange, accessibilityLabel }: ToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      // react-native-web 은 accessibilityState 를 aria 속성으로 내보내지 않는다.
      aria-checked={value}
      hitSlop={8}
      onPress={() => onChange(!value)}
      // 웹 포커스 테두리가 트랙 모양(알약)을 따르게 한다.
      className="rounded-full"
    >
      <ToggleTrack isOn={value} />
    </Pressable>
  );
}
