let mockIsWeb = false;
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockIsWeb;
  },
}));
jest.mock("@/lib/notifications", () => ({
  getDeviceNotificationPermission: jest.fn(),
  isNotificationPermissionAskable: jest.fn().mockResolvedValue(false),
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

import {
  claimNoticeSlot,
  resetNoticeSlotForTest,
} from "@/features/app-notice/noticeSlot";
import {
  getDeviceNotificationPermission,
  isNotificationPermissionAskable,
} from "@/lib/notifications";
import { queryClient } from "@/lib/queryClient";

import {
  checkReminderDelivery,
  isReminderUndeliverable,
} from "./reminderDeliveryWarning";
import { hasShownReminderPrompt } from "./reminderPromptStorage";

beforeEach(() => {
  resetNoticeSlotForTest();
  mockIsWeb = false;
});

describe("isReminderUndeliverable", () => {
  // 안드로이드 13+ 은 묻기 전에도 denied 로 보인다 — 예외는 권한 상태가 아니라 물을 수 있는지로 가른다.
  test.each([
    ["undetermined", true, false, true, true, false],
    ["undetermined", true, false, false, false, false],
    ["undetermined", true, true, false, false, true],
    ["undetermined", true, true, true, false, true],
    ["undetermined", true, true, false, true, false],
    ["denied", true, false, false, false, false],
    ["denied", true, true, false, false, true],
    ["granted", false, false, true, true, false],
    ["granted", false, false, false, false, true],
    ["granted", false, false, true, false, false],
    ["denied", false, false, true, true, false],
    ["denied", false, false, true, false, true],
    ["denied", false, false, false, false, true],
  ] as const)("권한 %s · 물을 수 있음 %s · 안내 노출 %s · push %s · email %s → %s", (permission, isAskable, hasShownPrompt, push, email, expected) => {
    expect(
      isReminderUndeliverable({
        permission,
        isAskable,
        hasShownPrompt,
        slotOwner: null,
        settings: { push, email },
      }),
    ).toBe(expected);
  });

  // 웹은 기기 권한이 늘 denied 라, 계정 푸시가 켜져 있으면 휴대폰 앱으로 받을 수 있다고 본다.
  test.each([
    [true, true, false],
    [true, false, false],
    [false, true, false],
    [false, false, true],
  ] as const)("웹 · push %s · email %s → %s", (push, email, expected) => {
    mockIsWeb = true;
    expect(
      isReminderUndeliverable({
        permission: "denied",
        isAskable: false,
        hasShownPrompt: false,
        slotOwner: null,
        settings: { push, email },
      }),
    ).toBe(expected);
  });

  // 실행당 안내는 하나라 다른 안내가 슬롯을 차지했으면 이번 실행에 안내 시트가 뜨지 않는다.
  test.each([
    [null, false],
    ["reminderPrompt", false],
    // 튜토리얼은 끝날 때 슬롯을 알림 안내에 넘긴다.
    ["tutorial", false],
    ["recommendedUpdate", true],
    ["forceUpdate", true],
  ] as const)("물을 수 있고 안내 전 · email 꺼짐 · 슬롯 주인 %s → %s", (slotOwner, expected) => {
    expect(
      isReminderUndeliverable({
        permission: "undetermined",
        isAskable: true,
        hasShownPrompt: false,
        slotOwner,
        settings: { push: true, email: false },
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
      isAskable: true,
      hasShownPrompt,
      slotOwner: null,
      settings: { push: false, email: false },
    });
    const promptOpens = !hasShownPrompt;
    expect(warns).not.toBe(promptOpens);
  });
});

describe("checkReminderDelivery", () => {
  afterEach(() => jest.useRealTimers());

  test("안드로이드 13+ 에서 묻기 전이라 denied 여도 안내가 곧 물을 수 있으면 안내 차례로 본다", async () => {
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("denied");
    jest.mocked(isNotificationPermissionAskable).mockResolvedValueOnce(true);
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderDelivery()).resolves.toBe("promptComing");
  });

  test("권한과 설정을 읽어 판정한다", async () => {
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("denied");
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderDelivery()).resolves.toBe("undeliverable");
  });

  test("권한이 이미 허용돼 푸시를 받으면 안내 차례가 아니고 수신 가능", async () => {
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("granted");
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderDelivery()).resolves.toBe("deliverable");
  });

  test("설정을 못 읽으면 경고 없이 수신 가능으로 본다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.mocked(getDeviceNotificationPermission).mockResolvedValue("denied");
    jest
      .mocked(queryClient.ensureQueryData)
      .mockRejectedValue(new Error("network"));
    await expect(checkReminderDelivery()).resolves.toBe("deliverable");
  });

  test("권장 업데이트가 슬롯을 차지했으면 물을 수 있고 안내 전이어도 email 이 꺼져 있으면 수신 불가", async () => {
    claimNoticeSlot("recommendedUpdate");
    jest
      .mocked(getDeviceNotificationPermission)
      .mockResolvedValue("undetermined");
    jest.mocked(isNotificationPermissionAskable).mockResolvedValueOnce(true);
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderDelivery()).resolves.toBe("undeliverable");
  });

  test("안내를 이미 보여 준 undetermined 는 email 이 꺼져 있으면 수신 불가", async () => {
    jest
      .mocked(getDeviceNotificationPermission)
      .mockResolvedValue("undetermined");
    jest.mocked(isNotificationPermissionAskable).mockResolvedValueOnce(true);
    jest.mocked(hasShownReminderPrompt).mockResolvedValueOnce(true);
    jest
      .mocked(queryClient.ensureQueryData)
      .mockResolvedValue({ push: true, email: false });
    await expect(checkReminderDelivery()).resolves.toBe("undeliverable");
  });

  test("조회가 끝나지 않아도 제한 시간 뒤 수신 가능으로 끝난다", async () => {
    jest.useFakeTimers();
    jest
      .mocked(getDeviceNotificationPermission)
      .mockReturnValue(new Promise(() => {}));
    const result = checkReminderDelivery();
    await jest.advanceTimersByTimeAsync(2000);
    await expect(result).resolves.toBe("deliverable");
  });
});
