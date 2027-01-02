import { ActionButton } from "@promise9/ui/action-button/ActionButton";
import { useReduceMotion } from "@promise9/ui/hooks/useReduceMotion";
import { Text } from "@promise9/ui/text/Text";
import type { PropsWithChildren, ReactNode } from "react";
import { createContext, useContext, useEffect, useRef } from "react";
import { Animated, Modal, Pressable, StyleSheet, View } from "react-native";
import { Dialog } from "@/components/ui/dialog/Dialog";
import { isWeb } from "@/constants/platform.constants";

import { createAlertDialog } from "./createAlertDialog";

// 오버레이 호스트 = RN Modal (gluestack Overlay 의 useRNModal 방식 · Popover 선례와 동일).
// 닫힘 시 언마운트해 잔여 렌더를 남기지 않는다.
// 가운데 정렬은 Dialog 에 맡긴다 — dim 은 아래 Backdrop 이 따로 그리므로 onDismiss 는 넘기지 않는다.
function Overlay({
  visible,
  onRequestClose,
  children,
}: {
  visible: boolean;
  onRequestClose: () => void;
  children: ReactNode;
}) {
  if (!visible) return null;
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onRequestClose}
    >
      <Dialog>{children}</Dialog>
    </Modal>
  );
}

function Backdrop({ onPress }: { onPress?: () => void }) {
  // 닫을 수 없는 대화상자에서는 아무 일도 안 하는 '닫기' 버튼이 스크린리더에 읽히지 않게 한다.
  if (!onPress) {
    return (
      <View style={StyleSheet.absoluteFill} className="bg-opacity-black-70" />
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="닫기"
      onPress={onPress}
      style={StyleSheet.absoluteFill}
      className="bg-opacity-black-70"
    />
  );
}

const Core = createAlertDialog({ Overlay, Backdrop });

// 시안 DeleteDialog 주석: enter opacity 0 + scale 0.86→1, spring 520/34 mass 0.7.
// (exit 스펙은 Modal 이 닫히며 즉시 언마운트되는 구조라 적용하지 않는다.)
// iOS 공유 익스텐션에서도 쓰여 Reanimated 대신 RN Animated 로 그린다(shareExtension.bundle.test).
const DIALOG_SPRING = { stiffness: 520, damping: 34, mass: 0.7 };
// className 을 그대로 받도록 NativeWind 가 감싼 View 로 애니메이티드 컴포넌트를 만든다.
const AnimatedView = Animated.createAnimatedComponent(View);

interface AlertDialogContentProps extends PropsWithChildren {
  /** null 이면 아직 설정을 읽지 못했다 — 읽을 때까지 등장을 미룬다. */
  isReduceMotionEnabled: boolean | null;
}

// Figma Alert Dialog: 플랫 gray-800 카드 + white-05 헤어라인 보더.
function AlertDialogContent({
  isReduceMotionEnabled,
  children,
}: AlertDialogContentProps) {
  const progress = useRef(
    new Animated.Value(isReduceMotionEnabled ? 1 : 0),
  ).current;

  useEffect(() => {
    if (isReduceMotionEnabled === null) return;
    if (isReduceMotionEnabled) {
      progress.setValue(1);
      return;
    }
    const enter = Animated.spring(progress, {
      toValue: 1,
      ...DIALOG_SPRING,
      // react-native-web 은 native driver 가 없어 켜면 경고만 남긴다.
      useNativeDriver: !isWeb,
    });
    enter.start();
    return () => enter.stop();
  }, [progress, isReduceMotionEnabled]);

  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.86, 1],
  });

  return (
    <AnimatedView
      accessibilityViewIsModal
      accessibilityRole="alert"
      style={{ opacity: progress, transform: [{ scale }] }}
      className="w-[304px] gap-5 overflow-hidden rounded-[36px] border border-opacity-white-05 bg-gray-800 px-4 pt-5 pb-4"
    >
      {children}
    </AnimatedView>
  );
}

type ActionsLayout = "row" | "column";

// 버튼이 자기가 놓인 방향을 알아야 한다 — 가로에선 폭을 나눠 갖고(flex-1), 세로에선 높이를 그대로 둔다.
const ActionsLayoutContext = createContext<ActionsLayout>("row");

export interface AlertDialogProps {
  isOpen: boolean;
  onClose: () => void;
  closeOnOverlayClick?: boolean;
  title: string;
  description?: string;
  /** 설명 최대 줄 수 — 주소처럼 길이를 알 수 없는 값을 보여줄 때 버튼이 화면 밖으로 밀려나지 않게. */
  descriptionNumberOfLines?: number;
  // 액션 버튼(들). 2개면 반반, 1개면 꽉 채운다.
  actions: ReactNode;
  /** 버튼이 3개라 한 줄에 들어가지 않을 때 column 으로 쌓는다. 기본 row. */
  actionsLayout?: ActionsLayout;
}

export function AlertDialog({
  isOpen,
  onClose,
  closeOnOverlayClick,
  title,
  description,
  descriptionNumberOfLines,
  actions,
  actionsLayout = "row",
}: AlertDialogProps) {
  // 닫혀 있을 때부터 읽어 두어야 열릴 때 등장 애니메이션을 건너뛸지 이미 안다.
  const isReduceMotionEnabled = useReduceMotion();

  return (
    <Core
      isOpen={isOpen}
      onClose={onClose}
      closeOnOverlayClick={closeOnOverlayClick}
    >
      <Core.Backdrop />
      <AlertDialogContent isReduceMotionEnabled={isReduceMotionEnabled}>
        <View className="w-full items-center gap-1">
          <Text
            variant="heading-3"
            className="w-full text-center tracking-[-0.16px]"
          >
            {title}
          </Text>
          {description ? (
            <Text
              variant="body-2-reading"
              numberOfLines={descriptionNumberOfLines}
              className="w-full text-center text-opacity-white-60"
            >
              {description}
            </Text>
          ) : null}
        </View>
        <View
          testID="alert-dialog-actions"
          className={
            actionsLayout === "column"
              ? "w-full gap-2"
              : "w-full flex-row gap-2"
          }
        >
          <ActionsLayoutContext.Provider value={actionsLayout}>
            {actions}
          </ActionsLayoutContext.Provider>
        </View>
      </AlertDialogContent>
    </Core>
  );
}

export interface AlertDialogButtonProps {
  label: string;
  variant: "primary" | "secondary" | "destructive";
  onPress: () => void;
  /** 진행 중(로그아웃 등) 중복 탭 방지. */
  disabled?: boolean;
}

// 시안 Action Button Medium 을 그대로 쓰고, 알림 액션이 늘 원하는 반반 배치(flex-1)만 얹는다.
// 스킨의 assistive 를 알림 문맥의 이름(secondary)으로만 바꿔 부른다.
const ACTION_VARIANT = {
  primary: "primary",
  secondary: "assistive",
  destructive: "destructive",
} as const;

export function AlertDialogButton({
  label,
  variant,
  onPress,
  disabled,
}: AlertDialogButtonProps) {
  const layout = useContext(ActionsLayoutContext);
  return (
    <ActionButton
      variant={ACTION_VARIANT[variant]}
      // 세로로 쌓은 버튼에 flex-1 을 주면 네이티브에서 높이가 무너진다.
      className={layout === "column" ? undefined : "flex-1"}
      onPress={onPress}
      disabled={disabled}
    >
      {label}
    </ActionButton>
  );
}
