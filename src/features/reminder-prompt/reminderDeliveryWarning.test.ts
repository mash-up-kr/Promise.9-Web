jest.mock("@/lib/notifications", () => ({
  getDeviceNotificationPermission: jest.fn(),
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

describe("isReminderUndeliverable", () => {
  test.each([
    ["undetermined", true, true, false],
    ["granted", true, true, false],
    ["granted", false, false, true],
    ["denied", true, true, false],
    ["denied", true, false, true],
    ["granted", false, true, false],
  ] as const)("권한 %s · push %s · email %s → %s", (permission, push, email, expected) => {
    expect(
      isReminderUndeliverable({ permission, settings: { push, email } }),
    ).toBe(expected);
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
});
