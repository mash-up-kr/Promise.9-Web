import {
  type NotificationSettings,
  notificationSettingsQueries,
} from "@shared/entities/user/user.notification.queries";

import {
  type DeviceNotificationPermission,
  getDeviceNotificationPermission,
} from "@/lib/notifications";
import { queryClient } from "@/lib/queryClient";

export const REMINDER_UNDELIVERABLE_MESSAGE =
  "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요";

interface UndeliverableInput {
  permission: DeviceNotificationPermission;
  settings: NotificationSettings;
}

// undetermined 는 안내 시트가 곧 물을 것이라 경고에서 뺀다.
export function isReminderUndeliverable({
  permission,
  settings,
}: UndeliverableInput): boolean {
  return (
    permission !== "undetermined" &&
    !(permission === "granted" && settings.push) &&
    !settings.email
  );
}

// 저장 흐름으로 번지지 않게, 읽지 못하면 경고 없이 false.
export async function checkReminderUndeliverable(): Promise<boolean> {
  try {
    const [permission, settings] = await Promise.all([
      getDeviceNotificationPermission(),
      queryClient.ensureQueryData(notificationSettingsQueries.detail()),
    ]);
    return isReminderUndeliverable({ permission, settings });
  } catch (error) {
    console.error("[reminder] 알림 수신 상태 확인 실패", error);
    return false;
  }
}
