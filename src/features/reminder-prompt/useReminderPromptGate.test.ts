import { act, renderHook } from "@testing-library/react-native";
import { AppState, InteractionManager } from "react-native";

import { ROUTES } from "@/constants/routes.constants";
import { getDeviceNotificationPermission } from "@/lib/notifications";

import { resetNoticeSlotForTest } from "../app-notice/noticeSlot";
import {
  hasShownReminderPrompt,
  isReminderPromptPending,
  markReminderPromptPending,
} from "./reminderPromptStorage";
import {
  requestReminderPrompt,
  shouldOpenReminderPrompt,
  useReminderPromptGate,
} from "./useReminderPromptGate";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
}));
jest.mock("@/lib/notifications", () => ({
  getDeviceNotificationPermission: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  markReminderPromptPending: jest.fn(),
  isReminderPromptPending: jest.fn(),
  hasShownReminderPrompt: jest.fn(),
}));

const mockPermission = getDeviceNotificationPermission as jest.Mock;
const mockPending = isReminderPromptPending as jest.Mock;
const mockShown = hasShownReminderPrompt as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetNoticeSlotForTest();
  mockPermission.mockResolvedValue("undetermined");
  mockPending.mockResolvedValue(true);
  mockShown.mockResolvedValue(false);
  jest
    .spyOn(InteractionManager, "runAfterInteractions")
    .mockImplementation((task) => {
      if (typeof task === "function") task();
      return { cancel: jest.fn() } as never;
    });
});

describe("shouldOpenReminderPrompt", () => {
  it.each([
    ["undetermined", true, false, true],
    ["granted", true, false, false],
    ["denied", true, false, false],
    ["undetermined", false, false, false],
    ["undetermined", true, true, false],
  ] as const)("%s / 대기 %s / 봄 %s → %s", (permission, isPending, hasShown, expected) => {
    expect(shouldOpenReminderPrompt({ permission, isPending, hasShown })).toBe(
      expected,
    );
  });
});

describe("useReminderPromptGate", () => {
  it("보이는 상태가 되면 판정해서 안내 라우트로 이동하고 opened 를 돌려준다", async () => {
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );

    await act(async () => {});

    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT);
    expect(result.current).toBe("opened");
  });

  it("isVisible 이 false 면 판정하지 않는다", async () => {
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: false }),
    );

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current).toBe("pending");
  });

  it("조건이 안 맞으면 이동하지 않고 skipped 를 돌려준다", async () => {
    mockPending.mockResolvedValue(false);
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current).toBe("skipped");
  });

  it("앱이 active 로 돌아오면 다시 판정한다", async () => {
    mockPending.mockResolvedValue(false);
    let onChange: (state: string) => void = () => {};
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, cb) => {
      onChange = cb as never;
      return { remove: jest.fn() };
    });
    await renderHook(() => useReminderPromptGate({ isVisible: true }));
    await act(async () => {});
    expect(mockPush).not.toHaveBeenCalled();

    mockPending.mockResolvedValue(true);
    await act(async () => onChange("active"));

    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("권한을 읽지 못하면 이동하지 않는다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockPermission.mockRejectedValue(new Error("fail"));
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current).toBe("skipped");
  });
});

describe("requestReminderPrompt", () => {
  it("대기를 남긴 뒤 상호작용이 끝나고 나서 이동한다", async () => {
    const order: string[] = [];
    (markReminderPromptPending as jest.Mock).mockImplementation(async () => {
      order.push("mark");
    });
    (InteractionManager.runAfterInteractions as jest.Mock).mockImplementation(
      (task) => {
        order.push("interactions");
        task();
      },
    );
    mockPush.mockImplementation(() => order.push("push"));

    await requestReminderPrompt();
    await act(async () => {});

    expect(order).toEqual(["mark", "interactions", "push"]);
  });

  it("이번 실행에 다른 안내가 먼저 떴으면 이동하지 않고 대기는 남긴다", async () => {
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );
    await act(async () => {});
    expect(result.current).toBe("opened");
    mockPush.mockClear();

    await requestReminderPrompt();
    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(markReminderPromptPending).toHaveBeenCalled();
  });
});
