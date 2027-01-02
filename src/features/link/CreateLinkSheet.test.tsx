import type { AnalyticsInput } from "@shared/analytics/analytics.events";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { Keyboard } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

// 시트 닫기는 시트 라우트 자신을 대상으로 한 navigation.dispatch 다(useSheetRouteNavigation).
const mockDispatch = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockTrackEvent = jest.fn((_input: AnalyticsInput) => true);
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));
// mock 접두사라 jest.mock 팩토리에서 참조 가능 — 재할당은 current 로만 한다(바깥 let 재할당은
// 이 babel/jest-hoist 조합에서 read-only 에러가 난다. LinkDetailScreen.test.tsx 와 동일 패턴).
const mockSearchParams: { current: Record<string, string | undefined> } = {
  current: {},
};
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useNavigation: () => ({ dispatch: mockDispatch, canGoBack: mockCanGoBack }),
  useRoute: () => ({ key: "create-link" }),
  useLocalSearchParams: () => mockSearchParams.current,
  useSegments: () => ["create-link"],
}));
jest.mock("expo-clipboard", () => ({
  hasStringAsync: jest.fn().mockResolvedValue(false),
  getStringAsync: jest.fn().mockResolvedValue(""),
}));
// LinkPreviewCard·FolderChipList 가 각각 useLinkPreview·useSuspenseQuery(folderQueries.list())
// 로 apiClient 를 쓴다 — client.ts(env 필수) 로드를 피해 apiClient 만 목한다.
jest.mock("@shared/api", () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    put: jest.fn().mockResolvedValue({}),
  },
}));
// 저장 성공은 후기 요청을 가늠하는 시점이다 — 네이티브 모듈을 타지 않게 판단 함수만 목한다.
jest.mock("@/features/app-notice/reviewPrompt", () => ({
  requestReviewAfterSave: jest.fn().mockResolvedValue(false),
}));
jest.mock("@/features/share-guide/shareGuideStorage", () => ({
  markShareGuidePending: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/features/reminder-prompt/reminderDeliveryWarning", () => ({
  REMINDER_UNDELIVERABLE_MESSAGE:
    "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요",
  checkReminderDelivery: jest.fn().mockResolvedValue("deliverable"),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  requestReminderPrompt: jest.fn().mockResolvedValue(undefined),
  showPendingReminderPrompt: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("./titleEditHelpStorage", () => ({
  markTitleEditHelpDone: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/features/tutorial/tutorialStorage", () => ({
  writeTutorialStage: jest.fn().mockResolvedValue(undefined),
}));

import { apiClient } from "@shared/api";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import { encodeSharedUrl } from "@/constants/routes.constants";
import { requestReviewAfterSave } from "@/features/app-notice/reviewPrompt";
import { checkReminderDelivery } from "@/features/reminder-prompt/reminderDeliveryWarning";
import { requestReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { markShareGuidePending } from "@/features/share-guide/shareGuideStorage";
import { writeTutorialStage } from "@/features/tutorial/tutorialStorage";
import {
  getTutorialState,
  resetTutorial,
  startTutorial,
} from "@/features/tutorial/tutorialStore";
import {
  isTutorialCard,
  runTutorialTargetAction,
} from "@/features/tutorial/tutorialTargets";

import { CreateLinkSheet } from "./CreateLinkSheet";
import { markTitleEditHelpDone } from "./titleEditHelpStorage";

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;

// 입력하다 잠깐 쉰 시간.
const TYPING_PAUSE_MS = 600;
const wait = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

const FOLDERS_RESPONSE = {
  systemFolders: {
    all: { linkCount: 3 },
    uncategorized: { linkCount: 1 },
    favorite: { linkCount: 0 },
    recentlyDeleted: { linkCount: 0 },
  },
  folders: [
    {
      folderId: 1,
      folderName: "디자인",
      color: "#d5d76a",
      linkCount: 2,
      lastSavedAt: null,
    },
    {
      folderId: 2,
      folderName: "개발",
      color: "#6a9fd7",
      linkCount: 1,
      lastSavedAt: null,
    },
  ],
};

const PREVIEW_RESPONSE = {
  title: "기본",
  source: "example.com",
  thumbnailUrl: null,
};

// apiClient.get 은 FolderChipList("/folders")·LinkPreviewCard("/links/preview") 가 함께 쓴다 —
// 첫 인자(url)로 분기해야 두 훅이 서로의 응답을 가로채지 않는다.
function mockGetByUrl(
  overrides: Partial<Record<"/folders" | "/links/preview", unknown>> = {},
) {
  mockGet.mockImplementation((url: string) => {
    if (url === "/folders") {
      return Promise.resolve({
        data: {
          success: true,
          data: overrides["/folders"] ?? FOLDERS_RESPONSE,
        },
      });
    }
    if (url === "/links/preview") {
      return Promise.resolve({
        data: {
          success: true,
          data: overrides["/links/preview"] ?? PREVIEW_RESPONSE,
        },
      });
    }
    return Promise.reject(new Error(`unhandled GET ${url}`));
  });
}

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// renderSheet 은 render() 결과를 그대로 반환한다 — 이 스택(RNTL14 · test-renderer 1.2.0 · React19)에서
// 결과를 버리고 다른 값을 반환하면 전역 screen 바인딩이 깨진다. 무효화 검증은 QueryClient.prototype 스파이로.
// SnackbarProvider 는 useSafeAreaInsets 를 쓰므로 SafeAreaProvider 안에 둔다.
const renderSheet = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>
          <CreateLinkSheet />
        </SnackbarProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

async function fillValidUrl(url = "https://example.com") {
  await fireEvent.changeText(
    screen.getByPlaceholderText("링크 주소를 입력해주세요"),
    url,
  );
  await waitFor(() =>
    expect(
      screen.getByLabelText("저장").props.accessibilityState.disabled,
    ).toBe(false),
  );
}

async function pressSave() {
  const user = userEvent.setup();
  await user.press(screen.getByLabelText("저장"));
}

describe("CreateLinkSheet", () => {
  beforeEach(() => {
    mockTrackEvent.mockClear();
    mockDispatch.mockClear();
    mockReplace.mockClear();
    mockPush.mockClear();
    mockCanGoBack.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockSearchParams.current = {};
    mockGet.mockReset();
    mockGetByUrl();
    mockPost.mockReset();
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: {
          linkId: 1,
          url: "https://example.com",
          savedAt: "2026-07-17T00:00:00.000Z",
        },
      },
    });
  });

  test("URL 이 비어 있으면 저장 비활성, 입력하면(형식 무관) 활성", async () => {
    await renderSheet();
    expect(
      screen.getByLabelText("저장").props.accessibilityState.disabled,
    ).toBe(true);

    // 시안 정책: 형식 무관 — "abc" 입력만으로 활성화된다.
    await fireEvent.changeText(
      screen.getByPlaceholderText("링크 주소를 입력해주세요"),
      "abc",
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("저장").props.accessibilityState.disabled,
      ).toBe(false),
    );
  });

  test("저장 버튼 클릭은 link.save로 한 번 수집하고 저장 요청을 실행한다", async () => {
    await renderSheet();
    await fireEvent.press(screen.getByLabelText("저장"));
    expect(mockTrackEvent).not.toHaveBeenCalled();
    await fillValidUrl();
    await pressSave();
    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
    const clicks = mockTrackEvent.mock.calls.filter(
      ([event]) => event.event_name === "component_clicked",
    );
    expect(clicks).toEqual([
      [
        {
          event_name: "component_clicked",
          custom_data: expect.objectContaining({ label: "link.save" }),
        },
      ],
    ]);
  });

  test("저장 성공 → payload 에 folderId·reminderAt 포함, 성공 스낵바 + 닫힘", async () => {
    await renderSheet();
    await fillValidUrl();

    const user = userEvent.setup();
    await user.press(await screen.findByText("디자인"));
    await user.press(screen.getByRole("switch"));

    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links", {
        url: "https://example.com",
        folderId: 1,
        memo: null,
        customTitle: null,
        reminderAt: expect.stringMatching(
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00[+-]\d{2}:\d{2}$/,
        ),
      }),
    );
    expect(mockTrackEvent).toHaveBeenCalledWith(
      {
        event_name: "link_saved",
        custom_data: { entry_point: "create_link_sheet" },
      },
      { flushSoon: true },
    );
    expect(await screen.findByText("링크를 저장했어요")).toBeTruthy();
    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
  });

  test("저장 성공 → 후기 요청 시점인지 확인한다", async () => {
    await renderSheet();
    await fillValidUrl();

    await pressSave();

    await waitFor(() => expect(requestReviewAfterSave).toHaveBeenCalled());
  });

  test("저장 성공 → 다음 실행의 공유 안내 대기를 기록한다", async () => {
    jest.mocked(markShareGuidePending).mockClear();
    await renderSheet();
    await fillValidUrl();

    await pressSave();

    await waitFor(() => expect(markShareGuidePending).toHaveBeenCalledTimes(1));
  });

  test("저장 실패 → 공유 안내 대기를 기록하지 않는다", async () => {
    jest.mocked(markShareGuidePending).mockClear();
    mockPost.mockRejectedValueOnce(new Error("500"));
    await renderSheet();
    await fillValidUrl();

    await pressSave();

    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(markShareGuidePending).not.toHaveBeenCalled();
  });

  test("리마인드를 켜고 저장하면 저장 뒤 푸시 안내를 요청한다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    await renderSheet();
    await fillValidUrl();
    const user = userEvent.setup();
    await user.press(screen.getByRole("switch"));

    await pressSave();

    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    await waitFor(() => expect(requestReminderPrompt).toHaveBeenCalledTimes(1));
  });

  test("리마인드를 켜고 저장했는데 알림이 모두 꺼져 있으면 경고하고 '설정'으로 이동한다", async () => {
    jest.mocked(checkReminderDelivery).mockResolvedValueOnce("undeliverable");
    await renderSheet();
    await fillValidUrl();
    const user = userEvent.setup();
    await user.press(screen.getByRole("switch"));

    await pressSave();

    expect(
      await screen.findByText(
        "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("링크를 저장했어요")).toBeNull();
    await user.press(screen.getByText("설정"));
    expect(mockPush).toHaveBeenCalledWith("/settings");
  });

  test("리마인드를 켜고 저장해 알림 안내 시트가 뜰 차례면 저장 스낵바를 띄우지 않는다", async () => {
    jest.mocked(checkReminderDelivery).mockResolvedValueOnce("promptComing");
    await renderSheet();
    await fillValidUrl();
    const user = userEvent.setup();
    await user.press(screen.getByRole("switch"));

    await pressSave();

    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
    await waitFor(() => expect(checkReminderDelivery).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByText("링크를 저장했어요")).toBeNull();
    expect(
      screen.queryByText("알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요"),
    ).toBeNull();
  });

  test("수신 상태 확인이 끝나지 않아도 시트는 바로 닫히고 저장은 한 번만 간다", async () => {
    jest
      .mocked(checkReminderDelivery)
      .mockReturnValueOnce(new Promise(() => {}));
    mockDispatch.mockClear();
    mockPost.mockClear();
    await renderSheet();
    await fillValidUrl();
    const user = userEvent.setup();
    await user.press(screen.getByRole("switch"));

    await pressSave();

    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(requestReminderPrompt).toHaveBeenCalled();
  });

  test("리마인드 없이 저장하면 알림 수신 상태를 확인하지 않는다", async () => {
    jest.mocked(checkReminderDelivery).mockClear();
    await renderSheet();
    await fillValidUrl();

    await pressSave();

    await screen.findByText("링크를 저장했어요");
    expect(checkReminderDelivery).not.toHaveBeenCalled();
  });

  test("리마인드 없이 저장하면 푸시 안내를 요청하지 않는다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    await renderSheet();
    await fillValidUrl();

    await pressSave();

    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    expect(requestReminderPrompt).not.toHaveBeenCalled();
  });

  test("'폴더 추가'를 누르면 폴더 생성 화면으로 이동한다", async () => {
    await renderSheet();
    const user = userEvent.setup();
    await user.press(await screen.findByRole("button", { name: "폴더 추가" }));
    expect(mockPush).toHaveBeenCalledWith("/create-folder");
  });

  // 저장하면 시트가 먼저 닫히므로 그 뒤의 '보기'는 평소처럼 push 한다.
  test("성공 스낵바의 '보기'를 누르면 링크 상세로 이동한다", async () => {
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    const user = userEvent.setup();
    await user.press(await screen.findByText("보기"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/link/[id]",
      params: { id: "1" },
    });
  });

  test("리마인드 미설정 시 reminderAt: null", async () => {
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links", {
        url: "https://example.com",
        folderId: null,
        memo: null,
        customTitle: null,
        reminderAt: null,
      }),
    );
  });

  test("메모는 앞뒤 공백을 제거해 전송한다", async () => {
    await renderSheet();
    await fillValidUrl();
    await fireEvent.changeText(
      screen.getByPlaceholderText(
        "저장한 이유나 기억하고 싶은 점을 적어보세요",
      ),
      "  기억할 것  ",
    );
    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links", {
        url: "https://example.com",
        folderId: null,
        memo: "기억할 것",
        customTitle: null,
        reminderAt: null,
      }),
    );
  });

  test("저장 성공 시 링크·폴더 쿼리를 무효화한다", async () => {
    const invalidateSpy = jest.spyOn(
      QueryClient.prototype,
      "invalidateQueries",
    );
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["link"] }),
    );
    // 폴더 칩의 링크 카운트도 저장 직후 갱신돼야 한다.
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["folder"] });
    invalidateSpy.mockRestore();
  });

  test("형식이 잘못된 URL 저장 시도 → 서버 호출 없이 이유를 알리는 실패 스낵바, 시트 유지", async () => {
    await renderSheet();
    await fillValidUrl("abc");
    await pressSave();

    expect(await screen.findByText("올바른 링크 주소가 아니에요")).toBeTruthy();
    // 같은 입력으로 다시 저장해도 결과가 같아 다시 시도는 두지 않는다.
    expect(screen.queryByText("다시 시도")).toBeNull();
    expect(mockPost).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(
      screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
    ).toBe("abc");
  });

  test("스킴 없이 입력한 주소는 https 를 붙여 저장한다", async () => {
    await renderSheet();
    await fillValidUrl("naver.me/xYz1");
    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(
        "/links",
        expect.objectContaining({ url: "https://naver.me/xYz1" }),
      ),
    );
  });

  test("앱 전용 스킴 링크도 저장한다", async () => {
    await renderSheet();
    await fillValidUrl("nmap://place?id=123");
    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(
        "/links",
        expect.objectContaining({ url: "nmap://place?id=123" }),
      ),
    );
  });

  test("위험한 스킴 링크는 서버 호출 없이 보안상 저장할 수 없다고 알린다", async () => {
    await renderSheet();
    await fillValidUrl("javascript:alert(1)");
    await pressSave();

    expect(
      await screen.findByText("보안상 저장할 수 없는 형식의 링크예요"),
    ).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  test("주소 중간에 공백이 있으면 서버 호출 없이 공백 때문이라고 알린다", async () => {
    await renderSheet();
    await fillValidUrl("https://example.com/a b");
    await pressSave();

    expect(
      await screen.findByText("링크 주소에 공백이 들어 있어요"),
    ).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
  });

  test("흔한 스킴 오타는 고쳐서 저장한다", async () => {
    await renderSheet();
    await fillValidUrl("ttps://naver.me/xYz1");
    await pressSave();

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith(
        "/links",
        expect.objectContaining({ url: "https://naver.me/xYz1" }),
      ),
    );
  });

  // 입력하다 바로 저장하면 키보드가 올라온 채라 시트 아래쪽 스낵바가 키보드에 가린다.
  test("저장하지 못하면 키보드를 내려 실패 스낵바가 보이게 한다", async () => {
    const dismissKeyboard = jest.spyOn(Keyboard, "dismiss");
    mockPost.mockRejectedValueOnce(new Error("500"));
    await renderSheet();

    await fillValidUrl("abc");
    await pressSave();
    expect(await screen.findByText("올바른 링크 주소가 아니에요")).toBeTruthy();
    expect(dismissKeyboard).toHaveBeenCalledTimes(1);

    await fillValidUrl();
    await pressSave();
    expect(await screen.findByText("저장하지 못했어요")).toBeTruthy();
    expect(dismissKeyboard).toHaveBeenCalledTimes(2);
    dismissKeyboard.mockRestore();
  });

  test("저장 실패(500) → 실패 스낵바 + 입력 보존, '다시 시도'가 저장을 재실행한다", async () => {
    mockPost.mockRejectedValueOnce(new Error("500"));
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    expect(await screen.findByText("저장하지 못했어요")).toBeTruthy();
    expect(screen.getByText("다시 시도")).toBeTruthy();
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(
      screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
    ).toBe("https://example.com");

    const user = userEvent.setup();
    await user.press(screen.getByText("다시 시도"));

    await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
  });

  test("중복(errorCode 930003) → 중복 스낵바, 시트 유지, linkId 없으면(구버전 응답) '보기' 없음", async () => {
    jest.mocked(markShareGuidePending).mockClear();
    const { ApiError } = jest.requireActual("@shared/api/errors");
    mockPost.mockRejectedValueOnce(
      new ApiError({
        status: 409,
        data: {
          success: false,
          error: {
            code: 409,
            errorCode: 930003,
            message: "이미 저장한 링크입니다.",
            timestamp: "2026-08-26T00:00:00.000Z",
          },
        },
      }),
    );
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    expect(await screen.findByText("이미 저장된 링크예요")).toBeTruthy();
    expect(screen.queryByText("보기")).toBeNull();
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(markShareGuidePending).not.toHaveBeenCalled();
  });

  // 시트가 떠 있는 채로 push 하면 iOS 는 상세가 투명 모달 시트 뒤에 쌓여 보이지 않는다.
  test("중복 응답에 linkId 가 있으면 '보기'가 시트 자리를 기존 링크 상세로 바꾼다", async () => {
    const { ApiError } = jest.requireActual("@shared/api/errors");
    mockPost.mockRejectedValueOnce(
      new ApiError({
        status: 409,
        data: {
          success: false,
          error: {
            code: 409,
            errorCode: 930003,
            message: "이미 저장한 링크입니다.",
            timestamp: "2026-08-26T00:00:00.000Z",
            linkId: 77,
          },
        },
      }),
    );
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    expect(await screen.findByText("이미 저장된 링크예요")).toBeTruthy();

    await userEvent.setup().press(screen.getByText("보기"));
    expect(mockReplace).toHaveBeenCalledWith(
      expect.objectContaining({ params: { id: "77" } }),
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  test("저장 중에는 pan-down 으로 닫히지 않는다", async () => {
    let resolvePost: (value: unknown) => void = () => {};
    mockPost.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePost = resolve;
      }),
    );
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    await fireEvent.press(screen.getByLabelText("sheet-dismiss"));
    expect(mockDispatch).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("sheet-backdrop"));
    expect(mockDispatch).not.toHaveBeenCalled();

    resolvePost({
      data: {
        success: true,
        data: { linkId: 1, url: "https://example.com", savedAt: "" },
      },
    });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
  });

  // 시안 닫기 정책: 배경을 눌러 닫히면 입력하던 내용이 사라진다 — 취소 버튼·아래로 내리기로만 닫는다.
  test("백드롭을 눌러도 시트가 닫히지 않는다", async () => {
    await renderSheet();

    await fireEvent.press(screen.getByLabelText("sheet-backdrop"));

    // 닫기는 누른 뒤 비동기로 일어난다 — 바로 단언하면 닫히는 시트도 통과한다.
    await wait(50);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("저장 중에는 취소 버튼을 눌러도 시트가 닫히지 않는다", async () => {
    let resolvePost: (value: unknown) => void = () => {};
    mockPost.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePost = resolve;
      }),
    );
    await renderSheet();
    await fillValidUrl();
    await pressSave();

    await fireEvent.press(screen.getByText("취소"));
    expect(mockDispatch).not.toHaveBeenCalled();

    resolvePost({
      data: {
        success: true,
        data: { linkId: 1, url: "https://example.com", savedAt: "" },
      },
    });
    await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
  });

  test("취소하면 시트를 닫는다", async () => {
    await renderSheet();
    await fireEvent.press(screen.getByText("취소"));
    expect(mockDispatch).toHaveBeenCalled();
  });

  test("뒤로 갈 수 없으면 닫기 시 홈으로 이동한다", async () => {
    mockCanGoBack.mockReturnValue(false);
    await renderSheet();
    await fireEvent.press(screen.getByText("취소"));
    expect(mockReplace).toHaveBeenCalledWith("/");
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  test("클립보드에 문자열이 있으면 붙여넣기 버튼을 노출한다", async () => {
    const Clipboard = jest.requireMock("expo-clipboard");
    Clipboard.hasStringAsync.mockResolvedValueOnce(true);

    await renderSheet();
    await waitFor(() => expect(screen.getByText("붙여넣기")).toBeTruthy());
  });

  test("클립보드가 비어 있으면 붙여넣기 버튼을 숨긴다", async () => {
    await renderSheet();
    expect(screen.queryByText("붙여넣기")).toBeNull();
  });

  test("붙여넣기를 누르면 클립보드의 URL 이 입력된다", async () => {
    const Clipboard = jest.requireMock("expo-clipboard");
    Clipboard.hasStringAsync.mockResolvedValueOnce(true);
    Clipboard.getStringAsync.mockResolvedValueOnce("https://example.com");

    await renderSheet();
    await waitFor(() => expect(screen.getByText("붙여넣기")).toBeTruthy());
    await fireEvent.press(screen.getByText("붙여넣기"));
    await waitFor(() =>
      expect(
        screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
      ).toBe("https://example.com"),
    );
  });

  describe("붙여넣기 — 복사한 글에서 링크 찾기", () => {
    async function pasteText(text: string) {
      const Clipboard = jest.requireMock("expo-clipboard");
      Clipboard.hasStringAsync.mockResolvedValueOnce(true);
      Clipboard.getStringAsync.mockResolvedValueOnce(text);
      await renderSheet();
      await waitFor(() => expect(screen.getByText("붙여넣기")).toBeTruthy());
      await fireEvent.press(screen.getByText("붙여넣기"));
    }
    const urlInputValue = () =>
      screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value;

    test("글과 링크가 섞여 있으면 첫 번째 링크만 안내 없이 넣는다", async () => {
      await pasteText(
        "이 글 꼭 봐 https://toss.tech/a 그리고 https://toss.tech/b",
      );
      await waitFor(() => expect(urlInputValue()).toBe("https://toss.tech/a"));
      expect(screen.queryByText(/찾지 못했어요/)).toBeNull();
    });

    test("링크가 없는 글이면 칸을 비우고 실패 스낵바로 알린다", async () => {
      await pasteText("오늘 점심 뭐 먹지");
      expect(
        await screen.findByText("복사한 내용에서 링크 주소를 찾지 못했어요"),
      ).toBeOnTheScreen();
      expect(screen.queryByText("다시 시도")).toBeNull();
      expect(urlInputValue()).toBe("");
    });

    test("저장할 수 없는 링크면 칸을 비우고 사유 문구를 스낵바로 알린다", async () => {
      await pasteText("여기 https://toss.tech@evil.com 눌러봐");
      expect(
        await screen.findByText(
          "보안상 계정 정보(@)가 담긴 링크는 저장할 수 없어요",
        ),
      ).toBeOnTheScreen();
      expect(urlInputValue()).toBe("");
    });

    test("클립보드가 비어 있으면 아무 일도 없다", async () => {
      await pasteText("   ");
      await act(async () => {});
      expect(screen.queryByText(/찾지 못했어요/)).toBeNull();
      expect(urlInputValue()).toBe("");
    });
  });

  test("클립보드 읽기가 실패해도 크래시 없이 console.error 로만 남긴다", async () => {
    const Clipboard = jest.requireMock("expo-clipboard");
    const error = new Error("clipboard denied");
    Clipboard.hasStringAsync.mockResolvedValueOnce(true);
    Clipboard.getStringAsync.mockRejectedValueOnce(error);
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await renderSheet();
    await waitFor(() => expect(screen.getByText("붙여넣기")).toBeTruthy());
    await fireEvent.press(screen.getByText("붙여넣기"));
    await waitFor(() => expect(consoleError).toHaveBeenCalledWith(error));
    expect(
      screen.getByPlaceholderText("링크 주소를 입력해주세요"),
    ).toBeTruthy();

    consoleError.mockRestore();
  });

  test("유효 URL 입력 후 blur 하면 프리뷰 카드가 뜬다", async () => {
    mockGetByUrl({
      "/links/preview": {
        title: "프리뷰 제목",
        source: "toss.tech",
        thumbnailUrl: "https://img.test/og.png",
      },
    });
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "https://toss.tech/x");
    await fireEvent(input, "blur");
    expect(await screen.findByText("프리뷰 제목")).toBeOnTheScreen();
  });

  test("올바른 주소를 붙여넣으면 blur 없이도 프리뷰 카드가 바로 뜬다", async () => {
    mockGetByUrl({
      "/links/preview": {
        title: "프리뷰 제목",
        source: "toss.tech",
        thumbnailUrl: "https://img.test/og.png",
      },
    });
    await renderSheet();
    await fireEvent.changeText(
      screen.getByPlaceholderText("링크 주소를 입력해주세요"),
      "https://toss.tech/x",
    );
    expect(await screen.findByText("프리뷰 제목")).toBeOnTheScreen();
  });

  // 입력 중간의 주소(https://t, naver.co)도 형식은 올바르다 — 쉬었다는 이유로 확정하면 엉뚱한 미리보기가 뜬다.
  test("한 글자씩 입력하다 멈춰도 프리뷰를 요청하지 않고, blur 하면 요청한다", async () => {
    const previewRequestOf = (url: string) =>
      ["/links/preview", expect.objectContaining({ params: { url } })] as const;
    await renderSheet();
    const urlInput = () =>
      screen.getByPlaceholderText("링크 주소를 입력해주세요");
    for (let length = 1; length <= "https://t".length; length++) {
      await fireEvent.changeText(urlInput(), "https://t".slice(0, length));
    }
    await wait(TYPING_PAUSE_MS);
    expect(mockGet).not.toHaveBeenCalledWith(...previewRequestOf("https://t"));

    await fireEvent(urlInput(), "blur");
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith(...previewRequestOf("https://t")),
    );
  });

  // 입력칸이 다시 만들어지면 입력 중이던 포커스(키보드)를 잃는다.
  test("프리뷰 카드가 떠도 주소 입력칸은 다시 만들어지지 않는다", async () => {
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "https://toss.tech/x");
    await screen.findByText("기본");

    // toBe 로 요소를 직접 비교하면 실패할 때 트리 전체를 출력하느라 멈춘다.
    expect(
      screen.getByPlaceholderText("링크 주소를 입력해주세요") === input,
    ).toBe(true);
  });

  // 프리뷰는 blur 로 확정되지만, 비우는 순간엔 확정할 URL 이 없으니 카드도 바로 걷어야 한다.
  test("URL 을 (x) 로 지우면 프리뷰 카드도 사라진다", async () => {
    mockGetByUrl({
      "/links/preview": {
        title: "프리뷰 제목",
        source: "toss.tech",
        thumbnailUrl: "https://img.test/og.png",
      },
    });
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "https://toss.tech/x");
    await fireEvent(input, "blur");
    await screen.findByText("프리뷰 제목");

    await fireEvent.press(screen.getByLabelText("입력 지우기"));

    expect(screen.queryByText("프리뷰 제목")).not.toBeOnTheScreen();
    expect(screen.getByPlaceholderText("링크 주소를 입력해주세요")).toHaveProp(
      "value",
      "",
    );
  });

  test("추출 실패 시 도메인 폴백 카드를 보여준다", async () => {
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockGet.mockImplementation((url: string) => {
      if (url === "/links/preview") return Promise.reject(new Error("500"));
      if (url === "/folders")
        return Promise.resolve({
          data: { success: true, data: FOLDERS_RESPONSE },
        });
      return Promise.reject(new Error(`unhandled GET ${url}`));
    });
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "https://toss.tech/x");
    await fireEvent(input, "blur");
    expect(await screen.findByText("toss.tech")).toBeOnTheScreen();
    spy.mockRestore();
  });

  test("무효 URL 로 blur 하면 프리뷰를 요청하지 않는다", async () => {
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "not-a-url");
    await fireEvent(input, "blur");
    expect(mockGet).not.toHaveBeenCalledWith(
      "/links/preview",
      expect.anything(),
    );
  });

  test("스킴 없이 입력한 주소로 blur 하면 https 주소로 프리뷰를 요청한다", async () => {
    await renderSheet();
    const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
    await fireEvent.changeText(input, "naver.me/xYz1");
    await fireEvent(input, "blur");
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith(
        "/links/preview",
        expect.objectContaining({ params: { url: "https://naver.me/xYz1" } }),
      ),
    );
  });

  // 시스템 시간을 전진시켜야 하는 유일한 시나리오 — 페이크 타이머 전환이 이후 테스트의
  // RNTL 렌더를 오염시키는 것을 막기 위해 스위트의 마지막 테스트로 둔다.
  test("리마인드가 과거 시각이면 저장 차단 + 안내", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      jest.setSystemTime(new Date("2026-08-26T14:32:00"));

      await renderSheet();
      await fillValidUrl();

      const toggleUser = userEvent.setup({
        advanceTimers: jest.advanceTimersByTime,
      });
      await toggleUser.press(screen.getByRole("switch"));

      // 토글 on 기본값은 "내일 14:45"(현재+15분 올림) — 그 시각을 지나도록 시스템 시간을 전진시킨다.
      jest.setSystemTime(new Date("2026-08-28T00:00:00"));

      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await user.press(screen.getByLabelText("저장"));

      expect(
        await screen.findByText(
          "선택한 시간이 이미 지났어요. 날짜나 시간을 변경해 주세요",
        ),
      ).toBeTruthy();
      expect(mockPost).not.toHaveBeenCalled();
      expect(mockDispatch).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  test("share 파라미터가 있으면 공유 URL 로 필드와 프리뷰를 미리 채운다", async () => {
    mockSearchParams.current = {
      share: encodeSharedUrl("https://toss.tech/a?b=1&c=2"),
    };
    mockGetByUrl();
    await renderSheet();

    expect(
      screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
    ).toBe("https://toss.tech/a?b=1&c=2");
    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith(
        "/links/preview",
        expect.objectContaining({
          params: expect.objectContaining({
            url: "https://toss.tech/a?b=1&c=2",
          }),
        }),
      ),
    );
  });

  describe("제목 수정", () => {
    const TITLE_PREVIEW = {
      title: "프리뷰 제목",
      source: "toss.tech",
      thumbnailUrl: null,
    };

    async function openPreview(url = "https://toss.tech/x") {
      mockGetByUrl({ "/links/preview": TITLE_PREVIEW });
      await renderSheet();
      const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
      await fireEvent.changeText(input, url);
      await fireEvent(input, "blur");
      await screen.findByText("프리뷰 제목");
    }

    const urlInput = () =>
      screen.getByPlaceholderText("링크 주소를 입력해주세요");

    async function editTitle(title: string) {
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "제목 수정" }));
      await fireEvent.changeText(
        screen.getByDisplayValue("프리뷰 제목"),
        title,
      );
    }

    // 수정 중에 헤더 [저장]을 눌러도 입력 중인 제목으로 저장한다(시안 G-2).
    test("고친 제목을 앞뒤 공백을 빼고 customTitle 로 저장한다", async () => {
      await openPreview();
      await editTitle("  다시 읽을 글 ");
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({ customTitle: "다시 읽을 글" }),
        ),
      );
    });

    // 제목을 고쳐 본 사용자에게는 상세의 제목 수정 도움말을 띄우지 않는다.
    test("고친 제목으로 저장하면 도움말을 다시 띄우지 않게 기록한다", async () => {
      jest.mocked(markTitleEditHelpDone).mockClear();
      await openPreview();
      await editTitle("다시 읽을 글");
      await pressSave();

      await waitFor(() =>
        expect(markTitleEditHelpDone).toHaveBeenCalledTimes(1),
      );
    });

    test("제목을 고치지 않고 저장하면 기록하지 않는다", async () => {
      jest.mocked(markTitleEditHelpDone).mockClear();
      await openPreview();
      await pressSave();

      await waitFor(() => expect(mockPost).toHaveBeenCalled());
      expect(markTitleEditHelpDone).not.toHaveBeenCalled();
    });

    test("원본 제목과 같게 두면 customTitle: null 로 저장한다", async () => {
      await openPreview();
      await editTitle("프리뷰 제목");
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({ customTitle: null }),
        ),
      );
    });

    test("512자를 넘고 앞에 줄바꿈이 있는 원본 제목도 손대지 않고 끝내면 customTitle: null", async () => {
      const longTitle = `\r\n${"가".repeat(600)}`;
      mockGetByUrl({
        "/links/preview": { ...TITLE_PREVIEW, title: longTitle },
      });
      await renderSheet();
      const input = screen.getByPlaceholderText("링크 주소를 입력해주세요");
      await fireEvent.changeText(input, "https://toss.tech/x");
      await fireEvent(input, "blur");
      const user = userEvent.setup();
      await user.press(
        await screen.findByRole("button", { name: "제목 수정" }),
      );
      await user.press(screen.getByRole("button", { name: "제목 수정 완료" }));
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({ customTitle: null }),
        ),
      );
    });

    // 고친 제목은 이전 링크의 것이다 — 다른 주소의 미리보기가 뜨면 버린다.
    test("제목을 고친 뒤 URL 을 다른 주소로 바꾸면 고친 제목을 버린다", async () => {
      await openPreview();
      await editTitle("다시 읽을 글");
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "제목 수정 완료" }));

      await fireEvent.changeText(urlInput(), "https://toss.tech/y");
      await fireEvent(urlInput(), "blur");
      expect(await screen.findByText("프리뷰 제목")).toBeOnTheScreen();
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({
            url: "https://toss.tech/y",
            customTitle: null,
          }),
        ),
      );
    });

    test("같은 주소로 다시 확정하면 고친 제목을 유지한다", async () => {
      await openPreview();
      await editTitle("다시 읽을 글");
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "제목 수정 완료" }));

      await fireEvent(urlInput(), "blur");
      expect(screen.getByText("다시 읽을 글")).toBeOnTheScreen();
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({ customTitle: "다시 읽을 글" }),
        ),
      );
    });

    test("주소를 한 글자 고쳤다가 같은 주소로 되돌리면 고친 제목을 유지한다", async () => {
      await openPreview();
      await editTitle("다시 읽을 글");
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "제목 수정 완료" }));

      await fireEvent.changeText(urlInput(), "https://toss.tech/xy");
      await wait(TYPING_PAUSE_MS);
      await fireEvent.changeText(urlInput(), "https://toss.tech/x");
      await wait(TYPING_PAUSE_MS);
      await fireEvent(urlInput(), "blur");
      expect(screen.getByText("다시 읽을 글")).toBeOnTheScreen();
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({
            url: "https://toss.tech/x",
            customTitle: "다시 읽을 글",
          }),
        ),
      );
    });

    // 주소만 고치고 확정(blur) 없이 바로 저장하면 고친 제목은 이전 주소의 것이다.
    test("주소를 바꾸고 확정 전에 저장하면 고친 제목을 보내지 않는다", async () => {
      await openPreview();
      await editTitle("다시 읽을 글");
      await fireEvent.changeText(urlInput(), "https://toss.tech/y");
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith(
          "/links",
          expect.objectContaining({
            url: "https://toss.tech/y",
            customTitle: null,
          }),
        ),
      );
    });
  });

  describe("튜토리얼", () => {
    const TUTORIAL_URL = "https://www.instagram.com/p/DgPUUjqGECQ/";

    beforeEach(() => {
      // 튜토리얼 시트는 안드로이드 화면 읽기에서 뒤를 숨긴다 — 조작 대상은 그대로 찾는다.
      configure({ defaultIncludeHiddenElements: true });
      resetTutorial();
      jest.mocked(requestReviewAfterSave).mockClear();
      startTutorial({ userId: 7, linkUrl: TUTORIAL_URL, step: 1 });
    });

    afterEach(() => {
      configure({ defaultIncludeHiddenElements: false });
      resetTutorial();
    });

    // 같은 저장 시트라 튜토리얼에서만 숨기는 예외를 두지 않는다(시안 핸드오프).
    test("튜토리얼 저장 시트에도 제목 수정 버튼이 보인다", async () => {
      await renderSheet();
      expect(
        await screen.findByRole("button", { name: "제목 수정" }),
      ).toBeOnTheScreen();
    });

    test("1단계에서 열리면 2단계로 가고 튜토리얼 링크를 채운다", async () => {
      await renderSheet();

      expect(getTutorialState().step).toBe(2);
      expect(
        screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
      ).toBe(TUTORIAL_URL);
      expect(screen.getByText("리마인드를 켜 보세요")).toBeOnTheScreen();
    });

    test("저장하면 오전 9시 리마인드로 저장하고, 스낵바·후기 요청 없이 닫고 5단계로 간다", async () => {
      await renderSheet();
      const user = userEvent.setup();
      await user.press(screen.getByRole("switch", { name: "리마인드" }));
      await pressSave();

      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith("/links", {
          url: TUTORIAL_URL,
          folderId: null,
          memo: null,
          customTitle: null,
          reminderAt: expect.stringMatching(/T09:00:00\+09:00$/),
        }),
      );
      await waitFor(() => expect(mockDispatch).toHaveBeenCalled());
      expect(mockTrackEvent).toHaveBeenCalledWith(
        {
          event_name: "link_saved",
          custom_data: { entry_point: "onboarding" },
        },
        { flushSoon: true },
      );
      expect(requestReviewAfterSave).not.toHaveBeenCalled();
      expect(screen.queryByText("링크를 저장했어요")).toBeNull();
      expect(getTutorialState().step).toBe(5);
      expect(writeTutorialStage).toHaveBeenCalledWith(7, "saved");
    });

    test("화면 읽기로 저장을 실행해도 link.save 클릭을 한 번 수집한다", async () => {
      await renderSheet();
      await act(() => runTutorialTargetAction("save"));

      await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
      const clicks = mockTrackEvent.mock.calls.filter(
        ([event]) => event.event_name === "component_clicked",
      );
      expect(clicks).toEqual([
        [
          {
            event_name: "component_clicked",
            custom_data: expect.objectContaining({ label: "link.save" }),
          },
        ],
      ]);
    });

    test("이미 저장된 링크(409)면 성공으로 보고 목록을 다시 불러와 그 링크 카드로 5단계를 간다", async () => {
      const invalidateSpy = jest.spyOn(
        QueryClient.prototype,
        "invalidateQueries",
      );
      const { ApiError } = jest.requireActual("@shared/api/errors");
      mockPost.mockRejectedValueOnce(
        new ApiError({
          status: 409,
          data: {
            success: false,
            error: {
              code: 409,
              errorCode: 930003,
              message: "이미 저장한 링크입니다.",
              timestamp: "2026-08-26T00:00:00.000Z",
              linkId: 77,
            },
          },
        }),
      );
      await renderSheet();
      await pressSave();

      await waitFor(() => expect(getTutorialState().step).toBe(5));
      expect(mockDispatch).toHaveBeenCalled();
      expect(screen.queryByText("이미 저장된 링크예요")).toBeNull();
      expect(isTutorialCard(77, false)).toBe(true);
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["link", "list"],
      });
    });

    test("알림이 닿지 않으면 완료 스낵바 대신 경고는 띄운다", async () => {
      jest.mocked(checkReminderDelivery).mockResolvedValueOnce("undeliverable");
      await renderSheet();
      await userEvent
        .setup()
        .press(screen.getByRole("switch", { name: "리마인드" }));
      await pressSave();

      expect(
        await screen.findByText(
          "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요",
        ),
      ).toBeTruthy();
      expect(screen.queryByText("링크를 저장했어요")).toBeNull();
    });

    test("공유 확장 직접 입력으로 열리면 튜토리얼 시트가 아니다", async () => {
      mockSearchParams.current = {
        share: encodeSharedUrl("https://shared.example.com"),
      };
      await renderSheet();

      expect(getTutorialState().step).toBe(1);
      expect(
        screen.getByPlaceholderText("링크 주소를 입력해주세요").props.value,
      ).toBe("https://shared.example.com");
    });

    test("건너뛰면 저장 없이 시트를 닫는다", async () => {
      await renderSheet();
      await userEvent.setup().press(screen.getByText("건너뛰기"));

      expect(mockDispatch).toHaveBeenCalled();
      expect(mockPost).not.toHaveBeenCalled();
      expect(getTutorialState().step).toBe(0);
    });
  });
});
