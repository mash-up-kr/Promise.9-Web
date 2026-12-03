import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { SAVE_FAILED } from "@/features/settings/components/NotificationSection";
import { requestNotificationPermission } from "@/lib/notifications";
import { ReminderPromptSheet } from "./ReminderPromptSheet";
import {
  EXAMPLE_TITLES,
  REMINDER_PROMPT_COPY,
} from "./reminderPrompt.constants";
import { markReminderPromptShown } from "./reminderPromptStorage";

let mockIsIOS = true;
jest.mock("@/constants/platform.constants", () => ({
  get isIOS() {
    return mockIsIOS;
  },
  isWeb: false,
  isAndroid: false,
  isShareExtension: () => false,
}));
const mockCloseSheet = jest.fn();
jest.mock("@/components/ui/sheet-screen/useSheetRouteNavigation", () => ({
  useSheetRouteNavigation: () => ({ closeSheet: mockCloseSheet }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn() }) }));
const mockShow = jest.fn();
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  useSnackbar: () => ({ show: mockShow }),
}));
jest.mock("@/lib/notifications", () => ({
  requestNotificationPermission: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  markReminderPromptShown: jest.fn().mockResolvedValue(undefined),
}));
// 설정 화면 모듈 전체를 끌어오지 않고 문구 상수만 쓴다.
jest.mock("@/features/settings/components/NotificationSection", () => ({
  SAVE_FAILED: "설정을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.",
}));
const mockMutateAsync = jest.fn();
jest.mock("@shared/entities/user/user.notification.queries", () => ({
  notificationSettingsQueries: {
    detail: () => ({
      queryKey: ["user", "notification-settings"],
      queryFn: () => Promise.reject(new Error("캐시에 넣어 두고 쓴다")),
    }),
  },
  useUpdateNotificationSettingsMutation: () => ({
    mutateAsync: mockMutateAsync,
  }),
}));

import { notificationSettingsQueries } from "@shared/entities/user/user.notification.queries";

const mockRequest = jest.mocked(requestNotificationPermission);
const createClient = () =>
  new QueryClient({ defaultOptions: { queries: { retry: false } } });
let queryClient = createClient();

function setPush(push: boolean) {
  queryClient.setQueryData(notificationSettingsQueries.detail().queryKey, {
    email: true,
    push,
  });
}

async function renderSheet() {
  await render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 800 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ReminderPromptSheet />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIsIOS = true;
  queryClient = createClient();
  setPush(false);
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
});

afterEach(() => {
  jest.useRealTimers();
});

test("제목·설명·두 버튼 문구를 보여 주고 메일 문구는 없다", async () => {
  await renderSheet();

  expect(screen.getByText(REMINDER_PROMPT_COPY.title)).toBeOnTheScreen();
  expect(screen.getByText(REMINDER_PROMPT_COPY.description)).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "푸시 알림 받기" }),
  ).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "나중에 할게요" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/메일/)).toBeNull();
});

test("푸시 알림 받기 — 허용되고 계정 푸시가 꺼져 있으면 켜고 닫은 뒤 한 번 기록한다", async () => {
  mockRequest.mockResolvedValue("granted");
  mockMutateAsync.mockResolvedValue({ email: true, push: true });
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockMutateAsync).toHaveBeenCalledWith({ push: true });
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
});

test("계정 푸시가 이미 켜져 있으면 PATCH 하지 않는다", async () => {
  setPush(true);
  mockRequest.mockResolvedValue("granted");
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockMutateAsync).not.toHaveBeenCalled();
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

test("PATCH 가 실패하면 설정 화면과 같은 실패 문구를 띄운다", async () => {
  mockRequest.mockResolvedValue("granted");
  mockMutateAsync.mockRejectedValue(new Error("500"));
  jest.spyOn(console, "error").mockImplementation(() => {});
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockShow).toHaveBeenCalledWith(
    expect.objectContaining({ message: SAVE_FAILED }),
  );
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

test("OS 에서 거부하면 안내 없이 닫고 한 번 기록한다", async () => {
  mockRequest.mockResolvedValue("denied");
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockMutateAsync).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalled();
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

test("나중에 할게요 — 권한을 묻지 않고 닫고 한 번 기록한다", async () => {
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "나중에 할게요" }));

  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

test("밀어서 닫기·배경 탭도 나중으로 보고 한 번 기록한다", async () => {
  await renderSheet();

  await userEvent.setup().press(screen.getByLabelText("sheet-dismiss"));

  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

describe("기준 파일 notificationPrompt.iosSingleButton", () => {
  function setRemote(iosSingleButton: boolean) {
    queryClient.setQueryData(appNoticeQueries.release().queryKey, {
      ios: { latestVersion: "1.0.0", minSupportedVersion: "1.0.0" },
      android: { latestVersion: "1.0.0", minSupportedVersion: "1.0.0" },
      notificationPrompt: { iosSingleButton },
    });
  }

  test("iOS 에서 켜져 있으면 `계속` 버튼 하나이고 누르면 권한을 묻는다", async () => {
    setRemote(true);
    mockRequest.mockResolvedValue("denied");
    await renderSheet();

    expect(screen.queryByRole("button", { name: "나중에 할게요" })).toBeNull();
    expect(screen.queryByRole("button", { name: "푸시 알림 받기" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "계속" }));

    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  test("안드로이드에서는 무시하고 두 버튼이다", async () => {
    mockIsIOS = false;
    setRemote(true);
    await renderSheet();

    expect(
      screen.getByRole("button", { name: "푸시 알림 받기" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "나중에 할게요" }),
    ).toBeOnTheScreen();
  });
});

describe("예시 알림 카드", () => {
  test("회전 제목은 접근성에서 숨기고 고정 라벨 하나만 노출한다", async () => {
    await renderSheet();

    const hidden = screen.getByText(EXAMPLE_TITLES[0], {
      includeHiddenElements: true,
    });
    expect(screen.queryByText(EXAMPLE_TITLES[0])).toBeNull();
    expect(hidden).toBeTruthy();
    expect(screen.getByLabelText(/링띵동/)).toBeOnTheScreen();
  });

  test("3바퀴 돈 뒤 첫 제목에서 멈춘다", async () => {
    jest.useFakeTimers();
    await renderSheet();
    const titles = () =>
      EXAMPLE_TITLES.filter((t) =>
        screen.queryByText(t, { includeHiddenElements: true }),
      );

    // 제목마다 타이머를 새로 걸므로 한 칸씩 act 로 흘린다.
    const advance = async (steps: number) => {
      for (let i = 0; i < steps; i++) {
        await act(() => jest.advanceTimersByTimeAsync(1850));
      }
    };

    await advance(1);
    expect(titles()).toEqual([EXAMPLE_TITLES[1]]);

    await advance(14);
    expect(titles()).toEqual([EXAMPLE_TITLES[0]]);

    await advance(5);
    expect(titles()).toEqual([EXAMPLE_TITLES[0]]);
  });

  test("동작 줄이기면 첫 제목에 고정된다", async () => {
    jest.useFakeTimers();
    jest
      .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
      .mockResolvedValue(true);
    await renderSheet();

    await act(() => jest.advanceTimersByTimeAsync(1850 * 6));

    expect(
      screen.getByText(EXAMPLE_TITLES[0], { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(
      screen.queryByText(EXAMPLE_TITLES[1], { includeHiddenElements: true }),
    ).toBeNull();
  });
});
