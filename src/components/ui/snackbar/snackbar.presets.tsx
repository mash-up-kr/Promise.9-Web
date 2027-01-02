import { AlertCircleIcon } from "@promise9/ui/icon/AlertCircleIcon";
import { BellOffIcon } from "@promise9/ui/icon/BellOffIcon";
import { CheckCircleIcon } from "@promise9/ui/icon/CheckCircleIcon";
import { FrownIcon } from "@promise9/ui/icon/FrownIcon";
import { WifiOffIcon } from "@promise9/ui/icon/WifiOffIcon";

import type { SnackbarOptions } from "./SnackbarProvider";

// Figma Snackbar 4상태(성공·중복·실패·오프라인) 프리셋.
// Snackbar/SnackbarProvider 는 상태를 모르는 조합형 프리미티브라, 반복되는 상태별
// 아이콘·문구·액션 조합을 여기서 한 곳에 고정해 일관성을 지킨다.
export const snackbarPresets = {
  // onView 를 넘기면 "보기" 액션이 붙는다 (예: 폴더 이동 완료 → 옮긴 폴더 열기).
  success: (message: string, onView?: () => void): SnackbarOptions => ({
    message,
    icon: <CheckCircleIcon />,
    ...(onView && { action: { label: "보기", onPress: onView } }),
  }),
  undoable: (message: string, onUndo: () => void): SnackbarOptions => ({
    message,
    icon: <CheckCircleIcon />,
    action: { label: "되돌리기", onPress: onUndo },
  }),
  duplicate: (message: string, onView?: () => void): SnackbarOptions => ({
    message,
    icon: <AlertCircleIcon />,
    ...(onView && { action: { label: "보기", onPress: onView } }),
  }),
  // onRetry 를 넘기면 "다시 시도" 액션이 붙는다 — 같은 입력으로 다시 해도 소용없는 검증 실패엔 넘기지 않는다.
  failed: (message: string, onRetry?: () => void): SnackbarOptions => ({
    message,
    icon: <FrownIcon />,
    ...(onRetry && { action: { label: "다시 시도", onPress: onRetry } }),
  }),
  offline: (message: string, onRetry?: () => void): SnackbarOptions => ({
    message,
    icon: <WifiOffIcon />,
    ...(onRetry && { action: { label: "다시 시도", onPress: onRetry } }),
  }),
  // 설정 > 알림의 'OS 꺼짐' 안내와 같은 아이콘·색.
  notificationsOff: (
    message: string,
    onOpenSettings: () => void,
  ): SnackbarOptions => ({
    message,
    icon: <BellOffIcon />,
    action: { label: "설정", onPress: onOpenSettings },
  }),
};
