import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { SAVE_FAILED } from "@/features/settings/settings.constants";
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
const mockHide = jest.fn();
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  useSnackbar: () => ({ show: mockShow, hide: mockHide }),
}));
jest.mock("@/lib/notifications", () => ({
  requestNotificationPermission: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  markReminderPromptShown: jest.fn().mockResolvedValue(undefined),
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

function setSettings({ email = false, push = false }) {
  queryClient.setQueryData(notificationSettingsQueries.detail().queryKey, {
    email,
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
  setSettings({});
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

describe("메일 수신 설정에 따라 설명과 두 번째 버튼을 나눈다", () => {
  test("메일이 꺼져 있으면 한 문장과 `나중에 할게요`", async () => {
    await renderSheet();

    expect(screen.getByText(REMINDER_PROMPT_COPY.title)).toBeOnTheScreen();
    expect(
      screen.getByText(REMINDER_PROMPT_COPY.description),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "푸시 알림 받기" }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "나중에 할게요" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/메일/)).toBeNull();
  });

  test("메일이 켜져 있으면 메일 안내 문장과 `메일로만 받을게요`", async () => {
    setSettings({ email: true });
    await renderSheet();

    expect(
      screen.getByText(
        "리마인드를 켠 링크는 정한 날짜에 알려드려요.\n푸시를 끄면 메일로만 보내드려요.",
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "메일로만 받을게요" }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "나중에 할게요" })).toBeNull();
  });

  // 서버는 설정한 적 없는 채널을 켜진 것으로 준다.
  test("설정을 아직 모르면 켜진 것으로 본다", async () => {
    queryClient.clear();
    await renderSheet();

    expect(
      screen.getByRole("button", { name: "메일로만 받을게요" }),
    ).toBeOnTheScreen();
  });

  test("`메일로만 받을게요`도 권한을 묻지 않고 닫고 한 번 기록한다", async () => {
    setSettings({ email: true });
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "메일로만 받을게요" }));

    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockCloseSheet).toHaveBeenCalledTimes(1);
    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
  });
});

test("열릴 때 떠 있는 스낵바를 한 번만 닫는다", async () => {
  await renderSheet();

  expect(mockHide).toHaveBeenCalledTimes(1);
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
  setSettings({ push: true });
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

    expect(
      screen.getByText("저장한 링크, 잊지 않도록\n푸시로 알려드려요"),
    ).toBeOnTheScreen();

    expect(screen.queryByRole("button", { name: "나중에 할게요" })).toBeNull();
    expect(screen.queryByRole("button", { name: "푸시 알림 받기" })).toBeNull();
    await userEvent.setup().press(screen.getByRole("button", { name: "계속" }));

    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  // 메일로만 받는 버튼이 없으니 메일 안내 문장도 뺀다(시안 858:16879).
  test("메일이 켜져 있어도 설명은 한 문장이다", async () => {
    setRemote(true);
    setSettings({ email: true });
    await renderSheet();

    expect(
      screen.getByText(REMINDER_PROMPT_COPY.description),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/메일/)).toBeNull();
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

describe("닫힘 기록 중복 방지", () => {
  // 안드로이드 뒤로 가기는 onClose 없이 라우트를 뺀다.
  test("응답 없이 시트가 내려가도 한 번 기록한다", async () => {
    await renderSheet();

    await screen.unmount();

    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
    expect(mockCloseSheet).not.toHaveBeenCalled();
  });

  test("버튼으로 닫은 뒤 시트가 내려가도 다시 기록하지 않는다", async () => {
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));
    await screen.unmount();

    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
  });

  test("버튼으로 닫은 뒤 시트 닫힘 콜백이 다시 와도 한 번만 기록한다", async () => {
    await renderSheet();
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "나중에 할게요" }));
    await user.press(screen.getByLabelText("sheet-dismiss"));

    expect(mockCloseSheet).toHaveBeenCalledTimes(1);
    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
  });

  test("권한 요청 중에 밀어서 닫아도 한 번만 기록하고 요청이 끝나도 다시 기록하지 않는다", async () => {
    let resolveRequest: (v: "granted") => void = () => {};
    mockRequest.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );
    mockMutateAsync.mockResolvedValue({ email: true, push: true });
    await renderSheet();
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "푸시 알림 받기" }));
    await user.press(screen.getByLabelText("sheet-dismiss"));
    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);

    await act(async () => resolveRequest("granted"));

    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
    expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  });
});

describe("예시 알림 카드", () => {
  test("처음 그릴 때부터 등장 애니메이션이 걸려 있다", async () => {
    await renderSheet();

    expect(screen.getByLabelText(/알림 예시/).props.entering).toBeDefined();
  });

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
