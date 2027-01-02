import { isWeb } from "@promise9/ui/constants/platform.constants";
import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Icon } from "@promise9/ui/icon/Icon";
import { pointerEventsStyles } from "@promise9/ui/lib/pointerEvents";
import { Text } from "@promise9/ui/text/Text";
import type { LinkProcessingStatus } from "@shared/types/link.types";
import { Sparkle } from "lucide-react-native";
import {
  type PropsWithChildren,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import { AI_SUMMARY_MOTION } from "../link.constants";
import { getSummaryCardRemainingMs, shouldShowAiSummary } from "../link.utils";
import {
  GlowBorder,
  RevealMask,
  ShineText,
  SpinningSparkle,
} from "./AiSummaryMotion";

const EXPAND_EASING = Easing.bezier(0.4, 0, 0.2, 1);
const TEXT_ENTER_EASING = Easing.bezier(0.2, 0, 0, 1);

export interface AiSummarySectionProps {
  status: LinkProcessingStatus;
  summary: string | null;
  /** 제목(고친 제목 포함)이 있는지 — 요약 중 문구의 단계를 정한다 */
  hasTitle: boolean;
  /** 저장 시각 — 2분이 지나도 요약 중이면 카드를 숨긴다 */
  savedAt: string;
}

function SparkleIcon() {
  // fill 은 Icon 의 className→color 매핑 대상이 아니라 토큰 값을 리터럴로 맞춰준다
  return (
    <Icon
      iconNode={Sparkle}
      size={14}
      strokeWidth={2}
      className="text-icon-accent"
      fill="#FFFF66"
    />
  );
}

/**
 * AI 요약 영역(화면 가로 여백 포함). 실패·미지원(요약 없음)이면 그리지 않는다.
 * 요약 중에는 한 줄 카드로 단계 문구를 보여 주고, 저장 2분 뒤에도 요약 중이면 숨긴다(보던 중이면 흐려지며).
 */
export function AiSummarySection({
  status,
  summary,
  hasTitle,
  savedAt,
}: AiSummarySectionProps) {
  const isAnimated = useReduceMotion() === false;
  const isPending = status === "PENDING";
  const [isPendingExpired, setIsPendingExpired] = useState(
    () => getSummaryCardRemainingMs(savedAt) <= 0,
  );
  const leaveOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isPending || isPendingExpired) return;
    const timeout = setTimeout(
      () => {
        Animated.timing(leaveOpacity, {
          toValue: 0,
          duration: AI_SUMMARY_MOTION.fadeMs,
          useNativeDriver: !isWeb,
        }).start(() => setIsPendingExpired(true));
      },
      Math.max(0, getSummaryCardRemainingMs(savedAt)),
    );
    return () => clearTimeout(timeout);
  }, [isPending, isPendingExpired, savedAt, leaveOpacity]);

  if (isPending ? isPendingExpired : !shouldShowAiSummary(status, summary)) {
    return null;
  }
  return (
    <View className="px-5">
      <Animated.View style={{ opacity: isPending ? leaveOpacity : 1 }}>
        <SummaryCard
          message={
            hasTitle ? "핵심을 정리하고 있어요" : "링크 내용을 살펴보고 있어요"
          }
          summary={isPending ? null : summary}
          isAnimated={isAnimated}
        />
      </Animated.View>
    </View>
  );
}

// 요약 중과 완료를 한 카드로 그린다 — 요약 중 카드를 이 화면에서 보고 있었을 때만 완료 전환이 나온다.
function SummaryCard({
  message,
  summary,
  isAnimated,
}: {
  message: string;
  /** null 이면 요약 중 */
  summary: string | null;
  isAnimated: boolean;
}) {
  const isDone = summary !== null;
  const [wasDone, setWasDone] = useState(isDone);
  const [hasTransition, setHasTransition] = useState(false);
  const [isExpanding, setIsExpanding] = useState(false);
  if (isDone !== wasDone) {
    setWasDone(isDone);
    setHasTransition(isDone && isAnimated);
    setIsExpanding(isDone && isAnimated);
  }
  const height = useRef(new Animated.Value(0)).current;
  const glowOpacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!isExpanding) {
      glowOpacity.setValue(1);
      return;
    }
    Animated.timing(glowOpacity, {
      toValue: 0,
      duration: AI_SUMMARY_MOTION.glowLeaveMs,
      useNativeDriver: !isWeb,
    }).start();
  }, [isExpanding, glowOpacity]);

  // 요약 중 카드 높이에서 글 전체 높이까지 늘린다. 높이는 네이티브 드라이버가 못 다뤄 JS 로 돌린다.
  const handleContentLayout = (contentHeight: number) => {
    if (!isDone) {
      height.setValue(contentHeight);
      return;
    }
    if (!isExpanding) return;
    Animated.timing(height, {
      toValue: contentHeight,
      duration: AI_SUMMARY_MOTION.expandMs,
      easing: EXPAND_EASING,
      useNativeDriver: false,
    }).start(({ finished }) => {
      // 늘린 뒤엔 높이를 풀어 글자 크기 변경 등에도 맞춰 지게 한다.
      if (finished) setIsExpanding(false);
    });
  };

  return (
    <Animated.View
      style={
        isExpanding ? { height, overflow: "hidden", borderRadius: 20 } : null
      }
    >
      <View
        // 늘어나는 동안엔 바깥 높이에 매이지 않게 띄운다 — 그대로 두면 글이 지금 높이 안으로 잘려 재어진다.
        className={`gap-4 rounded-[20px] bg-opacity-white-05 p-4 ${isExpanding ? "absolute inset-x-0 top-0" : ""}`}
        onLayout={(event) =>
          handleContentLayout(event.nativeEvent.layout.height)
        }
        {...(isDone
          ? null
          : {
              accessible: true,
              accessibilityRole: "progressbar",
              accessibilityLabel: message,
            })}
      >
        <View className="flex-row items-center gap-1.5">
          <SpinningSparkle isAnimated={isAnimated && !isDone}>
            <SparkleIcon />
          </SpinningSparkle>
          <CardTitle
            message={message}
            isDone={isDone}
            isAnimated={isAnimated}
          />
        </View>
        {isDone ? (
          <RevealMask isAnimated={hasTransition}>
            <Text variant="body-2-reading">{summary}</Text>
          </RevealMask>
        ) : null}
      </View>
      {!isDone || isExpanding ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            pointerEventsStyles.none,
            { opacity: glowOpacity },
          ]}
        >
          <GlowBorder isAnimated={isAnimated} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

// 단계 문구 → 다음 단계 문구 · 완료 제목. 앞 문구가 사라지는 사이에 다음 문구가 나타난다.
function CardTitle({
  message,
  isDone,
  isAnimated,
}: {
  message: string;
  isDone: boolean;
  isAnimated: boolean;
}) {
  const title = isDone ? "AI 요약으로 미리보기" : message;
  const [shownTitle, setShownTitle] = useState(title);
  const [leavingMessage, setLeavingMessage] = useState<string | null>(null);
  if (title !== shownTitle) {
    setShownTitle(title);
    setLeavingMessage(isAnimated ? shownTitle : null);
  }

  return (
    <View className="flex-1 items-start">
      {leavingMessage !== null ? (
        <Fade
          key={`leaving-${leavingMessage}`}
          direction="out"
          onEnd={() => setLeavingMessage(null)}
        >
          <ShineText isAnimated={false}>{leavingMessage}</ShineText>
        </Fade>
      ) : null}
      <Fade key={title} direction={leavingMessage !== null ? "in" : "none"}>
        {isDone ? (
          <Text variant="heading-3">{title}</Text>
        ) : (
          <ShineText isAnimated={isAnimated}>{title}</ShineText>
        )}
      </Fade>
    </View>
  );
}

// direction 은 처음 그릴 때의 값만 쓴다 — 다음 문구는 key 를 바꿔 새로 그린다.
function Fade({
  direction,
  onEnd,
  children,
}: PropsWithChildren<{
  direction: "in" | "out" | "none";
  onEnd?: () => void;
}>) {
  const [initialDirection] = useState(direction);
  const isLeaving = initialDirection === "out";
  const opacity = useRef(
    new Animated.Value(initialDirection === "in" ? 0 : 1),
  ).current;
  const handleEnd = useEffectEvent(() => onEnd?.());

  useEffect(() => {
    if (initialDirection === "none") return;
    const fade = Animated.timing(opacity, {
      toValue: isLeaving ? 0 : 1,
      duration: isLeaving
        ? AI_SUMMARY_MOTION.textLeaveMs
        : AI_SUMMARY_MOTION.textEnterMs,
      delay: isLeaving ? 0 : AI_SUMMARY_MOTION.textEnterDelayMs,
      easing: isLeaving ? Easing.in(Easing.ease) : TEXT_ENTER_EASING,
      useNativeDriver: !isWeb,
    });
    fade.start(({ finished }) => {
      if (finished) handleEnd();
    });
    return () => fade.stop();
  }, [initialDirection, isLeaving, opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden={isLeaving}
      importantForAccessibility={isLeaving ? "no-hide-descendants" : "auto"}
      aria-hidden={isLeaving}
      style={isLeaving ? { position: "absolute", opacity } : { opacity }}
    >
      {children}
    </Animated.View>
  );
}
