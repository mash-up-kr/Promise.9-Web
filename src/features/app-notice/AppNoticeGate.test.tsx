jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

jest.mock("@/constants/app.constants", () => ({ APP_VERSION: "1.2.0" }));

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  router: { push: (...a: unknown[]) => mockPush(...a) },
  useSegments: () => ["(tabs)"],
}));
jest.mock("@/lib/notifications", () => ({
  isNotificationPermissionAskable: jest.fn().mockResolvedValue(true),
}));
const mockPending = jest.fn();
jest.mock("@/features/reminder-prompt/reminderPromptStorage", () => ({
  isReminderPromptPending: () => mockPending(),
  hasShownReminderPrompt: jest.fn().mockResolvedValue(false),
  markReminderPromptPending: jest.fn(),
}));

const mockShareGuideGate = jest.fn();
jest.mock("@/features/share-guide/useShareGuideGate", () => ({
  useShareGuideGate: (...a: unknown[]) => mockShareGuideGate(...a),
}));

const mockTutorial = { state: "skipped" };
const mockTutorialGate = jest.fn();
jest.mock("@/features/tutorial/useTutorialGate", () => ({
  useTutorialGate: (...a: unknown[]) => {
    mockTutorialGate(...a);
    return mockTutorial.state;
  },
}));

jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: jest.fn().mockResolvedValue("opened"),
}));

// jest 환경의 Constants.expoConfig 는 비어 있어 STORE_URL 이 null 이 된다 — 실기기와 같게 주소를 주입한다.
// (app.json 에 주소가 실제로 들어 있는지는 app.config.test.js 가 지킨다.)
jest.mock("./appNotice.constants", () => ({
  ...jest.requireActual("./appNotice.constants"),
  STORE_URL: "https://apps.apple.com/app/id6808223727",
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import axios from "axios";

import { ROUTES } from "@/constants/routes.constants";
import { openExternalUrl } from "@/utils/openExternalUrl";

import { AppNoticeGate } from "./AppNoticeGate";
import { STORE_URL } from "./appNotice.constants";
import {
  claimNoticeSlot,
  getNoticeSlotOwner,
  resetNoticeSlotForTest,
} from "./noticeSlot";

function mockManifest(latestVersion: string, minSupportedVersion: string) {
  jest.spyOn(axios, "get").mockResolvedValue({
    data: {
      ios: { latestVersion, minSupportedVersion },
      android: { latestVersion, minSupportedVersion },
    },
  });
}

async function renderGate(isVisible = true, isSignedIn = true) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AppNoticeGate isVisible={isVisible} isSignedIn={isSignedIn} />
    </QueryClientProvider>,
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetNoticeSlotForTest();
  mockPending.mockResolvedValue(false);
  mockTutorial.state = "skipped";
});

test.each([
  "pending",
  "started",
])("튜토리얼이 %s 면 리마인드 안내·권장 업데이트를 띄우지 않는다", async (state) => {
  mockManifest("1.3.0", "1.0.0");
  mockPending.mockResolvedValue(true);
  mockTutorial.state = state;

  await renderGate();

  await waitFor(() =>
    expect(mockTutorialGate).toHaveBeenLastCalledWith(
      expect.objectContaining({ isEnabled: true }),
    ),
  );
  expect(mockPending).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
  expect(screen.queryByText("새 버전이 나왔어요")).not.toBeOnTheScreen();
});

test("강제 업데이트면 튜토리얼 판정을 켜지 않는다", async () => {
  mockManifest("1.4.0", "1.3.0");

  await renderGate();

  await screen.findByText("업데이트가 필요해요");
  expect(mockTutorialGate).not.toHaveBeenCalledWith(
    expect.objectContaining({ isEnabled: true }),
  );
});

test("새 버전이 있으면 안내를 띄우고, 업데이트를 누르면 스토어를 연다", async () => {
  mockManifest("1.3.0", "1.0.0");
  const user = userEvent.setup();

  await renderGate();

  await waitFor(() =>
    expect(screen.getByText("새 버전이 나왔어요")).toBeOnTheScreen(),
  );
  await user.press(screen.getByText("업데이트"));

  expect(openExternalUrl).toHaveBeenCalledWith(STORE_URL);
});

test("최신 버전이면 아무것도 그리지 않는다", async () => {
  mockManifest("1.2.0", "1.0.0");

  await renderGate();

  await waitFor(() => expect(axios.get).toHaveBeenCalled());
  expect(screen.queryByText("새 버전이 나왔어요")).not.toBeOnTheScreen();
  expect(screen.queryByText("업데이트가 필요해요")).not.toBeOnTheScreen();
});

test("지원이 끊긴 버전이면 차단 안내를 띄운다", async () => {
  mockManifest("1.4.0", "1.3.0");

  await renderGate();

  await waitFor(() =>
    expect(screen.getByText("업데이트가 필요해요")).toBeOnTheScreen(),
  );
});

// 스플래시 동안은 그리지 않되 기준 조회는 시작해 둔다 — 스플래시가 걷히자마자 띄울 수 있게.
test("isVisible 이 false 면 새 버전이 있어도 그리지 않고 기준만 읽어 둔다", async () => {
  mockManifest("1.3.0", "1.0.0");

  await renderGate(false);

  await waitFor(() => expect(axios.get).toHaveBeenCalled());
  expect(screen.queryByText("새 버전이 나왔어요")).not.toBeOnTheScreen();
});

test("권장 업데이트 대상이어도 리마인드 안내가 대기 중이면 그 라우트로 이동하고 업데이트 안내는 안 그린다", async () => {
  mockManifest("1.3.0", "1.0.0");
  mockPending.mockResolvedValue(true);

  await renderGate();

  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT),
  );
  expect(screen.queryByText("새 버전이 나왔어요")).not.toBeOnTheScreen();
});

// 로그인 화면 위로 보호 라우트를 열면 슬롯만 쓰고 안내는 뜨지 않는다.
test("로그아웃 상태면 리마인드 안내가 대기 중이어도 이동하지 않고 권장 업데이트를 그린다", async () => {
  mockManifest("1.3.0", "1.0.0");
  mockPending.mockResolvedValue(true);

  await renderGate(true, false);

  await waitFor(() =>
    expect(screen.getByText("새 버전이 나왔어요")).toBeOnTheScreen(),
  );
  expect(mockPending).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test("강제 업데이트면 리마인드 안내가 대기 중이어도 업데이트 안내만 그린다", async () => {
  mockManifest("1.4.0", "1.3.0");
  mockPending.mockResolvedValue(true);

  await renderGate();

  await waitFor(() =>
    expect(screen.getByText("업데이트가 필요해요")).toBeOnTheScreen(),
  );
  expect(mockPush).not.toHaveBeenCalled();
});

test("이번 실행에 다른 안내가 슬롯을 차지했으면 권장 업데이트도 그리지 않는다", async () => {
  mockManifest("1.3.0", "1.0.0");
  claimNoticeSlot("tutorial");

  await renderGate();

  // 권장 업데이트가 슬롯을 시도했다가 막힌 뒤(= 리마인드 판정까지 끝난 뒤)에만 "안 그림" 을 단언한다.
  await waitFor(() => expect(mockPending).toHaveBeenCalled());
  await waitFor(() => expect(getNoticeSlotOwner()).toBe("tutorial"));
  expect(screen.queryByText("새 버전이 나왔어요")).not.toBeOnTheScreen();
});

function hasEnabledShareGuide() {
  return mockShareGuideGate.mock.calls.some(([arg]) => arg.isEnabled === true);
}

test("업데이트가 없고 리마인드 안내도 없으면 공유 안내 게이트를 켠다", async () => {
  mockManifest("1.2.0", "1.0.0");

  await renderGate();

  await waitFor(() => expect(hasEnabledShareGuide()).toBe(true));
});

test("권장 업데이트가 있으면 공유 안내 게이트를 켜지 않는다", async () => {
  mockManifest("1.3.0", "1.0.0");

  await renderGate();

  await screen.findByText("새 버전이 나왔어요");
  expect(hasEnabledShareGuide()).toBe(false);
});

test("로그아웃 상태면 공유 안내 게이트를 켜지 않는다", async () => {
  mockManifest("1.2.0", "1.0.0");

  await renderGate(true, false);

  await waitFor(() => expect(axios.get).toHaveBeenCalled());
  expect(hasEnabledShareGuide()).toBe(false);
});

test("리마인드 안내로 이동하는 실행에서는 공유 안내 게이트를 켜지 않는다", async () => {
  mockManifest("1.2.0", "1.0.0");
  mockPending.mockResolvedValue(true);

  await renderGate();

  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith(ROUTES.NOTIFICATION_PROMPT),
  );
  expect(hasEnabledShareGuide()).toBe(false);
});
