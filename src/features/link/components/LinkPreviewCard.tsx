import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Icon } from "@promise9/ui/icon/Icon";
import { Skeleton } from "@promise9/ui/skeleton/Skeleton";
import { Text } from "@promise9/ui/text/Text";
import { linkQueries } from "@shared/entities/link/link.queries";
import { isWebUrl } from "@shared/link/link.utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "lucide-react-native";
import {
  type ComponentType,
  type ReactNode,
  type RefAttributes,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Image,
  LayoutAnimation,
  Pressable,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";
import { CUSTOM_TITLE_MAX_LENGTH } from "@/features/link/link.contracts";
import { getDomain, normalizeCustomTitle } from "@/features/link/link.utils";
import { useWebTextareaAutoHeight } from "@/hooks/useWebTextareaAutoHeight";

import { TitleEditButton } from "./TitleEditButton";

const FALLBACK_TITLE = "제목을 불러오지 못했어요";
// 스켈레톤 최대 노출 시간(시안 정책) — 이후엔 도메인 폴백으로 전환한다.
const TIMEOUT_MS = 5000;
// 수정 상태 전환 200ms(시안 G-2). 공유 익스텐션 번들에도 들어가 Reanimated 대신 RN LayoutAnimation 을 쓴다.
const TITLE_EDIT_TRANSITION = LayoutAnimation.create(
  200,
  LayoutAnimation.Types.easeInEaseOut,
  LayoutAnimation.Properties.opacity,
);

export interface LinkPreviewCardProps {
  url: string;
  /**
   * true 면 셸(rounded·배경·testID)을 생략하고 내용만 렌더한다 — 상위가 다른 요소와
   * 하나의 카드로 합쳐 보여줄 때 쓴다(CreateLinkSheet 의 통합 프리뷰+URL 카드). 기본 false(기존 동작).
   */
  isBare?: boolean;
  /** 고친 제목 — null 이면 아직 손대지 않았다. */
  customTitle?: string | null;
  /** 주면 제목 수정(연필)을 켠다 — 저장 시트만 켜고 공유 시트는 끈다. */
  onChangeCustomTitle?: (value: string) => void;
  /**
   * 제목 입력 — gorhom 시트 안에서는 BottomSheetTextInput 을 넘긴다.
   * 이 카드는 공유 익스텐션 번들에도 들어가 gorhom 을 직접 import 하지 못한다.
   */
  TitleInput?: ComponentType<TextInputProps & RefAttributes<TextInput>>;
}

// 5초 타임아웃이 pending 상태를 직접 다뤄야 해 Suspense(useSuspenseQuery) 대신
// 명시적 상태 머신(useQuery)을 쓴다 — 프로젝트 기본은 Suspense 지만 이 카드만 예외.
export function LinkPreviewCard({
  url,
  isBare = false,
  customTitle = null,
  onChangeCustomTitle,
  TitleInput = TextInput,
}: LinkPreviewCardProps) {
  // 서버 미리보기는 http(s) 만 지원한다 — 앱 전용 링크는 요청 없이 주소 자체를 제목으로 보여준다.
  const isPreviewable = isWebUrl(url);
  const { data, isPending, isError, fetchStatus } = useQuery({
    ...linkQueries.preview(url),
    enabled: isPreviewable,
    refetchOnReconnect: "always", // 네트워크 복구 시 자동 재로딩(시안 정책)
    retry: false,
  });
  const [isTimedOut, setIsTimedOut] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const isReduceMotion = useReduceMotion();

  useEffect(
    function startPreviewTimeout() {
      setIsTimedOut(false);
      if (!isWebUrl(url)) return;
      const timer = setTimeout(() => setIsTimedOut(true), TIMEOUT_MS);
      return () => clearTimeout(timer);
    },
    [url],
  );

  if (url.length === 0) {
    return null;
  }

  // 오프라인이면 networkMode 기본값('online')에 의해 fetch 가 paused 된다 —
  // 시안 정책: 이 경우 스켈레톤 없이 즉시 폴백(복구 시 refetchOnReconnect 가 다시 채운다).
  const isPaused = fetchStatus === "paused";

  if (isPreviewable && isPending && !isTimedOut && !isPaused) {
    return <PreviewSkeleton isBare={isBare} />;
  }

  const preview = isPreviewable && !isError ? data : undefined;
  const originalTitle = preview?.title ?? null;
  const fallbackTitle = isPreviewable
    ? (getDomain(url) ?? FALLBACK_TITLE)
    : url;
  const thumbnailUrl = preview?.thumbnailUrl ?? null;

  const switchEditing = (next: boolean) => {
    if (isReduceMotion === false) {
      LayoutAnimation.configureNext(TITLE_EDIT_TRANSITION);
    }
    setIsEditing(next);
  };
  const startEditing = () => {
    // 늦게 온 제목이 고치던 글자를 덮지 않도록 처음 들어갈 때만 채운다.
    if (customTitle === null) {
      onChangeCustomTitle?.(normalizeCustomTitle(originalTitle));
    }
    switchEditing(true);
  };
  const finishEditing = () => switchEditing(false);

  if (onChangeCustomTitle && isEditing) {
    return (
      <PreviewShell isBare={isBare}>
        <View className="flex-1 gap-2">
          <View className="flex-row items-center gap-2">
            <ThumbnailSlot thumbnailUrl={thumbnailUrl} isSmall />
            <Text variant="caption-2" className="flex-1 text-text-alternative">
              제목 수정
            </Text>
            <TitleEditButton isEditing onPress={finishEditing} />
          </View>
          <TitleField
            Input={TitleInput}
            value={customTitle ?? ""}
            onChangeText={onChangeCustomTitle}
            onFinish={finishEditing}
            placeholder={originalTitle ?? "제목을 직접 적어보세요"}
          />
        </View>
      </PreviewShell>
    );
  }

  const title = (
    <PreviewTitle
      title={customTitle?.trim() || (originalTitle ?? fallbackTitle)}
    />
  );

  return (
    <PreviewShell isBare={isBare}>
      <ThumbnailSlot thumbnailUrl={thumbnailUrl} />
      {onChangeCustomTitle ? (
        <>
          {/* 제목 글자를 눌러도 수정한다 — 화면 읽기에는 옆 버튼 하나만 둔다. */}
          <Pressable
            accessible={false}
            onPress={startEditing}
            className="flex-1 self-stretch"
          >
            {title}
          </Pressable>
          <View className="self-start">
            <TitleEditButton isEditing={false} onPress={startEditing} />
          </View>
        </>
      ) : (
        title
      )}
    </PreviewShell>
  );
}

interface TitleFieldProps {
  Input: ComponentType<TextInputProps & RefAttributes<TextInput>>;
  value: string;
  onChangeText: (value: string) => void;
  onFinish: () => void;
  placeholder: string;
}

function TitleField({
  Input,
  value,
  onChangeText,
  onFinish,
  placeholder,
}: TitleFieldProps) {
  const inputRef = useRef<TextInput>(null);
  useWebTextareaAutoHeight(inputRef, value);

  return (
    <Input
      ref={inputRef}
      autoFocus
      multiline
      value={value}
      onChangeText={onChangeText}
      onBlur={onFinish}
      onSubmitEditing={onFinish}
      submitBehavior="blurAndSubmit"
      // react-native-web 은 submitBehavior 를 읽지 않아 Enter 가 줄바꿈이 된다 — 네이티브에선 submitBehavior 가 우선한다.
      blurOnSubmit
      returnKeyType="done"
      maxLength={CUSTOM_TITLE_MAX_LENGTH}
      // 비우면 원본 제목이 쓰인다는 것을 흐린 원본 제목으로 보여 준다(원본이 없으면 안내 문구).
      placeholder={placeholder}
      // placeholderTextColor 는 className 으로 못 받아 리터럴로 지정 — #ffffff4d = --color-opacity-white-30
      placeholderTextColor="#ffffff4d"
      accessibilityLabel="제목"
      className="w-full font-pretendard text-body-2-reading text-icon-normal web:outline-none"
      // iOS 상단 여백 이슈 우회 — MemoFieldBase 와 같다
      style={{ verticalAlign: "top", padding: 0 }}
    />
  );
}

function PreviewSkeleton({ isBare }: { isBare: boolean }) {
  return (
    <PreviewShell isBare={isBare}>
      <Skeleton testID="link-preview-skeleton" className="size-12 rounded-xl" />
      <View className="flex-1 gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
      </View>
    </PreviewShell>
  );
}

function PreviewShell({
  children,
  isBare,
}: {
  children: ReactNode;
  isBare: boolean;
}) {
  if (isBare) {
    return (
      <View className="w-full flex-row items-center gap-3">{children}</View>
    );
  }

  return (
    <View
      testID="link-preview-card"
      className="w-full flex-row items-center gap-3 rounded-2xl bg-opacity-white-10 p-3"
    >
      {children}
    </View>
  );
}

function PreviewTitle({ title }: { title: string }) {
  return (
    <View className="flex-1 justify-center">
      <Text
        variant="body-2-normal"
        numberOfLines={2}
        className="text-text-strong"
      >
        {title}
      </Text>
    </View>
  );
}

// 제목을 고치는 동안엔 48 → 20 으로 줄여 '제목 수정' 라벨 옆에 둔다(시안 G-2).
function ThumbnailSlot({
  thumbnailUrl,
  isSmall = false,
}: {
  thumbnailUrl: string | null;
  isSmall?: boolean;
}) {
  const sizeClassName = isSmall ? "size-5 rounded-md" : "size-12 rounded-xl";
  if (thumbnailUrl) {
    return (
      <Image
        testID="link-preview-thumbnail"
        source={{ uri: thumbnailUrl }}
        resizeMode="cover"
        className={`${sizeClassName} bg-background-thumbnail`}
      />
    );
  }

  return (
    <View
      testID="link-preview-placeholder"
      className={`${sizeClassName} items-center justify-center bg-background-thumbnail`}
    >
      <Icon
        iconNode={Link}
        size={isSmall ? 12 : 24}
        // 시안 선 2(24 기준) — 20 칸의 작은 아이콘은 같은 비율로 줄인다.
        strokeWidth={isSmall ? 1 : 2}
        className="text-text-assistive"
      />
    </View>
  );
}
