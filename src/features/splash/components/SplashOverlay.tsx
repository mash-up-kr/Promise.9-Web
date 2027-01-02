import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import {
  SPLASH_BODY_WOBBLE,
  SPLASH_FADE_OUT_MS,
  SPLASH_REAR_WOBBLE,
  type SplashWobble,
} from "../splash.constants";

const bodySource = require("@/assets/images/splash-motion-body.png");
const rearSource = require("@/assets/images/splash-motion-rear.png");

// 네이티브 스플래시(app.json imageWidth)와 같은 크기·위치여야 이어질 때 튀지 않는다.
const MASCOT_SIZE = 180;
const mascotSizeStyle = { width: MASCOT_SIZE, height: MASCOT_SIZE };

const WOBBLE_EASING = Easing.bezier(0.37, 0, 0.63, 1);

function createWobble({ startMs, steps }: SplashWobble, waitedMs: number) {
  return withDelay(
    startMs - waitedMs,
    withSequence(
      ...steps.map(({ degrees, durationMs }) =>
        withTiming(degrees, { duration: durationMs, easing: WOBBLE_EASING }),
      ),
    ),
  );
}

interface SplashOverlayProps {
  isFadingOut: boolean;
}

/**
 * 네이티브 스플래시와 동일한 화면을 JS 로 이어 그리는 오버레이 — 캐릭터가 표시되면
 * 네이티브 스플래시를 걷어내고(전환 무봉합) 딩동 흔들기를 한 번 보여준다.
 * 페이드 아웃(0.3초, ease-out)은 expo-splash-screen 이 iOS 밖에서 지원하지
 * 않아 여기서 직접 그린다.
 */
export function SplashOverlay({ isFadingOut }: SplashOverlayProps) {
  // 비동기로 읽는 공용 useReduceMotion 은 시작이 그만큼 밀려 1초 안에 못 끝난다 — 앱 시작 시점 값을 바로 읽는다.
  const isReducedMotion = useReducedMotion();
  const [isBodyReady, setIsBodyReady] = useState(false);
  const [isRearReady, setIsRearReady] = useState(false);
  const isMascotReady = isBodyReady && isRearReady;
  const [mountedAt] = useState(() => Date.now());

  const opacity = useSharedValue(1);
  const bodyDegrees = useSharedValue(0);
  const rearDegrees = useSharedValue(0);

  useEffect(() => {
    // 이미지 이벤트가 오지 않아도 페이드 전에는 걷는다 — 남으면 네이티브 스플래시가 앱을 계속 덮는다.
    if (isMascotReady || isFadingOut) {
      SplashScreen.hideAsync();
    }
  }, [isMascotReady, isFadingOut]);

  useEffect(() => {
    if (isMascotReady && !isReducedMotion) {
      // 최소 노출 1초와 같은 시계로 맞춘다 — 이미지를 기다린 만큼 앞의 정지 구간을 줄여야 페이드 전에 멈춘다.
      const waitedMs = Math.min(
        Date.now() - mountedAt,
        SPLASH_BODY_WOBBLE.startMs,
      );
      bodyDegrees.value = createWobble(SPLASH_BODY_WOBBLE, waitedMs);
      rearDegrees.value = createWobble(SPLASH_REAR_WOBBLE, waitedMs);
    }
  }, [isMascotReady, isReducedMotion, mountedAt, bodyDegrees, rearDegrees]);

  useEffect(() => {
    if (isFadingOut) {
      opacity.value = withTiming(0, {
        duration: SPLASH_FADE_OUT_MS,
        easing: Easing.out(Easing.ease),
      });
    }
  }, [isFadingOut, opacity]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${bodyDegrees.value}deg` }],
  }));
  const rearStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rearDegrees.value}deg` }],
  }));

  return (
    <Animated.View
      testID="splash-overlay"
      className="absolute inset-0 items-center justify-center bg-background-base"
      style={fadeStyle}
      pointerEvents={isFadingOut ? "none" : "auto"}
    >
      <Animated.View
        style={[
          mascotSizeStyle,
          { transformOrigin: SPLASH_BODY_WOBBLE.pivot },
          bodyStyle,
        ]}
      >
        <Image
          testID="splash-mascot-body"
          source={bodySource}
          style={mascotSizeStyle}
          onDisplay={() => setIsBodyReady(true)}
          onError={() => setIsBodyReady(true)}
        />
        <Animated.View
          className="absolute inset-0"
          style={[{ transformOrigin: SPLASH_REAR_WOBBLE.pivot }, rearStyle]}
        >
          <Image
            testID="splash-mascot-rear"
            source={rearSource}
            style={mascotSizeStyle}
            onDisplay={() => setIsRearReady(true)}
            onError={() => setIsRearReady(true)}
          />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}
