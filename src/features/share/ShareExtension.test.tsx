// 루트가 SafeAreaProvider 를 직접 감싼다 — jest 엔 네이티브 인셋 측정이 없어 라이브러리 mock 으로 대체한다.
jest.mock(
  "react-native-safe-area-context",
  () => require("react-native-safe-area-context/jest/mock").default,
);
jest.mock("@/features/reminder-prompt/reminderPromptPending", () => ({
  markReminderPromptPending: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/features/share-guide/shareExtensionUsage", () => ({
  markShareExtensionUsed: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("expo-share-extension", () => ({
  close: jest.fn(),
  openHostApp: jest.fn(),
  contentReady: jest.fn(),
}));
jest.mock("@shared/api", () => {
  const errors = jest.requireActual("@shared/api/errors");
  const token = jest.requireActual("@shared/api/token");
  const contracts = jest.requireActual("@shared/api/auth.contracts");
  return {
    apiClient: { get: jest.fn(), post: jest.fn() },
    refreshAccessToken: jest.fn(),
    getPendingRefresh: () => null,
    ...errors,
    ...token,
    ...contracts,
  };
});
const mockGetIdToken = jest.fn();
jest.mock("@/features/auth/hooks/useSocialAuth", () => ({
  useSocialAuth: () => ({ getIdToken: mockGetIdToken }),
}));
let mockIsAndroid = false;
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  get isIOS() {
    return !mockIsAndroid;
  },
  get isAndroid() {
    return mockIsAndroid;
  },
  isWeb: false,
  isServer: false,
}));

import {
  apiClient,
  clearTokens,
  refreshAccessToken,
  setAccessToken,
  setTokenPersistence,
  setTokens,
} from "@shared/api";
import { ApiError, UnauthorizedError } from "@shared/api/errors";
import {
  act,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { close, openHostApp } from "expo-share-extension";
import { AccessibilityInfo } from "react-native";

import { encodeSharedUrl } from "@/constants/routes.constants";

import { markReminderPromptPending } from "@/features/reminder-prompt/reminderPromptPending";
import { markShareExtensionUsed } from "@/features/share-guide/shareExtensionUsage";
import { ShareExtension } from "./ShareExtension";

const mockPost = apiClient.post as jest.Mock;
const mockGet = apiClient.get as jest.Mock;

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
  data: {
    success: true,
    data: {
      title: "토스 기술 블로그",
      source: "toss.tech",
      thumbnailUrl: null,
    },
  },
};

function folderRequestCount() {
  return mockGet.mock.calls.filter(([path]) => path === "/folders").length;
}

// 리마인드 프리셋은 "오늘 + N일" 을 저장한다 — 실행 시각에 맞춰 기대 날짜를 만든다.
function dateAfterDays(days: number) {
  const target = new Date();
  target.setDate(target.getDate() + days);
  return [
    target.getFullYear(),
    String(target.getMonth() + 1).padStart(2, "0"),
    String(target.getDate()).padStart(2, "0"),
  ].join("-");
}

function duplicateError(linkId?: number) {
  return new ApiError({
    status: 409,
    data: {
      success: false,
      error: {
        code: 409,
        errorCode: 930003,
        message: "이미 저장한 링크입니다.",
        timestamp: "",
        ...(linkId != null ? { linkId } : {}),
      },
    },
  } as never);
}

function unauthorizedError() {
  return new UnauthorizedError({
    status: 401,
    data: {
      success: false,
      error: {
        code: 401,
        errorCode: 950001,
        message: "유효하지 않은 토큰입니다.",
        timestamp: "",
      },
    },
  } as never);
}

// jest 에는 레이아웃이 없어 시트가 올라오지 않는다(올라오기 전엔 백드롭이 잠겨 있다) — 콘텐츠 높이를 알려 띄운다.
async function showSheet() {
  const content = screen.getByTestId("share-sheet-handle").parent;
  await act(async () => {
    content?.props.onLayout({
      nativeEvent: { layout: { x: 0, y: 0, width: 375, height: 600 } },
    });
  });
}

let storedRefreshToken: string | null = "rtk";

const mockRefreshAccessToken = refreshAccessToken as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockIsAndroid = false;
  // 익스텐션 프로세스와 같은 조건 — index.share.js 가 세우는 플래그.
  globalThis.__promise9ShareExtension = true;
  mockRefreshAccessToken.mockResolvedValue("atk");
  // 메모리 액세스 토큰은 모듈 전역 — 앞 테스트의 로그인이 남긴 값을 비워 진입 조건을 통일한다.
  setAccessToken(null);
  storedRefreshToken = "rtk";
  setTokenPersistence({
    getRefreshToken: async () => storedRefreshToken,
    setRefreshToken: async (token) => {
      storedRefreshToken = token;
    },
  });
  mockGet.mockImplementation((url: string) => {
    if (url === "/links/preview") {
      return Promise.resolve(PREVIEW_RESPONSE);
    }
    return Promise.resolve({ data: { success: true, data: FOLDERS_RESPONSE } });
  });
});

afterEach(() => {
  globalThis.__promise9ShareExtension = undefined;
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockImplementation(() => Promise.resolve(false));
});

test("열리면 공유 확장 사용을 한 번 기록한다 — 로그아웃 상태여도", async () => {
  storedRefreshToken = null;
  await render(<ShareExtension url="https://toss.tech/a" />);
  await waitFor(() => expect(markShareExtensionUsed).toHaveBeenCalled());
  expect(markShareExtensionUsed).toHaveBeenCalledTimes(1);
});

test("공유받은 URL 을 표시한다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  expect(await screen.findByText("https://toss.tech/a")).toBeOnTheScreen();
});

test("공유 URL 의 프리뷰 제목을 카드에 보여준다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  expect(await screen.findByText("토스 기술 블로그")).toBeOnTheScreen();
});

test("취소를 누르면 퇴장 애니메이션 후 익스텐션을 닫는다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  await userEvent.setup().press(await screen.findByText("취소"));
  await waitFor(() => expect(close).toHaveBeenCalled());
});

test("저장 성공 → 성공 시트, '링크 보러가기'는 저장한 링크 상세를 연다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 42 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));

  expect(await screen.findByText("링크 저장을 완료했어요")).toBeOnTheScreen();
  expect(mockPost).toHaveBeenCalledWith("/links", {
    url: "https://toss.tech/a",
    folderId: null,
    memo: null,
    reminderAt: null,
  });

  await user.press(screen.getByText("링크 보러가기"));
  expect(openHostApp).toHaveBeenCalledWith("link/42");
});

test("'링크 보러가기'를 여러 번 눌러도 앱은 한 번만 연다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 42 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));
  await user.press(await screen.findByText("링크 보러가기"));
  await user.press(screen.getByText("링크 보러가기"));

  expect(openHostApp).toHaveBeenCalledTimes(1);
});

test("중복 저장 → 중복 시트, '링크 보러가기'는 기존 링크 상세를 연다", async () => {
  mockPost.mockRejectedValue(duplicateError(77));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));

  expect(await screen.findByText("이미 저장된 링크예요")).toBeOnTheScreen();
  expect(
    screen.getByText("이전에 저장한 링크를 확인해보세요"),
  ).toBeOnTheScreen();

  await user.press(screen.getByText("링크 보러가기"));
  expect(openHostApp).toHaveBeenCalledWith("link/77");
});

test("중복인데 linkId 가 없으면(구버전 응답) '링크 보러가기'는 홈을 연다", async () => {
  mockPost.mockRejectedValue(duplicateError());
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));
  await user.press(await screen.findByText("링크 보러가기"));
  expect(openHostApp).toHaveBeenCalledWith("/");
});

test("저장 실패 → 실패 시트, '다시 시도'가 같은 URL 로 재요청한다", async () => {
  mockPost.mockRejectedValue(new Error("network"));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));
  expect(await screen.findByText("링크를 저장하지 못했어요")).toBeOnTheScreen();
  expect(
    screen.getByText("네트워크 연결을 확인한 뒤 다시 시도해주세요"),
  ).toBeOnTheScreen();

  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 7 } } });
  await user.press(screen.getByText("다시 시도"));
  expect(await screen.findByText("링크 저장을 완료했어요")).toBeOnTheScreen();
  expect(mockPost).toHaveBeenCalledTimes(2);
});

test("3회 연속 실패 → 반복 실패 시트, '닫기'는 익스텐션을 닫는다", async () => {
  mockPost.mockRejectedValue(new Error("network"));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("저장"));
  expect(await screen.findByText("다시 시도")).toBeOnTheScreen();
  await user.press(screen.getByText("다시 시도"));
  expect(await screen.findByText("다시 시도")).toBeOnTheScreen();
  await user.press(screen.getByText("다시 시도"));

  expect(
    await screen.findByText("잠시 후 다시 시도해주세요"),
  ).toBeOnTheScreen();
  await user.press(screen.getByText("닫기"));
  await waitFor(() => expect(close).toHaveBeenCalled());
});

test("저장 불가 시트는 인터넷 끊김이 아닌 저장 불가 그래픽을 보여준다", async () => {
  await render(<ShareExtension url="이건 링크가 아니에요" />);

  const graphic = await screen.findByTestId("share-result-invalid-url");
  expect(graphic.props.source).toEqual(
    require("@/assets/images/share/result-retry-limit.png"),
  );
});

test("성공 시트는 성공 마스코트 그래픽을 보여준다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 42 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  expect(await screen.findByTestId("share-result-success")).toBeOnTheScreen();
});

test("중복 시트는 중복 마스코트 그래픽을 보여준다", async () => {
  mockPost.mockRejectedValue(duplicateError(77));
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  expect(await screen.findByTestId("share-result-duplicate")).toBeOnTheScreen();
});

test("폴더 목록을 칩으로 보여주고 기본 선택은 미분류다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);

  expect(await screen.findByText("디자인")).toBeOnTheScreen();
  expect(screen.getByText("개발")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("미분류").props.accessibilityState.selected,
  ).toBe(true);
});

test("폴더 칩을 선택해 저장하면 folderId 가 실린다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("디자인"));
  await user.press(screen.getByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ folderId: 1 }),
  );
});

test("폴더 추가 → 이름 입력·만들기 → 새 폴더가 목록에 추가되고 선택된다", async () => {
  // 생성 후에는 목록 재조회가 새 폴더를 담아 온다 — 칩의 자동 선택은 그 재조회가 트리거한다.
  let hasCreatedFolder = false;
  mockGet.mockImplementation((url: string) => {
    if (url === "/links/preview") {
      return Promise.resolve(PREVIEW_RESPONSE);
    }
    return Promise.resolve({
      data: {
        success: true,
        data: hasCreatedFolder
          ? {
              ...FOLDERS_RESPONSE,
              folders: [
                ...FOLDERS_RESPONSE.folders,
                {
                  folderId: 9,
                  folderName: "새폴더",
                  color: "#61a8ef",
                  linkCount: 0,
                  lastSavedAt: null,
                },
              ],
            }
          : FOLDERS_RESPONSE,
      },
    });
  });
  mockPost.mockImplementation((url: string) => {
    if (url === "/folders") {
      hasCreatedFolder = true;
      return Promise.resolve({
        data: {
          success: true,
          data: {
            folderId: 9,
            folderName: "새폴더",
            color: "#61a8ef",
            createdAt: "",
          },
        },
      });
    }
    return Promise.resolve({ data: { success: true, data: { linkId: 1 } } });
  });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("폴더 추가"));
  await user.type(
    screen.getByPlaceholderText("폴더 이름을 입력해주세요"),
    "새폴더",
  );
  await user.press(screen.getAllByText("저장").at(-1) as never);

  expect(await screen.findByText("새폴더")).toBeOnTheScreen();
  expect(
    screen.getByLabelText("새폴더").props.accessibilityState.selected,
  ).toBe(true);
  // 새 칩은 로컬 추가가 아니라 목록 재조회로 들어온다.
  expect(folderRequestCount()).toBe(2);

  await user.press(screen.getByText("저장"));
  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ folderId: 9 }),
  );
});

test("폴더 이름이 중복이면 안내 문구를 보여준다", async () => {
  const { ApiError } = jest.requireActual("@shared/api/errors");
  mockPost.mockRejectedValue(
    new ApiError({
      status: 409,
      data: {
        success: false,
        error: {
          code: 409,
          errorCode: 920002,
          message: "이미 존재하는 폴더 이름입니다.",
          timestamp: "",
        },
      },
    } as never),
  );
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("폴더 추가"));
  await user.type(
    screen.getByPlaceholderText("폴더 이름을 입력해주세요"),
    "디자인",
  );
  await user.press(screen.getAllByText("저장").at(-1) as never);

  expect(
    await screen.findByText("같은 이름의 폴더가 있어요"),
  ).toBeOnTheScreen();
});

test("폴더 개수 한도를 넘으면 한도를 안내한다", async () => {
  const { ApiError } = jest.requireActual("@shared/api/errors");
  mockPost.mockRejectedValue(
    new ApiError({
      status: 409,
      data: {
        success: false,
        error: {
          code: 409,
          errorCode: 920005,
          message: "폴더는 최대 30개까지 생성할 수 있습니다.",
          timestamp: "",
        },
      },
    } as never),
  );
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("폴더 추가"));
  await user.type(
    screen.getByPlaceholderText("폴더 이름을 입력해주세요"),
    "디자인",
  );
  await user.press(screen.getAllByText("저장").at(-1) as never);

  expect(
    await screen.findByText("폴더는 30개까지 만들 수 있어요"),
  ).toBeOnTheScreen();
});

test("리마인드는 기본 Off — reminderAt 없이(null) 저장된다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ reminderAt: null }),
  );
});

test("리마인드를 켜면 내일 날짜로 reminderAt 이 실린다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({
      reminderAt: expect.stringContaining(dateAfterDays(1)),
    }),
  );
});

test("프리셋 칩을 고르면 해당 날짜로 리마인드가 실린다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByLabelText("7일 후"));
  await user.press(screen.getByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({
      reminderAt: expect.stringContaining(dateAfterDays(7)),
    }),
  );
});

test("리마인드 날짜를 누르면 날짜 피커가 열리고 확인하면 닫힌다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  // 날짜 행은 남은 기간을 함께 보여준다 — 프리셋 칩("내일")과 겹치지 않는 라벨.
  await user.press(screen.getByText("1일 후"));
  expect(await screen.findByText("날짜 선택")).toBeOnTheScreen();

  await user.press(screen.getByText("확인"));
  expect(screen.queryByText("날짜 선택")).toBeNull();
});

test("리마인드 시간을 누르면 시간 피커가 열린다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText(/^(오전|오후) \d{1,2}:\d{2}$/));

  expect(await screen.findByText("시간 선택")).toBeOnTheScreen();
});

test("리마인드를 다시 끄면 reminderAt 없이 저장된다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ reminderAt: null }),
  );
});

test("메모를 입력해 저장하면 앞뒤 공백을 제거해 실린다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.type(
    await screen.findByPlaceholderText(
      "저장한 이유나 기억하고 싶은 점을 적어보세요",
    ),
    "  나중에 읽기  ",
  );
  await user.press(screen.getByText("저장"));

  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ memo: "나중에 읽기" }),
  );
});

test("폴더 목록 로딩이 실패해도 미분류로 저장할 수 있다", async () => {
  // 경계가 에러를 잡으면 React 가 그 에러를 console.error 로 넘긴다 —
  // 칩이 안 보이는 게 pending 때문이 아니라는 유일한 관측 지점(폴백이 null 이라 화면엔 흔적이 없다).
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  const hasCaughtFolderError = () =>
    spy.mock.calls.some(
      ([, error]) => error instanceof Error && error.message === "network",
    );
  // 프리뷰는 살려두고 폴더 조회만 실패시켜야 재시도 횟수가 정확해진다.
  mockGet.mockImplementation((url: string) => {
    if (url === "/links/preview") {
      return Promise.resolve(PREVIEW_RESPONSE);
    }
    return Promise.reject(new Error("network"));
  });
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);

  // 재시도 1회까지 소진되면 AsyncBoundary 의 에러 폴백(null)이 칩을 대신한다.
  await waitFor(() => expect(hasCaughtFolderError()).toBe(true), {
    timeout: 4000,
  });
  expect(folderRequestCount()).toBe(2);
  expect(screen.queryByText("미분류")).toBeNull();

  await userEvent.setup().press(screen.getByText("저장"));

  expect(await screen.findByText("링크 저장을 완료했어요")).toBeOnTheScreen();
  expect(mockPost).toHaveBeenCalledWith(
    "/links",
    expect.objectContaining({ folderId: null }),
  );
  spy.mockRestore();
});

test("리프레시 토큰이 없으면 로그인 시트를 먼저 보여준다", async () => {
  storedRefreshToken = null;
  await render(<ShareExtension url="https://toss.tech/a" />);

  expect(await screen.findByText("로그인이 필요해요")).toBeOnTheScreen();
  expect(screen.queryByText("저장")).not.toBeOnTheScreen();
  expect(mockGet).not.toHaveBeenCalledWith("/folders", expect.anything());
});

test("로그인에 성공하면 같은 시트에서 저장 화면으로 넘어가고 폴더를 불러온다", async () => {
  storedRefreshToken = null;
  mockGetIdToken.mockResolvedValue("google-id-token");
  mockPost.mockResolvedValue({
    data: {
      success: true,
      data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
    },
  });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("Google로 계속하기"));

  expect(await screen.findByText("저장")).toBeOnTheScreen();
  expect(await screen.findByText("디자인")).toBeOnTheScreen();
  expect(mockGet).toHaveBeenCalledWith("/folders", expect.anything());
});

// 닫자마자 네이티브가 프로세스를 끝내므로 로그인 결과(새 토큰)를 저장하기 전에 끊기면 안 된다.
// 동작 줄이기면 시트가 퇴장 애니메이션 없이 바로 닫기를 요청한다 — 닫기의 대기만 관찰한다.
test("로그인 요청이 진행 중이면 끝난 뒤에 익스텐션을 닫는다", async () => {
  jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
  storedRefreshToken = null;
  mockGetIdToken.mockResolvedValue("google-id-token");
  let resolveLogin!: (value: unknown) => void;
  mockPost.mockReturnValue(new Promise((resolve) => (resolveLogin = resolve)));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByText("Google로 계속하기"));
  await showSheet();
  await user.press(screen.getByLabelText("시트 닫기"));
  expect(close).not.toHaveBeenCalled();

  resolveLogin({
    data: {
      success: true,
      data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
    },
  });
  await waitFor(() => expect(close).toHaveBeenCalled());
});

test("저장 중 세션이 끊기면(refresh 실패로 토큰 삭제) 로그인 시트로 돌아간다", async () => {
  mockPost.mockImplementation(async () => {
    // client.ts 인터셉터가 refresh 실패 시 하는 일을 흉내 낸다.
    await clearTokens();
    throw unauthorizedError();
  });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  expect(await screen.findByText("로그인이 필요해요")).toBeOnTheScreen();
  expect(screen.getByText("다시 로그인해주세요")).toBeOnTheScreen();
});

// 저장 중이던 편집 시트가 그대로 사라지므로 잠금을 풀 주체가 없다 — 풀리지 않으면 로그인 시트를 닫을 수 없다.
test("저장 중 세션이 끊겨 로그인 시트로 돌아가면 시트 잠금이 풀린다", async () => {
  mockPost.mockImplementation(async () => {
    // client.ts 인터셉터가 refresh 실패 시 하는 일을 흉내 낸다.
    await clearTokens();
    throw unauthorizedError();
  });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  expect(await screen.findByText("로그인이 필요해요")).toBeOnTheScreen();
  await showSheet();
  expect(screen.getByLabelText("시트 닫기")).toBeEnabled();
});

test("세션 이탈 후 재로그인하면 편집 시트(저장 화면)로 돌아간다", async () => {
  mockPost.mockImplementation(async () => {
    // client.ts 인터셉터가 refresh 실패 시 하는 일을 흉내 낸다.
    await clearTokens();
    throw unauthorizedError();
  });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));
  expect(await screen.findByText("로그인이 필요해요")).toBeOnTheScreen();

  storedRefreshToken = "rtk";
  await act(async () => {
    await setTokens("atk", "rtk");
  });

  expect(await screen.findByText("저장")).toBeOnTheScreen();
});

test("제목과 URL 이 섞인 공유 텍스트는 URL 만 저장한다", async () => {
  mockPost.mockResolvedValueOnce({ data: { data: { linkId: 7 } } });
  await render(
    <ShareExtension
      url={
        "TypeScript 타입 호환성\nhttps://toss.tech/article/typescript-type-compatibility"
      }
    />,
  );
  await screen.findByText(
    "https://toss.tech/article/typescript-type-compatibility",
  );
  await userEvent.setup().press(await screen.findByText("저장"));
  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(
      "/links",
      expect.objectContaining({
        url: "https://toss.tech/article/typescript-type-compatibility",
      }),
    ),
  );
});

test("URL 형식이 아니면 저장을 누르기 전에 바로 저장 불가 시트를 보여준다", async () => {
  await render(<ShareExtension url="이건 링크가 아니에요" />);
  const user = userEvent.setup();

  expect(
    await screen.findByText("저장할 수 있는 링크가 없어요"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("저장")).toBeNull();
  expect(mockPost).not.toHaveBeenCalled();
  expect(mockRefreshAccessToken).not.toHaveBeenCalled();

  await user.press(screen.getByText("닫기"));
  await waitFor(() => expect(close).toHaveBeenCalled());
});

test("로그인 상태로 진입하면 저장 시트를 띄우기 전에 액세스 토큰을 한 번 재발급한다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);

  expect(await screen.findByText("저장")).toBeOnTheScreen();
  expect(mockRefreshAccessToken).toHaveBeenCalledTimes(1);
});

test("저장 시트 스크롤은 키보드 높이만큼 인셋을 넣어 메모 입력이 가려지지 않게 한다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  const scroll = await screen.findByTestId("share-entry-scroll");
  expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
});

test("백드롭을 탭하면 익스텐션을 닫는다", async () => {
  await render(<ShareExtension url="https://toss.tech/a" />);
  await screen.findByTestId("share-entry-scroll");
  await showSheet();
  await userEvent.setup().press(screen.getByLabelText("시트 닫기"));
  await waitFor(() => expect(close).toHaveBeenCalled());
});

// 잠긴 백드롭이 탭에 닫히지 않는 동작 자체는 ShareSheet.test 가 본다 — 여기선 저장 상태가 잠금으로 이어지는지만.
test("저장 중에는 백드롭을 잠가 탭해도 닫히지 않는다", async () => {
  let resolvePost!: (value: unknown) => void;
  mockPost.mockReturnValue(new Promise((resolve) => (resolvePost = resolve)));
  await render(<ShareExtension url="https://toss.tech/a" />);
  await screen.findByText("저장");
  await showSheet();
  await userEvent.setup().press(screen.getByText("저장"));
  expect(screen.getByLabelText("시트 닫기")).toBeDisabled();

  resolvePost({ data: { success: true, data: { linkId: 1 } } });
  expect(await screen.findByText("링크 저장을 완료했어요")).toBeOnTheScreen();
  expect(screen.getByLabelText("시트 닫기")).toBeEnabled();
});

// iOS 는 지도·SNS 앱이 링크를 텍스트로 공유한다 — 익스텐션이 text 로 받는다.
test("텍스트로 공유된 스킴 없는 지도 링크를 https 로 보정해 저장한다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 7 } } });
  await render(
    <ShareExtension text={"[네이버 지도]\n스타벅스 강남점\nnaver.me/xYz1"} />,
  );

  expect(await screen.findByText("https://naver.me/xYz1")).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByText("저장"));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(
      "/links",
      expect.objectContaining({ url: "https://naver.me/xYz1" }),
    ),
  );
});

test("앱 전용 스킴 링크 공유를 저장한다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 8 } } });
  await render(<ShareExtension url="nmap://place?id=123" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(
      "/links",
      expect.objectContaining({ url: "nmap://place?id=123" }),
    ),
  );
});

test("위험한 스킴 공유는 저장하지 않고 링크를 찾지 못했다고 안내한다", async () => {
  await render(<ShareExtension text="javascript:alert(1)" />);

  expect(
    await screen.findByText("공유한 내용에서 링크 주소를 찾지 못했어요"),
  ).toBeOnTheScreen();
  expect(mockPost).not.toHaveBeenCalled();
});

// 링크를 못 찾았다고 원문 전체를 링크로 받으면 파일명·메모·Wi-Fi QR 까지 저장된다.
test("링크가 없는 한 토큰 공유는 원문을 링크로 저장하지 않는다", async () => {
  await render(<ShareExtension text="todo:장보기" />);

  expect(
    await screen.findByText("공유한 내용에서 링크 주소를 찾지 못했어요"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("저장")).toBeNull();
  expect(mockPost).not.toHaveBeenCalled();
});

test("공유한 링크가 규칙에 어긋나면 저장하지 않고 이유를 안내한다", async () => {
  await render(<ShareExtension url="https://toss.tech@evil.com/a" />);

  expect(
    await screen.findByText(
      "보안상 계정 정보(@)가 담긴 링크는 저장할 수 없어요",
    ),
  ).toBeOnTheScreen();
  expect(screen.getByText("저장할 수 있는 링크가 없어요")).toBeOnTheScreen();
  expect(mockPost).not.toHaveBeenCalled();
});

test("공유 텍스트 속 링크를 감싼 괄호·문장 부호는 걷어내고 저장한다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 9 } } });
  await render(
    <ShareExtension text="자세한 내용은 누리집(https://www.korea.kr)에서 확인하세요." />,
  );

  expect(await screen.findByText("https://www.korea.kr")).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByText("저장"));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith(
      "/links",
      expect.objectContaining({ url: "https://www.korea.kr" }),
    ),
  );
});

test("미로그인 iOS 카카오 인계는 공유 텍스트 전체가 아니라 찾은 링크만 넘긴다", async () => {
  storedRefreshToken = null;
  await render(
    <ShareExtension text={"[네이버 지도]\n스타벅스 강남점\nnaver.me/xYz1"} />,
  );

  await userEvent.setup().press(await screen.findByText("카카오로 계속하기"));

  expect(openHostApp).toHaveBeenCalledWith(
    `login?next=create-link&share=${encodeSharedUrl("https://naver.me/xYz1")}`,
  );
});

// 로그인해도 저장할 링크가 없다 — 로그인부터 시키지 않는다.
test("링크가 없는 공유는 로그인을 묻기 전에 저장할 수 없다고 안내한다", async () => {
  storedRefreshToken = null;
  await render(<ShareExtension text="오늘 저녁 메뉴 추천 좀 해줘" />);

  expect(
    await screen.findByText("공유한 내용에서 링크 주소를 찾지 못했어요"),
  ).toBeOnTheScreen();
  expect(screen.queryByText("로그인이 필요해요")).toBeNull();
});

test("웹 주소가 아닌 한 토큰 공유는 '앱에서 직접 입력' 에 원문을 채우지 않는다", async () => {
  await render(<ShareExtension text="WIFI:S:x;T:WPA;P:secret123;;" />);

  await userEvent.setup().press(await screen.findByText("앱에서 직접 입력"));

  expect(openHostApp).toHaveBeenCalledWith("create-link");
});

test("URL 이 없는 공유에서 '앱에서 직접 입력' 을 누르면 인앱 저장 시트를 연다", async () => {
  await render(<ShareExtension url="이건 링크가 아니에요" />);

  await userEvent.setup().press(await screen.findByText("앱에서 직접 입력"));

  expect(openHostApp).toHaveBeenCalledWith("create-link");
  expect(mockPost).not.toHaveBeenCalled();
});

test("리마인드를 켜고 저장에 성공하면 푸시 안내를 대기로 남긴다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText("저장"));

  await screen.findByText("링크 저장을 완료했어요");
  expect(markReminderPromptPending).toHaveBeenCalledTimes(1);
});

test("리마인드 없이 저장하면 푸시 안내를 대기로 남기지 않는다", async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { linkId: 1 } } });
  await render(<ShareExtension url="https://toss.tech/a" />);

  await userEvent.setup().press(await screen.findByText("저장"));

  await screen.findByText("링크 저장을 완료했어요");
  expect(markReminderPromptPending).not.toHaveBeenCalled();
});

test("리마인드를 켜도 중복 저장이면 푸시 안내를 대기로 남기지 않는다", async () => {
  mockPost.mockRejectedValue(duplicateError(77));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText("저장"));

  await screen.findByText("이미 저장된 링크예요");
  expect(markReminderPromptPending).not.toHaveBeenCalled();
});

test("리마인드를 켜도 저장에 실패하면 푸시 안내를 대기로 남기지 않는다", async () => {
  mockPost.mockRejectedValue(new Error("network"));
  await render(<ShareExtension url="https://toss.tech/a" />);
  const user = userEvent.setup();

  await user.press(await screen.findByLabelText("리마인드"));
  await user.press(screen.getByText("저장"));

  await waitFor(() => expect(mockPost).toHaveBeenCalled());
  expect(markReminderPromptPending).not.toHaveBeenCalled();
});
