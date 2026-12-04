import { router, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { ROUTES } from "@/constants/routes.constants";
import { claimNoticeSlot } from "@/features/app-notice/noticeSlot";
import { isNotificationPermissionAskable } from "@/lib/notifications";

import {
  hasShownReminderPrompt,
  isReminderPromptPending,
  markReminderPromptPending,
} from "./reminderPromptStorage";

export type ReminderPromptGateState = "pending" | "opened" | "skipped";

interface ReminderPromptInput {
  isAskable: boolean;
  isPending: boolean;
  hasShown: boolean;
}

// _layout.tsx 에서 sheetScreenOptions 로 등록한 루트 시트 라우트. 닫히는 중인 iOS 네이티브 모달 위에
// push 하면 새 시트가 그 뒤에 깔려서, 최상단이 시트가 아닐 때만 띄운다.
const SHEET_ROUTES = [
  "create-link",
  "create-folder",
  "edit-folder",
  "move-links",
  "app-install",
  "notification-prompt",
];

// 훅이 루트 내비게이션 상태를 따라 갱신한다 — requestReminderPrompt 같은 훅 밖 호출이 읽는다.
let isSheetOnTop = false;

export function shouldOpenReminderPrompt(input: ReminderPromptInput): boolean {
  return input.isAskable && input.isPending && !input.hasShown;
}

// 슬롯은 실제로 띄우기로 정한 순간에만 차지한다 — 차지하고 안 띄우면 다른 안내가 막힌다.
async function openReminderPromptIfNeeded(): Promise<boolean> {
  if (isWeb || isShareExtension() || isSheetOnTop) {
    return false;
  }
  try {
    const [isAskable, isPending, hasShown] = await Promise.all([
      isNotificationPermissionAskable(),
      isReminderPromptPending(),
      hasShownReminderPrompt(),
    ]);
    if (
      !shouldOpenReminderPrompt({ isAskable, isPending, hasShown }) ||
      !claimNoticeSlot("reminderPrompt")
    ) {
      return false;
    }
    router.push(ROUTES.NOTIFICATION_PROMPT);
    return true;
  } catch (error) {
    console.error("[reminder-prompt] 안내 판정 실패", error);
    return false;
  }
}

interface ReminderPromptGateOptions {
  isVisible: boolean;
}

/** 스플래시가 걷힌 뒤·앱이 active 로 돌아올 때 판정한다. 첫 판정이 끝나면 opened/skipped. */
export function useReminderPromptGate({
  isVisible,
}: ReminderPromptGateOptions): ReminderPromptGateState {
  const [state, setState] = useState<ReminderPromptGateState>("pending");
  const topRoute = useSegments()[0];
  const isTopSheet = SHEET_ROUTES.includes(topRoute);

  // 판정 effect 보다 먼저 선언해야 같은 커밋의 판정이 바뀐 값을 읽는다.
  useEffect(
    function syncSheetOnTop() {
      isSheetOnTop = isTopSheet;
      return () => {
        isSheetOnTop = false;
      };
    },
    [isTopSheet],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: isTopSheet 는 내비게이션 상태가 바뀔 때 다시 판정하려는 트리거다
  useEffect(
    function evaluateOnVisibleForegroundAndNavigation() {
      if (!isVisible) {
        return;
      }
      let isCancelled = false;
      const evaluate = async () => {
        const isOpened = await openReminderPromptIfNeeded();
        if (!isCancelled) {
          setState((prev) =>
            prev === "opened" || isOpened ? "opened" : "skipped",
          );
        }
      };
      evaluate();
      const subscription = AppState.addEventListener("change", (next) => {
        if (next === "active") {
          evaluate();
        }
      });
      return () => {
        isCancelled = true;
        subscription.remove();
      };
    },
    [isVisible, isTopSheet],
  );

  return state;
}

/** 리마인드를 저장한 직후 부른다. 시트가 최상단이면 닫혀서 내비게이션 상태가 바뀔 때 훅이 이어서 판정한다. */
export async function requestReminderPrompt(): Promise<void> {
  if (isWeb || isShareExtension()) {
    return;
  }
  await markReminderPromptPending();
  await openReminderPromptIfNeeded();
}
