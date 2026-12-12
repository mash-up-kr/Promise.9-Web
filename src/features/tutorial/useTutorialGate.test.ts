import { act, renderHook, waitFor } from "@testing-library/react-native";

import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  resetNoticeSlotForTest,
} from "@/features/app-notice/noticeSlot";
import { queryClient } from "@/lib/queryClient";
import { finishAppTutorial } from "./tutorial.api";
import { TUTORIAL_LINK_URL } from "./tutorial.constants";
import { readTutorialStage, writeTutorialStage } from "./tutorialStorage";
import { getTutorialState, resetTutorial } from "./tutorialStore";
import { resetTutorialGate, useTutorialGate } from "./useTutorialGate";

// client.ts 는 import 시 EXPO_PUBLIC_API_BASE_URL 를 요구하므로 apiClient 만 mock 한다.
jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));

let mockIsWeb = false;
let mockIsShareExtension = false;
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockIsWeb;
  },
  isIOS: true,
  isShareExtension: () => mockIsShareExtension,
}));
let mockSegments: string[] = ["(tabs)"];
jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useSegments: () => mockSegments,
}));
jest.mock("@/lib/queryClient", () => ({
  queryClient: { fetchQuery: jest.fn(), getQueryData: jest.fn() },
}));
jest.mock("./tutorial.api", () => ({ finishAppTutorial: jest.fn() }));
jest.mock("./tutorialStorage", () => ({
  readTutorialStage: jest.fn(),
  writeTutorialStage: jest.fn(),
}));
jest.mock("@/features/share-guide/shareGuideStorage", () => ({
  markShareGuidePending: jest.fn(),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  showPendingReminderPrompt: jest.fn(),
}));

const mockFetchQuery = queryClient.fetchQuery as jest.Mock;
const mockGetQueryData = queryClient.getQueryData as jest.Mock;
const mockReadStage = readTutorialStage as jest.Mock;

interface Fixture {
  profile?: Record<string, unknown>;
  linkCount?: number;
}

function mockServer({
  profile = { email: "a@b.c", userId: 7, appTutorialFinishedAt: null },
  linkCount = 0,
}: Fixture = {}) {
  mockFetchQuery.mockImplementation(async ({ queryKey }) => {
    if (queryKey[0] === "settings") return profile;
    return { links: Array.from({ length: linkCount }, () => ({})) };
  });
}

function renderGate(isEnabled = true) {
  return renderHook(
    ({ isSignedIn }: { isSignedIn: boolean }) =>
      useTutorialGate({ isEnabled: isEnabled && isSignedIn, isSignedIn }),
    { initialProps: { isSignedIn: true } },
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  resetNoticeSlotForTest();
  resetTutorialGate();
  resetTutorial();
  mockIsWeb = false;
  mockIsShareExtension = false;
  mockSegments = ["(tabs)"];
  mockReadStage.mockResolvedValue(null);
  mockGetQueryData.mockReturnValue(undefined);
  (finishAppTutorial as jest.Mock).mockResolvedValue(undefined);
  mockServer();
});

it("서버 미완료·링크 0개·기기 기록 없음이면 1단계부터 시작하고 슬롯을 차지한다", async () => {
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("started"));
  expect(getTutorialState()).toMatchObject({
    step: 1,
    userId: 7,
    linkUrl: TUTORIAL_LINK_URL,
  });
  expect(getNoticeSlotOwner()).toBe("tutorial");
  expect(writeTutorialStage).toHaveBeenCalledWith(7, "started");
});

it("원격 기준 파일의 링크가 있으면 그것을 쓴다", async () => {
  mockGetQueryData.mockReturnValue({
    tutorial: { linkUrl: "https://example.com/guide" },
  });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("started"));
  expect(getTutorialState().linkUrl).toBe("https://example.com/guide");
});

it("저장 후 기록이 있으면 링크가 있어도 5단계부터 재개한다", async () => {
  mockReadStage.mockResolvedValue("saved");
  mockServer({ linkCount: 1 });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("started"));
  expect(getTutorialState().step).toBe(5);
});

it("시작 기록이 있으면 링크가 있어도 1단계부터 재개한다", async () => {
  mockReadStage.mockResolvedValue("started");
  mockServer({ linkCount: 1 });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("started"));
  expect(getTutorialState().step).toBe(1);
});

it("이미 링크가 있으면 시작하지 않고 완료만 기록한다", async () => {
  mockServer({ linkCount: 1 });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
  expect(getNoticeSlotOwner()).toBeNull();
});

it("기기에 완료가 있으면 시작하지 않고 완료 기록을 다시 보낸다", async () => {
  mockReadStage.mockResolvedValue("done");
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
});

it.each([
  [
    "끝낸 시각이 있음",
    { email: "a", userId: 7, appTutorialFinishedAt: "2026-12-01T00:00:00Z" },
  ],
  ["구 서버(필드 없음)", { email: "a", userId: 7 }],
  ["userId 없음", { email: "a", appTutorialFinishedAt: null }],
])("%s 이면 건너뛴다", async (_name, profile) => {
  mockServer({ profile });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(finishAppTutorial).not.toHaveBeenCalled();
  expect(getTutorialState().step).toBe(0);
});

it("다른 안내가 슬롯을 차지했으면 건너뛴다", async () => {
  claimNoticeSlot("forceUpdate");
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(getTutorialState().step).toBe(0);
});

it("조회가 실패하면 건너뛴다", async () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  mockFetchQuery.mockRejectedValue(new Error("offline"));
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
});

it.each([
  ["웹", () => (mockIsWeb = true)],
  ["공유 확장", () => (mockIsShareExtension = true)],
])("%s 에서는 판정 없이 건너뛴다", async (_name, setup) => {
  setup();
  const { result } = await renderGate();

  expect(result.current).toBe("skipped");
  expect(mockFetchQuery).not.toHaveBeenCalled();
});

it("대상이면 홈이 아닌 화면에서 판정은 하되 홈에 올 때까지 시작을 미룬다", async () => {
  mockSegments = ["link", "[id]"];
  const { result, rerender } = await renderGate();

  await waitFor(() => expect(mockFetchQuery).toHaveBeenCalled());
  expect(result.current).toBe("pending");
  expect(getNoticeSlotOwner()).toBeNull();

  mockSegments = ["(tabs)"];
  await rerender({ isSignedIn: true });

  await waitFor(() => expect(result.current).toBe("started"));
});

it("대상이 아니면 홈이 아닌 화면에서도 바로 skipped 로 다른 안내를 막지 않는다", async () => {
  mockSegments = ["link", "[id]"];
  mockServer({
    profile: { email: "a", userId: 7, appTutorialFinishedAt: "2026-12-01" },
  });
  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(getNoticeSlotOwner()).toBeNull();
  expect(claimNoticeSlot("recommendedUpdate")).toBe(true);
});

it("판정 뒤 홈에 오기 전에 직접 링크를 저장했으면 시작하지 않고 완료만 기록한다", async () => {
  mockSegments = ["create-link"];
  const { result, rerender } = await renderGate();
  await waitFor(() => expect(mockFetchQuery).toHaveBeenCalledTimes(2));

  mockServer({ linkCount: 1 });
  mockSegments = ["(tabs)"];
  await rerender({ isSignedIn: true });

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(getTutorialState().step).toBe(0);
  expect(finishAppTutorial).toHaveBeenCalledTimes(1);
});

it("로그아웃하면 pending 으로 돌아가고, 되돌린 뒤 다음 계정을 다시 판정한다", async () => {
  mockServer({ linkCount: 1 });
  const { result, rerender } = await renderGate();
  await waitFor(() => expect(result.current).toBe("skipped"));

  await rerender({ isSignedIn: false });
  expect(result.current).toBe("pending");

  resetTutorialGate();
  mockServer();
  await rerender({ isSignedIn: true });

  await waitFor(() => expect(result.current).toBe("started"));
});

it("꺼져 있으면 판정하지 않는다", async () => {
  const { result } = await renderGate(false);

  expect(result.current).toBe("pending");
  expect(mockFetchQuery).not.toHaveBeenCalled();
});

it("판정이 5초 안에 끝나지 않으면 이번 실행은 건너뛴다", async () => {
  jest.useFakeTimers();
  try {
    mockFetchQuery.mockReturnValue(new Promise(() => {}));
    const { result } = await renderGate();
    expect(result.current).toBe("pending");

    await act(() => jest.advanceTimersByTimeAsync(5000));

    expect(result.current).toBe("skipped");
    expect(getTutorialState().step).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

function signOut(rerender: (props: { isSignedIn: boolean }) => unknown) {
  resetTutorial();
  resetTutorialGate();
  return rerender({ isSignedIn: false });
}

it("시작 기록을 쓰는 중에 로그아웃하면 그 계정 튜토리얼을 시작하지 않는다", async () => {
  let finishWrite = () => {};
  (writeTutorialStage as jest.Mock).mockReturnValue(
    new Promise<void>((resolve) => {
      finishWrite = resolve;
    }),
  );
  const { result, rerender } = await renderGate();
  await waitFor(() => expect(writeTutorialStage).toHaveBeenCalled());

  await signOut(rerender);
  await act(async () => finishWrite());

  expect(getTutorialState().step).toBe(0);
  // 자리는 다음 계정 튜토리얼 몫으로 남는다.
  expect(getNoticeSlotOwner()).toBe("tutorial");
  expect(result.current).toBe("pending");
});

it("판정 중에 로그아웃하면 늦게 온 결과를 다음 계정에 쓰지 않는다", async () => {
  let resolveProfile = (_: unknown) => {};
  mockFetchQuery.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveProfile = resolve;
    }),
  );
  const { result, rerender } = await renderGate();
  await waitFor(() => expect(mockFetchQuery).toHaveBeenCalledTimes(1));

  await signOut(rerender);
  mockServer({
    profile: { email: "b", userId: 8, appTutorialFinishedAt: "2026-12-01" },
  });
  await act(async () =>
    resolveProfile({ email: "a", userId: 7, appTutorialFinishedAt: null }),
  );
  await rerender({ isSignedIn: true });

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(getTutorialState().step).toBe(0);
});

it("새 계정이 대상이 아니면 앞 계정이 남겨 둔 튜토리얼 자리를 돌려준다", async () => {
  claimNoticeSlot("tutorial");
  mockServer({ linkCount: 1 });

  const { result } = await renderGate();

  await waitFor(() => expect(result.current).toBe("skipped"));
  expect(getNoticeSlotOwner()).toBeNull();
});
