import { X } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { ActionButton } from "../action-button/ActionButton";
import { Icon } from "../icon/Icon";
import { tv } from "../lib/tv";
import { Text } from "../text/Text";

export interface InlineNoticeAction {
  label: string;
  onPress: () => void;
}

export interface InlineNoticeProps {
  /** 20px 아이콘 요소(예: BellOffIcon). 시안 아이콘에 lucide 에 없는 채움형 글리프가 있어 요소로 받는다. */
  icon?: React.ReactElement;
  /** 한 줄 문구. description 이 있으면 제목이 된다. */
  message: string;
  /** 있으면 제목·설명 두 줄로 보이고, 액션은 36px Action Button 이 된다. */
  description?: string;
  action?: InlineNoticeAction;
  /** 있으면 우측 상단에 닫기 버튼을 둔다. */
  onDismiss?: () => void;
  /** 안내 폭이 440 미만이면 두 줄 문구 아래에 액션을 쌓는다(웹 전용). */
  isStackedWhenNarrow?: boolean;
}

// 닫기 버튼은 절대 위치라 흐름에서 자리를 차지하지 않는다 — 오른쪽 48 을 비워 내용과 겹치지 않게 한다.
const inlineNoticeStyles = tv({
  base: "flex-row items-center gap-2.5 rounded-2xl bg-background-list p-4",
  variants: {
    isDismissible: { true: "pr-12", false: "" },
    isStackedWhenNarrow: { true: "@container" },
  },
});

// 컨테이너 쿼리는 안쪽 여백을 뺀 폭을 본다 — 안내 폭 440 에서 좌 16 · 우 48 을 뺀 376 이 기준이다.
const noticeBodyStyles = tv({
  base: "flex-1 flex-row items-center gap-2.5",
  variants: {
    isStackedWhenNarrow: {
      true: "@max-[376px]:flex-col @max-[376px]:items-start @max-[376px]:gap-3",
    },
  },
});

// Figma Inline Notice(한 줄) · Inline Notice / Dismissible(두 줄): 화면·그룹 위에 띄우는 상태 안내 카드.
export function InlineNotice({
  icon,
  message,
  description,
  action,
  onDismiss,
  isStackedWhenNarrow,
}: InlineNoticeProps) {
  return (
    <View
      className={inlineNoticeStyles({
        isDismissible: onDismiss != null,
        isStackedWhenNarrow,
      })}
    >
      {icon}
      {description ? (
        <View
          testID="inline-notice-body"
          className={noticeBodyStyles({ isStackedWhenNarrow })}
        >
          <TwoLineMessage title={message} description={description} />
          {action ? (
            <ActionButton
              size="xsmall"
              className="shrink-0"
              onPress={action.onPress}
            >
              {action.label}
            </ActionButton>
          ) : null}
        </View>
      ) : (
        <Text variant="body-3" className="flex-1">
          {message}
        </Text>
      )}
      {action && !description ? <NoticeAction {...action} /> : null}
      {onDismiss ? <DismissButton onPress={onDismiss} /> : null}
    </View>
  );
}

interface TwoLineMessageProps {
  title: string;
  description: string;
}

// 한국어가 음절 단위로 끊기지 않게 웹은 keep-all, iOS 는 hangul-word 로 어절 단위 줄바꿈을 한다.
function TwoLineMessage({ title, description }: TwoLineMessageProps) {
  return (
    <View className="flex-1 gap-0.5">
      <Text
        variant="body-2-reading"
        className="web:break-keep font-pretendard-semibold"
        lineBreakStrategyIOS="hangul-word"
      >
        {title}
      </Text>
      <Text
        variant="caption-1"
        className="web:break-keep text-text-alternative tracking-[0px]"
        lineBreakStrategyIOS="hangul-word"
      >
        {description}
      </Text>
    </View>
  );
}

// 한 줄 변형의 액션. 노란색은 이 액션(Text Button primary)에만 쓴다.
function NoticeAction({ label, onPress }: InlineNoticeAction) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      // 시안: 터치 영역 최소 44px — 버튼 높이 20 + 위아래 12.
      hitSlop={12}
      className="shrink-0 items-center justify-center rounded-xl py-0.5 active:opacity-60"
    >
      <Text variant="label-2-semibold" className="text-action-primary">
        {label}
      </Text>
    </Pressable>
  );
}

function DismissButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="닫기"
      onPress={onPress}
      // 아이콘 20 + 사방 12 = 터치 44.
      hitSlop={12}
      className="absolute top-2 right-2 active:opacity-60"
    >
      <Icon
        iconNode={X}
        size={20}
        strokeWidth={1.25}
        className="text-icon-alternative"
      />
    </Pressable>
  );
}
