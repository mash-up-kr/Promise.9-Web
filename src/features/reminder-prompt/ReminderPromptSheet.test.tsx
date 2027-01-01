import { clearTokens, setTokenPersistence } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ROUTES } from "@/constants/routes.constants";
import { appNoticeQueries } from "@/features/app-notice/api/appNotice.queries";
import { SAVE_FAILED } from "@/features/settings/settings.constants";
import {
  getDeviceNotificationPermission,
  requestNotificationPermission,
} from "@/lib/notifications";

import { ReminderPromptSheet } from "./ReminderPromptSheet";
import { REMINDER_UNDELIVERABLE_MESSAGE } from "./reminderDeliveryWarning";
import {
  EXAMPLE_TITLES,
  REMINDER_PROMPT_COPY,
} from "./reminderPrompt.constants";
import { markReminderPromptShown } from "./reminderPromptStorage";

// 토큰 모듈만 실제로 쓴다(API 클라이언트는 import 때 env 를 요구한다).
jest.mock("@shared/api", () => jest.requireActual("@shared/api/token"));
let storedRefreshToken: string | null = null;
const readRefreshToken = jest.fn(async () => storedRefreshToken);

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
const mockNavigateFromSheet = jest.fn();
jest.mock("@/components/ui/sheet-screen/useSheetRouteNavigation", () => ({
  useSheetRouteNavigation: () => ({
    closeSheet: mockCloseSheet,
    navigateFromSheet: mockNavigateFromSheet,
  }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ back: jest.fn() }) }));
const mockShow = jest.fn();
const mockHide = jest.fn();
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  ...jest.requireActual("@/components/ui/snackbar/SnackbarProvider"),
  useSnackbar: () => ({ show: mockShow, hide: mockHide }),
}));
jest.mock("@/lib/notifications", () => ({
  requestNotificationPermission: jest.fn(),
  getDeviceNotificationPermission: jest.fn(),
}));
jest.mock("./reminderPromptStorage", () => ({
  markReminderPromptShown: jest.fn().mockResolvedValue(undefined),
}));
const mockMutateAsync = jest.fn();
const mockFetchSettings = jest.fn();
jest.mock("@shared/entities/user/user.notification.queries", () => ({
  notificationSettingsQueries: {
    detail: () => ({
      queryKey: ["user", "notification-settings"],
      queryFn: () => mockFetchSettings(),
    }),
  },
  useUpdateNotificationSettingsMutation: () => ({
    mutateAsync: mockMutateAsync,
  }),
}));

import { notificationSettingsQueries } from "@shared/entities/user/user.notification.queries";

const mockRequest = jest.mocked(requestNotificationPermission);
const mockPermission = jest.mocked(getDeviceNotificationPermission);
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
  // 마운트 때 다시 가져오는 조회는 기본적으로 끝나지 않게 둬서 캐시 값만으로 그린다.
  mockFetchSettings.mockReturnValue(new Promise(() => {}));
  setSettings({});
  mockPermission.mockResolvedValue("undetermined");
  storedRefreshToken = "refresh-token";
  setTokenPersistence({
    getRefreshToken: readRefreshToken,
    setRefreshToken: async (token) => {
      storedRefreshToken = token;
    },
  });
  // 실제 mutation 처럼 성공하면 캐시를 서버 값으로 맞춘다.
  mockMutateAsync.mockImplementation(async (change) => {
    const next = { email: false, push: false, ...change };
    setSettings(next);
    return next;
  });
  jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockResolvedValue(false);
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

const EMAIL_ON_DESCRIPTION =
  "리마인드를 켠 링크는 정한 날짜에 알려드려요.\n푸시를 끄면 메일로만 보내드려요.";

function expectNeutralCopy() {
  expect(screen.getByText(REMINDER_PROMPT_COPY.description)).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "나중에 할게요" }),
  ).toBeOnTheScreen();
  expect(screen.queryByText(/메일/)).toBeNull();
}

function expectEmailOnCopy() {
  expect(screen.getByText(EMAIL_ON_DESCRIPTION)).toBeOnTheScreen();
  expect(
    screen.getByRole("button", { name: "메일로만 받을게요" }),
  ).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "나중에 할게요" })).toBeNull();
}

describe("메일 수신 설정에 따라 설명과 두 번째 버튼을 나눈다", () => {
  test("메일이 꺼져 있으면 한 문장과 `나중에 할게요`", async () => {
    await renderSheet();

    expect(screen.getByText(REMINDER_PROMPT_COPY.title)).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "푸시 알림 받기" }),
    ).toBeOnTheScreen();
    expectNeutralCopy();
  });

  test("받아 둔 설정이 메일 켜짐이면 처음부터 메일 안내 문장과 `메일로만 받을게요`", async () => {
    setSettings({ email: true });
    await renderSheet();

    expectEmailOnCopy();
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

  // 공유 확장으로 저장한 다음 실행처럼 설정을 받아 두지 못한 경우.
  describe("설정을 모르고 열리면", () => {
    beforeEach(() => queryClient.clear());

    test("받는 동안에는 메일을 약속하지 않는다", async () => {
      await renderSheet();

      expectNeutralCopy();
    });

    test("메일 켜짐을 받으면 메일 안내로 바뀐다", async () => {
      mockFetchSettings.mockResolvedValue({ email: true, push: false });
      await renderSheet();

      expect(
        await screen.findByRole("button", { name: "메일로만 받을게요" }),
      ).toBeOnTheScreen();
      expectEmailOnCopy();
    });

    test("메일 꺼짐을 받으면 그대로 둔다", async () => {
      mockFetchSettings.mockResolvedValue({ email: false, push: false });
      await renderSheet();
      await act(async () => {});

      expect(mockFetchSettings).toHaveBeenCalled();
      expectNeutralCopy();
    });

    test("받지 못하면 그대로 둔다", async () => {
      mockFetchSettings.mockRejectedValue(new Error("offline"));
      await renderSheet();
      await act(async () => {});

      expect(mockFetchSettings).toHaveBeenCalled();
      expectNeutralCopy();
    });
  });

  test("받아 둔 값이 켜짐이어도 새로 받은 값이 꺼짐이면 메일 안내를 거둔다", async () => {
    setSettings({ email: true });
    mockFetchSettings.mockResolvedValue({ email: false, push: false });
    await renderSheet();

    expect(
      await screen.findByRole("button", { name: "나중에 할게요" }),
    ).toBeOnTheScreen();
    expectNeutralCopy();
  });
});

test("열릴 때 떠 있는 스낵바를 한 번만 닫는다", async () => {
  await renderSheet();

  expect(mockHide).toHaveBeenCalledTimes(1);
});

test("푸시 알림 받기 — 허용되고 계정 푸시가 꺼져 있으면 켜고 닫은 뒤 한 번 기록한다", async () => {
  mockRequest.mockResolvedValue("granted");
  mockPermission.mockResolvedValue("granted");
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

// 캐시가 비어 있으면 오프라인에서 조회가 끝나지 않는다 — 그걸 기다리면 로딩에 머문다.
test("설정 조회가 끝나지 않아도 허용하면 계정 푸시를 켜고 닫는다", async () => {
  queryClient.clear();
  mockRequest.mockResolvedValue("granted");
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockMutateAsync).toHaveBeenCalledWith({ push: true });
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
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
  // 받을 채널이 없어도 실패 문구를 경고로 덮지 않는다.
  expect(mockShow).toHaveBeenCalledTimes(1);
  expect(mockCloseSheet).toHaveBeenCalledTimes(1);
  expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
});

test("OS 에서 거부하면 PATCH 없이 닫고 한 번 기록한다", async () => {
  mockRequest.mockResolvedValue("denied");
  mockPermission.mockResolvedValue("denied");
  await renderSheet();

  await userEvent
    .setup()
    .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

  expect(mockMutateAsync).not.toHaveBeenCalled();
  expect(mockShow).not.toHaveBeenCalledWith(
    expect.objectContaining({ message: SAVE_FAILED }),
  );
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

  test("메일 설정을 쓰지 않으니 조회하지 않는다", async () => {
    queryClient.clear();
    setRemote(true);
    await renderSheet();

    expect(mockFetchSettings).not.toHaveBeenCalled();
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

  // 경고는 요청이 끝난 결과로 판정한다 — 닫힌 순간엔 아직 권한도 계정 푸시도 꺼져 있다.
  describe.each([
    {
      how: "밀어서 닫아도",
      closeSheetCalls: 1,
      dismiss: () =>
        userEvent.setup().press(screen.getByLabelText("sheet-dismiss")),
    },
    {
      how: "뒤로 가기로 내려가도",
      closeSheetCalls: 0,
      dismiss: () => screen.unmount(),
    },
  ])("권한 요청 중에 $how", ({ closeSheetCalls, dismiss }) => {
    let resolveRequest: (v: "granted" | "denied") => void = () => {};

    async function dismissThenAnswer(answer: "granted" | "denied") {
      mockRequest.mockReturnValue(
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
      );
      await renderSheet();
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "푸시 알림 받기" }));
      await dismiss();
      expect(markReminderPromptShown).toHaveBeenCalledTimes(1);

      mockPermission.mockResolvedValue(answer);
      await act(async () => resolveRequest(answer));
    }

    test("한 번만 기록하고, 허용해 계정 푸시가 켜지면 경고하지 않는다", async () => {
      await dismissThenAnswer("granted");

      await waitFor(() => expect(readRefreshToken).toHaveBeenCalled());
      expect(mockMutateAsync).toHaveBeenCalledWith({ push: true });
      expect(mockShow).not.toHaveBeenCalled();
      expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
      expect(mockCloseSheet).toHaveBeenCalledTimes(closeSheetCalls);
    });

    test("거부하면 한 번 경고한다", async () => {
      await dismissThenAnswer("denied");

      await waitFor(() =>
        expect(mockShow).toHaveBeenCalledWith(
          expect.objectContaining({ message: REMINDER_UNDELIVERABLE_MESSAGE }),
        ),
      );
      expect(mockShow).toHaveBeenCalledTimes(1);
    });

    test("PATCH 가 실패하면 실패 문구만 띄운다", async () => {
      mockMutateAsync.mockRejectedValue(new Error("500"));
      jest.spyOn(console, "error").mockImplementation(() => {});

      await dismissThenAnswer("granted");

      await waitFor(() =>
        expect(mockShow).toHaveBeenCalledWith(
          expect.objectContaining({ message: SAVE_FAILED }),
        ),
      );
      await act(async () => {});
      expect(mockShow).toHaveBeenCalledTimes(1);
    });
  });
});

describe("닫힌 뒤 받을 채널이 없으면 경고", () => {
  async function expectWarnedOnce() {
    await waitFor(() =>
      expect(mockShow).toHaveBeenCalledWith(
        expect.objectContaining({ message: REMINDER_UNDELIVERABLE_MESSAGE }),
      ),
    );
    expect(mockShow).toHaveBeenCalledTimes(1);
  }

  async function expectNotWarned() {
    await waitFor(() => expect(readRefreshToken).toHaveBeenCalled());
    expect(mockShow).not.toHaveBeenCalled();
  }

  test("메일이 꺼진 채 `나중에 할게요`로 닫으면 경고하고 [설정]은 설정 화면으로 간다", async () => {
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));

    await expectWarnedOnce();
    mockShow.mock.calls[0][0].action?.onPress();
    expect(mockNavigateFromSheet).toHaveBeenCalledWith(ROUTES.SETTINGS);
  });

  test("OS 에서 거부해도 경고한다", async () => {
    mockRequest.mockResolvedValue("denied");
    mockPermission.mockResolvedValue("denied");
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "푸시 알림 받기" }));

    await expectWarnedOnce();
  });

  test("밀어서 닫은 뒤 닫힘 콜백이 다시 오고 내려가도 한 번만 경고한다", async () => {
    await renderSheet();
    const user = userEvent.setup();

    await user.press(screen.getByLabelText("sheet-dismiss"));
    await user.press(screen.getByLabelText("sheet-dismiss"));
    await screen.unmount();

    await expectWarnedOnce();
  });

  // 스낵바는 루트에 있어 시트가 내려간 뒤에도 뜬다.
  test("안드로이드 뒤로 가기로 응답 없이 내려가도 한 번 경고한다", async () => {
    await renderSheet();

    await screen.unmount();

    await expectWarnedOnce();
  });

  test("메일이 켜져 있으면 경고하지 않는다", async () => {
    setSettings({ email: true });
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "메일로만 받을게요" }));

    await expectNotWarned();
  });

  test("메일 설정을 모르면 경고하지 않는다", async () => {
    queryClient.clear();
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));

    expect(mockShow).not.toHaveBeenCalled();
  });

  // 시트가 떠 있는 동안 재발급이 거절되면 보호 라우트에서 빠진다 — 로그인 화면에 띄우지 않는다.
  test("로그인이 풀려 시트가 내려가면 경고하지 않는다", async () => {
    await renderSheet();

    await act(() => clearTokens());
    await screen.unmount();

    await expectNotWarned();
  });

  test("로그인 토큰이 없으면 버튼으로 닫아도 경고하지 않는다", async () => {
    storedRefreshToken = null;
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));

    await expectNotWarned();
    expect(markReminderPromptShown).toHaveBeenCalledTimes(1);
  });

  test("기기 권한을 읽는 사이 로그인이 풀려도 경고하지 않는다", async () => {
    let resolvePermission: (v: "undetermined") => void = () => {};
    mockPermission.mockReturnValue(
      new Promise((resolve) => {
        resolvePermission = resolve;
      }),
    );
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));
    await act(() => clearTokens());
    await act(async () => resolvePermission("undetermined"));

    await expectNotWarned();
  });

  test("로그인 상태를 읽지 못하면 경고하지 않는다", async () => {
    readRefreshToken.mockRejectedValueOnce(new Error("keychain"));
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await renderSheet();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "나중에 할게요" }));

    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(mockShow).not.toHaveBeenCalled();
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
