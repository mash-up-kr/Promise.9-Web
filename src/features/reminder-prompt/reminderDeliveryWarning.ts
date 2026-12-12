import {
  type NotificationSettings,
  notificationSettingsQueries,
} from "@shared/entities/user/user.notification.queries";

import { isWeb } from "@/constants/platform.constants";
import {
  getNoticeSlotOwner,
  type NoticeKind,
} from "@/features/app-notice/noticeSlot";
import {
  type DeviceNotificationPermission,
  getDeviceNotificationPermission,
  isNotificationPermissionAskable,
} from "@/lib/notifications";
import { queryClient } from "@/lib/queryClient";

import { hasShownReminderPrompt } from "./reminderPromptStorage";

// 조회가 늦어도 저장 스낵바가 사라지지 않게 이 시간까지만 기다린다.
const CHECK_TIMEOUT_MS = 1500;

export const REMINDER_UNDELIVERABLE_MESSAGE =
  "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요";

export type ReminderDeliveryStatus =
  | "promptComing"
  | "undeliverable"
  | "deliverable";

interface UndeliverableInput {
  permission: DeviceNotificationPermission;
  isAskable: boolean;
  settings: NotificationSettings;
  hasShownPrompt: boolean;
  slotOwner: NoticeKind | null;
}

// 이미 보여 줬거나(나중에) 이번 실행 슬롯을 다른 안내가 차지했으면 더 올 팝업이 없다. 튜토리얼은 끝나면 슬롯을 넘긴다.
function isReminderPromptComing({
  isAskable,
  hasShownPrompt,
  slotOwner,
}: UndeliverableInput): boolean {
  return (
    isAskable &&
    !hasShownPrompt &&
    (slotOwner === null ||
      slotOwner === "reminderPrompt" ||
      slotOwner === "tutorial")
  );
}

// 물을 수 있으면 안내 시트가 곧 물을 것이라 경고에서 뺀다.
export function isReminderUndeliverable(input: UndeliverableInput): boolean {
  const { permission, settings } = input;
  if (isReminderPromptComing(input)) return false;
  // 웹은 기기 권한이 늘 denied 다 — 계정 푸시가 켜져 있으면 서버가 등록된 휴대폰으로 보낸다.
  if (isWeb) return !settings.push && !settings.email;
  return !(permission === "granted" && settings.push) && !settings.email;
}

// 저장 흐름으로 번지지 않게, 읽지 못하거나 늦으면 경고 없이 deliverable.
export async function checkReminderDelivery(): Promise<ReminderDeliveryStatus> {
  try {
    const check = Promise.all([
      getDeviceNotificationPermission(),
      isNotificationPermissionAskable(),
      queryClient.ensureQueryData(notificationSettingsQueries.detail()),
      hasShownReminderPrompt(),
    ]).then(([permission, isAskable, settings, hasShownPrompt]) => {
      const input = {
        permission,
        isAskable,
        settings,
        hasShownPrompt,
        slotOwner: getNoticeSlotOwner(),
      };
      if (isReminderPromptComing(input)) return "promptComing" as const;
      return isReminderUndeliverable(input) ? "undeliverable" : "deliverable";
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<ReminderDeliveryStatus>((resolve) => {
      timer = setTimeout(() => resolve("deliverable"), CHECK_TIMEOUT_MS);
    });
    try {
      return await Promise.race([check, timeout]);
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    console.error("[reminder] 알림 수신 상태 확인 실패", error);
    return "deliverable";
  }
}
