import { router } from "expo-router";
import { useEffect, useState } from "react";
import { AppState, InteractionManager } from "react-native";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { ROUTES } from "@/constants/routes.constants";
import {
  type DeviceNotificationPermission,
  getDeviceNotificationPermission,
} from "@/lib/notifications";

import { claimNoticeSlot } from "../app-notice/noticeSlot";
import {
  hasShownReminderPrompt,
  isReminderPromptPending,
  markReminderPromptPending,
} from "./reminderPromptStorage";

export type ReminderPromptGateState = "pending" | "opened" | "skipped";

export function shouldOpenReminderPrompt(input: {
  permission: DeviceNotificationPermission;
  isPending: boolean;
  hasShown: boolean;
}): boolean {
  return (
    input.permission === "undetermined" && input.isPending && !input.hasShown
  );
}

// 슬롯은 실제로 띄우기로 정한 순간에만 차지한다 — 차지하고 안 띄우면 다른 안내가 막힌다.
async function openReminderPromptIfNeeded(): Promise<boolean> {
  if (isWeb || isShareExtension()) {
    return false;
  }
  try {
    const [permission, isPending, hasShown] = await Promise.all([
      getDeviceNotificationPermission(),
      isReminderPromptPending(),
      hasShownReminderPrompt(),
    ]);
    if (
      !shouldOpenReminderPrompt({ permission, isPending, hasShown }) ||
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

/** 스플래시가 걷힌 뒤·앱이 active 로 돌아올 때 판정한다. 첫 판정이 끝나면 opened/skipped. */
export function useReminderPromptGate({
  isVisible,
}: {
  isVisible: boolean;
}): ReminderPromptGateState {
  const [state, setState] = useState<ReminderPromptGateState>("pending");

  useEffect(
    function evaluateOnVisibleAndForeground() {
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
    [isVisible],
  );

  return state;
}

/**
 * 리마인드를 저장한 직후 부른다. 저장 시트가 iOS 네이티브 모달이라 닫히는 중에 push 하면
 * 새 시트가 그 뒤에 깔려서, 상호작용이 끝난 뒤에 띄운다.
 */
export async function requestReminderPrompt(): Promise<void> {
  if (isWeb || isShareExtension()) {
    return;
  }
  await markReminderPromptPending();
  InteractionManager.runAfterInteractions(() => {
    openReminderPromptIfNeeded();
  });
}
