import { isWeb } from "@promise9/ui/constants/platform.constants";
import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Icon } from "@promise9/ui/icon/Icon";
import { Text } from "@promise9/ui/text/Text";
import type { LinkProcessingStatus } from "@shared/types/link.types";
import { Sparkle } from "lucide-react-native";
import { type PropsWithChildren, useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { AI_SUMMARY_MOTION } from "../link.constants";
import { getSummaryCardRemainingMs, shouldShowAiSummary } from "../link.utils";
import {
  GlowBorder,
  RevealMask,
  ShineText,
  SpinningSparkle,
} from "./AiSummaryMotion";

const EXPAND_EASING = Easing.bezier(0.4, 0, 0.2, 1);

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
  // 요약 중 카드를 이 화면에서 보고 있었을 때만 완료 전환을 보여 준다.
  const [wasPendingShown, setWasPendingShown] = useState(false);
  if (isPending && !isPendingExpired && !wasPendingShown) {
    setWasPendingShown(true);
  }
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

  if (isPending) {
    if (isPendingExpired) return null;
    return (
      <View className="px-5">
        <Animated.View style={{ opacity: leaveOpacity }}>
          <PendingCard
            message={
              hasTitle
                ? "핵심을 정리하고 있어요"
                : "링크 내용을 살펴보고 있어요"
            }
            isAnimated={isAnimated}
          />
        </Animated.View>
      </View>
    );
  }

  if (!shouldShowAiSummary(status, summary)) return null;
  return (
    <View className="px-5">
      <CompletedCard
        summary={summary ?? ""}
        isAnimated={isAnimated && wasPendingShown && !isPendingExpired}
      />
    </View>
  );
}

function PendingCard({
  message,
  isAnimated,
}: {
  message: string;
  isAnimated: boolean;
}) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={message}
      className="h-14 flex-row items-center gap-1.5 rounded-[20px] bg-opacity-white-05 px-4"
    >
      <GlowBorder isAnimated={isAnimated} />
      <SpinningSparkle isAnimated={isAnimated}>
        <SparkleIcon />
      </SpinningSparkle>
      <FadeIn key={message} isAnimated={isAnimated}>
        <ShineText isAnimated={isAnimated}>{message}</ShineText>
      </FadeIn>
    </View>
  );
}

// 단계 문구가 바뀌면(key) 새 문구를 흐린 데서 또렷하게 띄운다.
function FadeIn({
  isAnimated,
  children,
}: PropsWithChildren<{ isAnimated: boolean }>) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!isAnimated) return;
    opacity.setValue(0);
    const fadeIn = Animated.timing(opacity, {
      toValue: 1,
      duration: AI_SUMMARY_MOTION.fadeMs,
      useNativeDriver: !isWeb,
    });
    fadeIn.start();
    return () => {
      fadeIn.stop();
      opacity.setValue(1);
    };
  }, [isAnimated, opacity]);
  return (
    <Animated.View style={{ flexShrink: 1, opacity }}>{children}</Animated.View>
  );
}

function CompletedCard({
  summary,
  isAnimated,
}: {
  summary: string;
  isAnimated: boolean;
}) {
  const height = useRef(
    new Animated.Value(AI_SUMMARY_MOTION.pendingCardHeight),
  ).current;
  const [isExpanding, setIsExpanding] = useState(isAnimated);

  // 요약 중 카드 높이(56)에서 글 전체 높이까지 늘린다. 높이는 네이티브 드라이버가 못 다뤄 JS 로 돌린다.
  const expandTo = (contentHeight: number) => {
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
        className="gap-4 rounded-[20px] bg-opacity-white-05 p-4"
        onLayout={
          isExpanding
            ? (event) => expandTo(event.nativeEvent.layout.height)
            : undefined
        }
      >
        <View className="flex-row items-center gap-1.5">
          <SparkleIcon />
          <Text variant="heading-3">AI 요약으로 미리보기</Text>
        </View>
        <RevealMask isAnimated={isAnimated}>
          <Text variant="body-2-reading">{summary}</Text>
        </RevealMask>
      </View>
    </Animated.View>
  );
}
