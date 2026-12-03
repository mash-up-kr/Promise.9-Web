jest.mock("@/lib/notifications", () => ({
  getDeviceNotificationPermission: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  hasShownReminderPrompt: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/lib/queryClient", () => ({
  queryClient: { ensureQueryData: jest.fn() },
}));
jest.mock("@shared/entities/user/user.notification.queries", () => ({
  notificationSettingsQueries: { detail: () => ({ queryKey: ["settings"] }) },
}));

import { getDeviceNotificationPermission } from "@/lib/notifications";
import { queryClient } from "@/lib/queryClient";
import {
  checkReminderUndeliverable,
  isReminderUndeliverable,
} from "./reminderDeliveryWarning";
import { hasShownReminderPrompt } from "./reminderPromptStorage";

describe("isReminderUndeliverable", () => {
  test.each([
    ["undetermined", false, true, true, false],
    ["undetermined", false, false, false, false],
    ["undetermined", true, false, false, true],
    ["undetermined", true, true, false, true],
    ["undetermined", true, false, true, false],
    ["granted", false, true, true, false],
    ["granted", false, false, false, true],
    ["granted", false, true, false, false],
    ["denied", false, true, true, false],
    ["denied", false, true, false, true],
    ["denied", false, false, false, true],
  ] as const)("권한 %s · 안내 노출 %s · push %s · email %s → %s", (permission, hasShownPrompt, push, email, expected) => {
    expect(
      isReminderUndeliverable({
        permission,
        hasShownPrompt,
        settings: { push, email },
      }),
    ).toBe(expected);
  });

  // 같은 저장에서 안내 시트(노출 전 undetermined)와 경고(노출 후 undetermined)는 동시에 뜨지 않는다.
  test.each([
    true,
    false,
  ])("undetermined · push 꺼짐 · email 꺼짐 · 안내 노출 %s → 안내 시트와 경고 중 하나만", (hasShownPrompt) => {
    const warns = isReminderUndeliverable({
      permission: "undetermined",
      hasShownPrompt,
      settings: { push: false, email: false },
    });
    const promptOpens = !hasShownPrompt;
    expect(warns).not.toBe(promptOpens);
  });
});

describe("checkReminderUndeliverable", () => {
  test("권한과 설정을 읽어 판정한다", async () => {
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("denied");
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderUndeliverable()).resolves.toBe(true);
  });

  test("설정을 못 읽으면 경고 없이 false", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("denied");
    jest
      .mocked(queryClient.ensureQueryData)
      .mockRejectedValue(new Error("network"));
    await expect(checkReminderUndeliverable()).resolves.toBe(false);
  });

  test("안내를 이미 보여 준 undetermined 는 email 이 꺼져 있으면 true", async () => {
    jest
      .mocked(getDeviceNotificationPermission)
      .mockResolvedValue("undetermined");
    jest.mocked(hasShownReminderPrompt).mockResolvedValueOnce(true);
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderUndeliverable()).resolves.toBe(true);
  });

  test("조회가 끝나지 않아도 제한 시간 뒤 false 로 끝난다", async () => {
    jest.useFakeTimers();
    jest
      .mocked(getDeviceNotificationPermission)
      .mockReturnValue(new Promise(() => {}));
    const result = checkReminderUndeliverable();
    await jest.advanceTimersByTimeAsync(2000);
    await expect(result).resolves.toBe(false);
    jest.useRealTimers();
  });
});
