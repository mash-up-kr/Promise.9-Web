import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

import { ROUTES } from "@/constants/routes.constants";
import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  resetNoticeSlotForTest,
} from "@/features/app-notice/noticeSlot";

import { hasUsedShareExtension } from "./shareExtensionUsage";
import {
  hasMarkedShareGuidePendingThisRuntime,
  hasShownShareGuide,
  isShareGuidePending,
} from "./shareGuideStorage";
import {
  resetShareGuideGateForTest,
  shouldOpenShareGuide,
  useShareGuideGate,
} from "./useShareGuideGate";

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
jest.mock("./shareGuideStorage", () => ({
  isShareGuidePending: jest.fn(),
  hasShownShareGuide: jest.fn(),
  hasMarkedShareGuidePendingThisRuntime: jest.fn(),
}));
jest.mock("./shareExtensionUsage", () => ({
  hasUsedShareExtension: jest.fn(),
}));

const mockPending = isShareGuidePending as jest.Mock;
const mockShown = hasShownShareGuide as jest.Mock;
const mockMarkedThisRuntime =
  hasMarkedShareGuidePendingThisRuntime as jest.Mock;
const mockUsed = hasUsedShareExtension as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  resetNoticeSlotForTest();
  resetShareGuideGateForTest();
  mockIsWeb = false;
  mockIsShareExtension = false;
  mockSegments = ["(tabs)"];
  mockPending.mockResolvedValue(true);
  mockShown.mockResolvedValue(false);
  mockUsed.mockResolvedValue(false);
  mockMarkedThisRuntime.mockReturnValue(false);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("shouldOpenShareGuide", () => {
  it.each([
    [true, false, false, true],
    [false, false, false, false],
    [true, true, false, false],
    [true, false, true, false],
  ] as const)("대기 %s / 봄 %s / 확장 사용 %s → %s", (isPending, hasShown, hasUsedExtension, expected) => {
    expect(
      shouldOpenShareGuide({ isPending, hasShown, hasUsedExtension }),
    ).toBe(expected);
  });
});

describe("useShareGuideGate", () => {
  it("활성화되면 안내 라우트로 이동하고 슬롯을 차지한다", async () => {
    await renderHook(() => useShareGuideGate({ isEnabled: true }));

    await act(async () => {});

    expect(mockPush).toHaveBeenCalledWith(ROUTES.SHARE_GUIDE);
    expect(getNoticeSlotOwner()).toBe("shareGuide");
  });

  it("활성화되지 않으면 판정하지 않는다", async () => {
    await renderHook(() => useShareGuideGate({ isEnabled: false }));

    await act(async () => {});

    expect(mockPending).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("공유 확장을 쓴 기록이 있으면 띄우지 않는다", async () => {
    mockUsed.mockResolvedValue(true);
    await renderHook(() => useShareGuideGate({ isEnabled: true }));

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("이번 런타임에 대기를 남겼으면 띄우지 않는다", async () => {
    mockMarkedThisRuntime.mockReturnValue(true);
    await renderHook(() => useShareGuideGate({ isEnabled: true }));

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
  });

  it("최상단이 시트면 띄우지 않고, 이후 홈으로 바뀌어도 이번 런타임엔 다시 판정하지 않는다", async () => {
    mockSegments = ["create-link"];
    const { rerender } = await renderHook(() =>
      useShareGuideGate({ isEnabled: true }),
    );
    await act(async () => {});

    mockSegments = ["(tabs)"];
    await rerender({});
    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(mockPending).not.toHaveBeenCalled();
  });

  it("isEnabled 가 false→true 로 다시 바뀌어도 한 번만 판정한다", async () => {
    mockPending.mockResolvedValue(false);
    let isEnabled = true;
    const { rerender } = await renderHook(() =>
      useShareGuideGate({ isEnabled }),
    );
    await act(async () => {});

    isEnabled = false;
    await rerender({});
    isEnabled = true;
    await rerender({});
    await act(async () => {});

    expect(mockPending).toHaveBeenCalledTimes(1);
  });

  it("AppState active 이벤트로 다시 판정하지 않는다", async () => {
    const addSpy = jest.spyOn(AppState, "addEventListener");
    mockPending.mockResolvedValue(false);
    await renderHook(() => useShareGuideGate({ isEnabled: true }));
    await act(async () => {});

    expect(addSpy).not.toHaveBeenCalled();
  });

  it("슬롯을 이미 다른 안내가 가졌으면 띄우지 않는다", async () => {
    claimNoticeSlot("reminderPrompt");
    await renderHook(() => useShareGuideGate({ isEnabled: true }));

    await act(async () => {});

    expect(mockPush).not.toHaveBeenCalled();
    expect(getNoticeSlotOwner()).toBe("reminderPrompt");
  });

  describe.each([
    ["웹", () => (mockIsWeb = true)],
    ["공유 확장", () => (mockIsShareExtension = true)],
  ])("%s 에서는", (_name, setup) => {
    it("아무것도 하지 않는다", async () => {
      setup();
      await renderHook(() => useShareGuideGate({ isEnabled: true }));

      await act(async () => {});

      expect(mockPending).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
