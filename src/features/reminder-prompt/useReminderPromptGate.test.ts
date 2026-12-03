import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

import { ROUTES } from "@/constants/routes.constants";
import {
  claimNoticeSlot,
  resetNoticeSlotForTest,
} from "@/features/app-notice/noticeSlot";
import { isNotificationPermissionAskable } from "@/lib/notifications";

import {
  hasShownReminderPrompt,
  isReminderPromptPending,
  markReminderPromptPending,
  markReminderPromptShown,
} from "./reminderPromptStorage";
import {
  requestReminderPrompt,
  shouldOpenReminderPrompt,
  useReminderPromptGate,
} from "./useReminderPromptGate";

let mockIsWeb = false;
let mockIsShareExtension = false;
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockIsWeb;
  },
  isShareExtension: () => mockIsShareExtension,
}));
let mockSegments: string[] = ["(tabs)"];
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useSegments: () => mockSegments,
}));
jest.mock("@/lib/notifications", () => ({
  isNotificationPermissionAskable: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  markReminderPromptPending: jest.fn(),
  isReminderPromptPending: jest.fn(),
  hasShownReminderPrompt: jest.fn(),
  markReminderPromptShown: jest.fn(),
}));

const mockAskable = isNotificationPermissionAskable as jest.Mock;
const mockPending = isReminderPromptPending as jest.Mock;
const mockShown = hasShownReminderPrompt as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetNoticeSlotForTest();
  mockIsWeb = false;
  mockIsShareExtension = false;
  mockSegments = ["(tabs)"];
  mockAskable.mockResolvedValue(true);
  mockPending.mockResolvedValue(true);
  mockShown.mockResolvedValue(false);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("shouldOpenReminderPrompt", () => {
  it.each([
    [true, true, false, true],
    [false, true, false, false],
    [true, false, false, false],
    [true, true, true, false],
  ] as const)("물을 수 있음 %s / 대기 %s / 봄 %s → %s", (isAskable, isPending, hasShown, expected) => {
    expect(shouldOpenReminderPrompt({ isAskable, isPending, hasShown })).toBe(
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

  it("OS 권한 팝업을 띄울 수 없으면 이동하지 않는다", async () => {
    mockAskable.mockResolvedValue(false);
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current).toBe("skipped");
  });

  it("권한을 읽지 못하면 이동하지 않는다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockAskable.mockRejectedValue(new Error("fail"));
    const { result } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(result.current).toBe("skipped");
  });
});

describe("루트 내비게이션 최상단이 시트일 때", () => {
  it("시트가 최상단이면 이동하지 않고, 시트가 닫혀 상태가 바뀌면 한 번 이동한다", async () => {
    mockSegments = ["create-link"];
    const { rerender } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );
    await act(async () => {});
    expect(mockPush).not.toHaveBeenCalled();

    mockSegments = ["(tabs)"];
    await rerender({});
    await act(async () => {});

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT);
  });

  it("시트가 최상단일 때 앱이 active 로 돌아와도 이동하지 않는다", async () => {
    mockSegments = ["move-links"];
    let onChange: (state: string) => void = () => {};
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, cb) => {
      onChange = cb as never;
      return { remove: jest.fn() };
    });
    await renderHook(() => useReminderPromptGate({ isVisible: true }));
    await act(async () => {});

    await act(async () => onChange("active"));

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("requestReminderPrompt 는 시트가 최상단이면 대기만 남기고 이동하지 않는다", async () => {
    mockSegments = ["create-link"];
    await renderHook(() => useReminderPromptGate({ isVisible: true }));
    await act(async () => {});

    await requestReminderPrompt();

    expect(markReminderPromptPending).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("훅이 내려가면 시트 최상단 기록도 지워 다음 판정을 막지 않는다", async () => {
    mockSegments = ["create-link"];
    const { unmount } = await renderHook(() =>
      useReminderPromptGate({ isVisible: true }),
    );
    await act(async () => {});
    await unmount();

    await requestReminderPrompt();

    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT);
  });
});

describe("requestReminderPrompt", () => {
  it("시트가 없으면 대기를 남기고 바로 이동한다", async () => {
    await renderHook(() => useReminderPromptGate({ isVisible: true }));
    await act(async () => {});
    mockPush.mockClear();
    resetNoticeSlotForTest();

    await requestReminderPrompt();

    expect(markReminderPromptPending).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT);
  });

  it("권장 업데이트가 먼저 떴으면 이동하지 않고 대기는 남긴 채 기록을 지우지 않는다", async () => {
    claimNoticeSlot("recommendedUpdate");

    await requestReminderPrompt();

    expect(markReminderPromptPending).toHaveBeenCalledTimes(1);
    expect(markReminderPromptShown).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe.each([
  ["웹", () => (mockIsWeb = true)],
  ["iOS 공유 익스텐션", () => (mockIsShareExtension = true)],
])("%s 에서는", (_, setup) => {
  it("훅과 requestReminderPrompt 가 아무것도 하지 않는다", async () => {
    setup();
    await renderHook(() => useReminderPromptGate({ isVisible: true }));
    await act(async () => {});

    await requestReminderPrompt();

    expect(markReminderPromptPending).not.toHaveBeenCalled();
    expect(mockPending).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
