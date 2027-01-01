import { ANALYTICS_EVENTS } from "@shared/analytics/analytics.events";
import { useSegments } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  ReduceMotion,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import { useAnalytics } from "@/components/analytics/AnalyticsContext";
import { deferTitleEditHelp } from "@/features/link/titleEditHelpStorage";

import {
  TUTORIAL_ROLLED_COPY,
  TUTORIAL_STEP_COUNT,
  TUTORIAL_STEPS,
  TUTORIAL_TOUCH_RING,
  type TutorialStepConfig,
  type TutorialTargetKey,
} from "../tutorial.constants";
import { inflateRect, layoutBubble, type Rect } from "../tutorialLayout";
import {
  advanceTutorial,
  finishTutorial,
  type TutorialStep,
  useTutorialState,
} from "../tutorialStore";
import { getTutorialTarget } from "../tutorialTargets";
import { TargetProxy } from "./TargetProxy";
import { TutorialHelpBubble } from "./TutorialHelpBubble";

// 1·5단계는 홈 위(루트), 2~4단계는 iOS 네이티브 모달인 저장 시트 안에 그려야 보인다.
const SCOPE_STEPS = { root: [1, 5], sheet: [2, 3, 4] } as const;

// 단계 시작 시 백드롭·링 200ms(SEED enter), 끝낼 때 200ms(SEED exit 곡선).
const backdropIn = FadeIn.duration(200)
  .easing(Easing.bezier(0, 0, 0.15, 1))
  .reduceMotion(ReduceMotion.System);
const backdropOut = FadeOut.duration(200)
  .easing(Easing.bezier(0.35, 0, 0.35, 1))
  .reduceMotion(ReduceMotion.System);

// 저장 시트가 올라오는 중·홈 목록이 다시 그려질 때 대상이 움직여 주기적으로 다시 잰다.
const MEASURE_INTERVAL_MS = 250;

interface TutorialOverlayProps {
  scope: "root" | "sheet";
  /** 건너뛴 뒤 할 일 — 저장 시트는 저장 없이 닫는다. */
  onSkip?: () => void;
}

/** 루트(홈 단계) 스포트라이트가 지금 보이는지 — 안드로이드는 보일 때만 뒤 화면을 화면 읽기에서 숨긴다. */
export function useIsRootSpotlightVisible() {
  const { step } = useTutorialState();
  const topRoute = useSegments()[0];
  return SCOPE_STEPS.root.includes(step as 1 | 5) && topRoute === "(tabs)";
}

export function TutorialOverlay({ scope, onSkip }: TutorialOverlayProps) {
  const { step, hasRolled } = useTutorialState();
  const topRoute = useSegments()[0];
  const { trackEvent } = useAnalytics();

  useEffect(
    function finishWhenCardOpened() {
      if (scope === "root" && step === 5 && topRoute === "link") {
        // 카드로 연 이 상세에는 제목 수정 도움말을 띄우지 않고 다음 진입에 띄운다.
        deferTitleEditHelp();
        finishTutorial();
      }
    },
    [scope, step, topRoute],
  );

  const isOwnStep =
    step !== 0 && (SCOPE_STEPS[scope] as readonly number[]).includes(step);
  const isVisible = isOwnStep && (scope === "sheet" || topRoute === "(tabs)");
  if (!isVisible) return null;

  const skip = () => {
    trackEvent({
      event_name: ANALYTICS_EVENTS.COMPONENT_CLICKED,
      custom_data: {
        label: "tutorial.skip",
        screen_name: null,
        screen_view_id: null,
        step,
      },
    });
    finishTutorial();
    onSkip?.();
  };

  return (
    <Spotlight
      step={step}
      config={TUTORIAL_STEPS[step as Exclude<TutorialStep, 0>]}
      isRolled={step === 3 && hasRolled}
      onSkip={skip}
    />
  );
}

interface SpotlightProps {
  step: TutorialStep;
  config: TutorialStepConfig;
  isRolled: boolean;
  onSkip: () => void;
}

function Spotlight({ step, config, isRolled, onSkip }: SpotlightProps) {
  const containerRef = useRef<View>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const highlight = useTargetRect(containerRef, config.highlight);
  const touch = useTargetRect(containerRef, config.touch ?? config.highlight);

  useEffect(function blockAndroidBack() {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => true,
    );
    return () => subscription.remove();
  }, []);

  const highlightRing = highlight && inflateRect(highlight, config.ringPadding);
  const highlightRadius = config.targetRadius + config.ringPadding;
  const touchRing = config.touch
    ? touch && inflateRect(touch, TUTORIAL_TOUCH_RING.padding)
    : highlightRing;
  const bubble =
    highlightRing && touchRing && size.width > 0
      ? layoutBubble({
          placement: config.placement,
          highlightRing,
          touchRing,
          container: size,
        })
      : null;
  const copy = isRolled ? TUTORIAL_ROLLED_COPY : config;

  return (
    <Animated.View
      ref={containerRef}
      // 화면 읽기가 뒤 요소를 실행하지 못하게 — iOS 는 형제를 읽기 목록에서 뺀다(안드로이드는 뒤 콘텐츠 쪽에서 숨김).
      accessibilityViewIsModal
      entering={backdropIn}
      exiting={backdropOut}
      pointerEvents="box-none"
      className="absolute inset-0"
      onLayout={(event) => setSize(event.nativeEvent.layout)}
    >
      <Svg
        width={size.width}
        height={size.height}
        pointerEvents="none"
        style={{ position: "absolute" }}
      >
        <Path
          d={backdropPath(size, highlightRing, highlightRadius)}
          fillRule="evenodd"
          // opacity-black/black-70 — svg fill 은 className 토큰을 받지 못한다.
          fill="#000000b3"
        />
      </Svg>
      {highlightRing && <Ring rect={highlightRing} radius={highlightRadius} />}
      {config.touch && touchRing && (
        <Ring rect={touchRing} radius={TUTORIAL_TOUCH_RING.radius} />
      )}
      <TouchBlockers hole={touchRing} size={size} />
      <View
        pointerEvents="box-none"
        className="absolute"
        style={
          bubble
            ? {
                left: bubble.left,
                width: bubble.width,
                top: bubble.top,
                bottom: bubble.bottom,
                justifyContent:
                  bubble.bottom !== undefined ? "flex-end" : "flex-start",
              }
            : // 대상을 아직 못 찾았어도 건너뛸 수 있게 가운데 둔다.
              {
                left: 14,
                right: 14,
                top: 0,
                bottom: 0,
                justifyContent: "center",
              }
        }
      >
        <TutorialHelpBubble
          key={`${step}-${isRolled}`}
          stepLabel={`${step}/${TUTORIAL_STEP_COUNT}`}
          title={copy.title}
          description={copy.description}
          tail={
            bubble
              ? {
                  direction: bubble.bottom !== undefined ? "down" : "up",
                  left: bubble.tailLeft,
                }
              : undefined
          }
          onSkip={onSkip}
          onNext={isRolled ? () => advanceTutorial(3, 4) : undefined}
        />
      </View>
      {touch && (
        <TargetProxy
          targetKey={config.touch ?? config.highlight}
          label={config.targetLabel}
          rect={touch}
        />
      )}
    </Animated.View>
  );
}

/** 오버레이 기준 좌표로 대상을 잰다. 못 찾으면 null. */
function useTargetRect(
  containerRef: React.RefObject<View | null>,
  key: TutorialTargetKey,
): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(
    function measurePeriodically() {
      const measure = () => {
        const target = getTutorialTarget(key);
        const container = containerRef.current;
        if (!target || !container) {
          setRect(null);
          return;
        }
        container.measureInWindow((originX, originY) => {
          target.measureInWindow((x, y, width, height) => {
            if (width === 0 && height === 0) return;
            const next = { x: x - originX, y: y - originY, width, height };
            setRect((prev) => (isSameRect(prev, next) ? prev : next));
          });
        });
      };
      measure();
      const timer = setInterval(measure, MEASURE_INTERVAL_MS);
      return () => clearInterval(timer);
    },
    [containerRef, key],
  );

  return rect;
}

function isSameRect(a: Rect | null, b: Rect) {
  return (
    a !== null &&
    Math.round(a.x) === Math.round(b.x) &&
    Math.round(a.y) === Math.round(b.y) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  );
}

function backdropPath(
  size: { width: number; height: number },
  hole: Rect | null,
  radius: number,
) {
  const outer = `M0 0H${size.width}V${size.height}H0Z`;
  if (!hole) return outer;
  const { x, y, width: w, height: h } = hole;
  const r = Math.min(radius, w / 2, h / 2);
  return `${outer}M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

function Ring({ rect, radius }: { rect: Rect; radius: number }) {
  return (
    <View
      pointerEvents="none"
      className="absolute border-[1.5px] border-yellow-100"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
        borderRadius: Math.min(radius, rect.height / 2),
      }}
    />
  );
}

/** 구멍(누를 대상) 바깥 네 면만 터치를 삼킨다. 구멍을 아직 못 쟀으면 화면 전체를 막는다. */
function TouchBlockers({
  hole,
  size,
}: {
  hole: Rect | null;
  size: { width: number; height: number };
}) {
  const blocks: Rect[] = hole
    ? [
        { x: 0, y: 0, width: size.width, height: hole.y },
        {
          x: 0,
          y: hole.y + hole.height,
          width: size.width,
          height: size.height - hole.y - hole.height,
        },
        { x: 0, y: hole.y, width: hole.x, height: hole.height },
        {
          x: hole.x + hole.width,
          y: hole.y,
          width: size.width - hole.x - hole.width,
          height: hole.height,
        },
      ]
    : [{ x: 0, y: 0, width: size.width, height: size.height }];

  return blocks.map((block) => (
    <View
      key={`${block.x}-${block.y}`}
      accessible={false}
      importantForAccessibility="no"
      onStartShouldSetResponder={() => true}
      className="absolute"
      style={{
        left: block.x,
        top: block.y,
        width: Math.max(block.width, 0),
        height: Math.max(block.height, 0),
      }}
    />
  ));
}
