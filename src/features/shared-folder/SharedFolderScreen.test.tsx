jest.mock("@shared/api", () => ({
  apiClient: { get: jest.fn(), post: jest.fn() },
}));

const mockPlatform = { isWeb: false };
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  get isWeb() {
    return mockPlatform.isWeb;
  },
  get isIOS() {
    return !mockPlatform.isWeb;
  },
  isAndroid: false,
  isServer: false,
}));

const mockDevice = { isMobileWeb: false };
jest.mock("@/hooks/useIsMobileWeb", () => ({
  useIsMobileWeb: () => mockDevice.isMobileWeb,
}));

const mockOpenUrlInPlace = jest.fn();
const mockTrackEvent = jest.fn((_input: unknown) => true);
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));
jest.mock("@/utils/openUrlInPlace", () => ({
  openUrlInPlace: (...args: unknown[]) => mockOpenUrlInPlace(...args),
}));

const mockOpenExternalUrl = jest.fn();
jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: (...args: unknown[]) => mockOpenExternalUrl(...args),
}));

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockStackOptions: {
  current?: { headerShown?: boolean; headerTransparent?: boolean };
} = {};
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  // 헤더는 Stack.Screen 의 options.header 로 넘긴다 — 목이 그 렌더 함수를 실제로 그린다.
  Stack: {
    Screen: ({
      options,
    }: {
      options?: {
        header?: () => React.ReactNode;
        headerShown?: boolean;
        headerTransparent?: boolean;
      };
    }) => {
      mockStackOptions.current = options;
      return options?.headerShown === false
        ? null
        : (options?.header?.() ?? null);
    },
  },
  useFocusEffect: (effect: () => void) =>
    require("react").useEffect(effect, [effect]),
  useLocalSearchParams: () => ({ token: "share-token" }),
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    back: jest.fn(),
    canGoBack: () => false,
  }),
}));

import { apiClient } from "@shared/api";
import { ApiError } from "@shared/api/errors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import type { AxiosResponse } from "axios";
import { Linking, StyleSheet } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import { createQueryClient } from "@/lib/queryClient";
import {
  consumeSharedFolderAutoSave,
  markSharedFolderAutoSave,
  requestSharedFolderAutoSave,
  resetSharedFolderAutoSaveForTest,
} from "@/lib/sharedFolderAutoSave";

import { SharedFolderScreen } from "./SharedFolderScreen";

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;

const sampleLink = {
  linkId: 11,
  url: "https://example.com/post",
  title: "피그마 파일 PSD로 변환하는 방법",
  source: "example.com",
  thumbnailUrl: null,
  savedAt: "2026-11-01T00:00:00.000Z",
};

const folderResponse = (
  links: unknown[],
  pagination = { nextCursor: null as string | null, hasNext: false },
) => ({
  data: {
    success: true,
    data: {
      folderName: "개발 블로그",
      color: "#61a8ef",
      sharedAt: "2026-11-09T12:34:56.000Z",
      links,
      pagination: { ...pagination, limit: 30 },
    },
  },
});

const apiError = (status: number, errorCode: number) =>
  new ApiError({
    status,
    data: {
      success: false,
      error: {
        code: status,
        errorCode,
        message: "공유되지 않았거나 공유가 끝난 폴더입니다.",
        timestamp: "2026-11-27T00:00:00.000Z",
      },
    },
  } as unknown as AxiosResponse);

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderScreen = ({
  isSignedIn = false,
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
} = {}) => {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>
          <SharedFolderScreen isSignedIn={isSignedIn} />
        </SnackbarProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
};

describe("SharedFolderScreen", () => {
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue(folderResponse([sampleLink]));
    mockReplace.mockClear();
    mockOpenExternalUrl.mockReset().mockResolvedValue("opened");
  });

  test("공유 토큰으로 폴더를 조회해 헤더에 폴더 이름, 그리드에 링크를 보여준다", async () => {
    await renderScreen();

    expect(await screen.findByText(sampleLink.title)).toBeOnTheScreen();
    expect(screen.getByText("개발 블로그")).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith(
      "/shared-folders/share-token",
      expect.objectContaining({ params: { limit: 30, cursor: undefined } }),
    );
  });

  // 시안 ⑯: 검색은 로그인이 필요하고 공유 폴더는 고칠 수 없다.
  test("헤더에는 뒤로 가기와 폴더 이름만 있다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);

    expect(screen.getByLabelText("뒤로 가기")).toBeOnTheScreen();
    expect(screen.queryByLabelText("검색")).not.toBeOnTheScreen();
    expect(screen.queryByLabelText("더보기")).not.toBeOnTheScreen();
    expect(mockStackOptions.current?.headerTransparent).toBe(true);
  });

  // 홈은 보호 라우트라 로그인 안 된 사람에게는 이동이 무시된다.
  test("로그인 안 된 사람의 뒤로 가기는 히스토리가 없으면 로그인으로 간다", async () => {
    const user = userEvent.setup();
    await renderScreen({ isSignedIn: false });
    await screen.findByText(sampleLink.title);

    await user.press(screen.getByLabelText("뒤로 가기"));

    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  test("처리 중이라 제목이 없는 링크는 출처로 채운다", async () => {
    mockGet.mockResolvedValue(
      folderResponse([{ ...sampleLink, title: null, thumbnailUrl: null }]),
    );
    await renderScreen();

    expect(await screen.findByText("example.com")).toBeOnTheScreen();
  });

  test("링크를 누르면 원문 주소를 연다", async () => {
    const user = userEvent.setup();
    await renderScreen();

    await user.press(await screen.findByLabelText(sampleLink.title));

    expect(mockOpenExternalUrl).toHaveBeenCalledWith(sampleLink.url);
  });

  test("열 수 없는 주소면 스낵바로 알린다", async () => {
    mockOpenExternalUrl.mockResolvedValue("blocked");
    const user = userEvent.setup();
    await renderScreen();

    await user.press(await screen.findByLabelText(sampleLink.title));

    expect(
      await screen.findByText("보안상 열 수 없는 링크예요"),
    ).toBeOnTheScreen();
  });

  test("스낵바는 [폴더 저장하기] 버튼을 가리지 않게 그 위 16px 에 뜬다", async () => {
    mockOpenExternalUrl.mockResolvedValue("blocked");
    const user = userEvent.setup();
    await renderScreen();

    await user.press(await screen.findByLabelText(sampleLink.title));
    await screen.findByText("보안상 열 수 없는 링크예요");

    // 버튼 48 + 바닥 여백 max(34, 20) + 16
    expect(
      StyleSheet.flatten(screen.getByTestId("snackbar-host").props.style)
        .bottom,
    ).toBe(48 + 34 + 16);
  });

  test("보던 중 다음 페이지에서 공유가 끝났으면 열람 불가 화면으로 바꾼다", async () => {
    mockGet
      .mockResolvedValueOnce(
        folderResponse([sampleLink], { nextCursor: "c2", hasNext: true }),
      )
      .mockRejectedValueOnce(apiError(404, 920004));
    await renderScreen();
    await screen.findByText(sampleLink.title);

    await fireEvent(
      screen.getByTestId("shared-folder-link-grid"),
      "endReached",
    );

    expect(
      await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
    ).toBeOnTheScreen();
  });

  test("끝까지 내리면 다음 커서로 이어서 조회한다", async () => {
    mockGet
      .mockResolvedValueOnce(
        folderResponse([sampleLink], { nextCursor: "c2", hasNext: true }),
      )
      .mockResolvedValueOnce(
        folderResponse([{ ...sampleLink, linkId: 12, title: "두 번째 링크" }]),
      );
    await renderScreen();
    await screen.findByText(sampleLink.title);

    await fireEvent(
      screen.getByTestId("shared-folder-link-grid"),
      "endReached",
    );

    expect(await screen.findByText("두 번째 링크")).toBeOnTheScreen();
    expect(mockGet).toHaveBeenLastCalledWith(
      "/shared-folders/share-token",
      expect.objectContaining({ params: { limit: 30, cursor: "c2" } }),
    );
  });

  describe("신고 안내", () => {
    afterEach(() => {
      mockPlatform.isWeb = false;
    });

    test("웹은 목록 끝에 신고 메일 주소를 보여주고, 누르면 공유 링크와 폴더 이름을 채운 메일을 연다", async () => {
      mockPlatform.isWeb = true;
      const openURL = jest
        .spyOn(Linking, "openURL")
        .mockResolvedValue(undefined);
      await renderScreen();
      await screen.findByText(sampleLink.title);

      await userEvent.press(screen.getByLabelText("신고 메일 보내기"));

      const mailto = new URL(openURL.mock.calls[0][0]);
      expect(mailto.protocol).toBe("mailto:");
      expect(mailto.pathname).toBe("2026promise.9@gmail.com");
      expect(mailto.searchParams.get("subject")).toBe("공유 폴더 신고");
      expect(mailto.searchParams.get("body")).toContain(
        "https://link-ding-dong.com/shared/share-token",
      );
      expect(mailto.searchParams.get("body")).toContain("개발 블로그");
      expect(screen.getByText("2026promise.9@gmail.com")).toBeOnTheScreen();
      openURL.mockRestore();
    });

    // 빈 폴더도 폴더 이름은 다른 사람에게 보인다.
    test("웹은 빈 폴더에도 신고 메일 주소를 보여준다", async () => {
      mockPlatform.isWeb = true;
      mockGet.mockResolvedValue(folderResponse([]));
      await renderScreen();
      await screen.findByText("아직 담긴 링크가 없어요");

      expect(screen.getByLabelText("신고 메일 보내기")).toBeOnTheScreen();
    });

    test("앱에서는 신고 안내를 보여주지 않는다", async () => {
      await renderScreen();
      await screen.findByText(sampleLink.title);

      expect(screen.queryByLabelText("신고 메일 보내기")).not.toBeOnTheScreen();
    });
  });

  test("링크가 없으면 빈 폴더 안내를 보여준다", async () => {
    mockGet.mockResolvedValue(folderResponse([]));
    await renderScreen();

    expect(
      await screen.findByText("아직 담긴 링크가 없어요"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("공유한 사람이 링크를 담으면 여기에 보여요."),
    ).toBeOnTheScreen();
    expect(screen.getByText("개발 블로그")).toBeOnTheScreen();
  });

  test("불러오는 동안 스켈레톤을 보여준다", async () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    await renderScreen();

    expect(screen.getByTestId("shared-folder-skeleton")).toBeOnTheScreen();
  });

  describe("열람 불가(공유 해제·삭제·잘못된 토큰)", () => {
    beforeEach(() => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      mockGet.mockRejectedValue(apiError(404, 920004));
    });

    afterEach(() => {
      jest.mocked(console.error).mockRestore();
    });

    test("앱의 재시도 설정에서도 한 번만 요청하고 console.error 를 남기지 않는다", async () => {
      await renderScreen({ queryClient: createQueryClient() });

      expect(
        await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
      ).toBeOnTheScreen();
      expect(mockGet).toHaveBeenCalledTimes(1);
      expect(console.error).not.toHaveBeenCalled();
    });

    test("헤더 없이 전체 화면 안내를 보여준다", async () => {
      await renderScreen();

      expect(
        await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("공유가 해제되었거나 삭제된 폴더예요."),
      ).toBeOnTheScreen();
      expect(screen.queryByLabelText("뒤로 가기")).not.toBeOnTheScreen();
    });

    test("로그인한 사람은 홈으로 이동한다", async () => {
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await user.press(
        await screen.findByRole("button", { name: "홈으로 이동" }),
      );

      expect(mockReplace).toHaveBeenCalledWith("/");
    });

    test("로그인 안 된 사람은 로그인 화면으로 간다", async () => {
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: false });

      await user.press(
        await screen.findByRole("button", { name: "홈으로 이동" }),
      );

      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
  });

  describe("인앱 브라우저에서 히스토리 없이 떠날 때", () => {
    const originalUserAgent = globalThis.navigator.userAgent;
    const KAKAO_IOS =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.9.0";
    const INSTAGRAM_ANDROID =
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Instagram 350.0.0.0";
    const KAKAO_DESKTOP =
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 KAKAOTALK 4.2.0";
    const OPEN_APP_HREF = {
      pathname: "/login",
      params: { next: "shared-folder", token: "share-token" },
    };
    const setUserAgent = (userAgent: string) =>
      Object.defineProperty(globalThis.navigator, "userAgent", {
        value: userAgent,
        configurable: true,
      });

    beforeEach(() => {
      mockPlatform.isWeb = true;
    });

    afterEach(() => {
      mockPlatform.isWeb = false;
      setUserAgent(originalUserAgent);
    });

    test.each([
      ["비회원 · 카카오톡 iOS", KAKAO_IOS, false, OPEN_APP_HREF],
      ["비회원 · 인스타그램 Android", INSTAGRAM_ANDROID, false, OPEN_APP_HREF],
      ["비회원 · 카카오톡 PC", KAKAO_DESKTOP, false, "/login"],
      ["회원 · 카카오톡 iOS", KAKAO_IOS, true, "/"],
    ])("%s 의 뒤로 가기", async (_name, userAgent, isSignedIn, expected) => {
      setUserAgent(userAgent);
      const user = userEvent.setup();
      await renderScreen({ isSignedIn });
      await screen.findByText(sampleLink.title);

      await user.press(screen.getByLabelText("뒤로 가기"));

      expect(mockReplace).toHaveBeenCalledWith(expected);
    });

    test("비회원은 열람 불가 화면의 [홈으로 이동]도 공유 토큰을 들고 간다", async () => {
      mockGet.mockRejectedValue(apiError(404, 920004));
      setUserAgent(KAKAO_IOS);
      const user = userEvent.setup();
      await renderScreen();

      await user.press(
        await screen.findByRole("button", { name: "홈으로 이동" }),
      );

      expect(mockReplace).toHaveBeenCalledWith(OPEN_APP_HREF);
    });
  });

  test("그 밖의 실패는 다시 불러오기로 재조회한다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockGet
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(folderResponse([sampleLink]));
    const user = userEvent.setup();
    await renderScreen();

    expect(
      await screen.findByText("일시적인 오류가 발생했어요"),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "다시 불러오기" }));

    expect(await screen.findByText(sampleLink.title)).toBeOnTheScreen();
    jest.mocked(console.error).mockRestore();
  });

  describe("폴더 저장(로그인)", () => {
    const SAVE = "폴더 저장하기";

    const saveStatus = (overrides: Record<string, unknown> = {}) => ({
      isOwner: false,
      folderId: null,
      savedFolderId: null,
      linkCount: 1,
      duplicateLinkCount: 0,
      folderLimitReached: false,
      ...overrides,
    });

    const saveResult = (overrides: Record<string, unknown> = {}) => ({
      data: {
        success: true,
        data: {
          folderId: 123,
          isOwner: false,
          alreadySaved: false,
          savedToUnclassified: false,
          savedLinkCount: 1,
          skippedLinkCount: 0,
          movedLinkCount: 0,
          ...overrides,
        },
      },
    });

    const mockApi = ({
      links = [sampleLink] as unknown[],
      status = saveStatus() as unknown,
    } = {}) => {
      mockGet.mockImplementation((url: string) => {
        if (!url.endsWith("/save-status")) {
          return Promise.resolve(folderResponse(links));
        }
        return status instanceof Error
          ? Promise.reject(status)
          : Promise.resolve({ data: { success: true, data: status } });
      });
    };

    const pressSave = async (user: ReturnType<typeof userEvent.setup>) => {
      const button = await screen.findByRole("button", { name: SAVE });
      await waitFor(() => expect(button).toBeEnabled());
      await user.press(button);
    };

    beforeEach(() => {
      mockApi();
      mockPost.mockReset().mockResolvedValue(saveResult());
      mockPush.mockClear();
    });

    test("로그인하고 돌아온 화면은 표시가 있으면 한 번만 바로 저장한다", async () => {
      requestSharedFolderAutoSave("share-token");
      markSharedFolderAutoSave("share-token");
      await renderScreen({ isSignedIn: true });

      await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "123" },
      });
      expect(await screen.findByText("폴더를 저장했어요")).toBeOnTheScreen();
      // 표시는 소비됐다 — 새로고침·재진입으로 다시 그려도 저장하지 않는다.
      expect(consumeSharedFolderAutoSave("share-token")).toBe(false);
    });

    test("빈 폴더면 저장하지 않고 표시만 지운다", async () => {
      mockApi({ links: [], status: saveStatus({ linkCount: 0 }) });
      requestSharedFolderAutoSave("share-token");
      markSharedFolderAutoSave("share-token");
      await renderScreen({ isSignedIn: true });

      expect(
        await screen.findByText("아직 담긴 링크가 없어요"),
      ).toBeOnTheScreen();
      await act(async () => {});
      expect(mockPost).not.toHaveBeenCalled();
      expect(consumeSharedFolderAutoSave("share-token")).toBe(false);
    });

    test("열람 불가 화면이어도 표시를 지워 나중에 저장되지 않게 한다", async () => {
      mockGet.mockRejectedValue(apiError(404, 920004));
      requestSharedFolderAutoSave("share-token");
      markSharedFolderAutoSave("share-token");
      await renderScreen({ isSignedIn: true });

      expect(
        await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
      ).toBeOnTheScreen();
      expect(mockPost).not.toHaveBeenCalled();
      expect(consumeSharedFolderAutoSave("share-token")).toBe(false);
    });

    test("표시가 없으면 들어오기만 해서는 저장하지 않는다", async () => {
      await renderScreen({ isSignedIn: true });

      await screen.findByRole("button", { name: SAVE });
      await act(async () => {});
      expect(mockPost).not.toHaveBeenCalled();
    });

    describe("모바일 웹", () => {
      beforeEach(() => {
        mockPlatform.isWeb = true;
        mockDevice.isMobileWeb = true;
      });

      afterEach(() => {
        mockPlatform.isWeb = false;
        mockDevice.isMobileWeb = false;
      });

      test("저장하면 복사된 폴더로 가서 스낵바 대신 앱 유도 시트를 연다", async () => {
        const user = userEvent.setup();
        await renderScreen({ isSignedIn: true });

        await pressSave(user);

        await waitFor(() =>
          expect(mockPush).toHaveBeenLastCalledWith({
            pathname: "/shared-folder-saved",
            params: { folderId: "123", variant: "member" },
          }),
        );
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/archive/[id]",
          params: { id: "123" },
        });
        expect(screen.queryByText("폴더를 저장했어요")).toBeNull();
      });

      test("로그인하고 바로 저장했으면 저장 완료 문구의 시트를 연다", async () => {
        requestSharedFolderAutoSave("share-token");
        markSharedFolderAutoSave("share-token");
        await renderScreen({ isSignedIn: true });

        await waitFor(() =>
          expect(mockPush).toHaveBeenLastCalledWith({
            pathname: "/shared-folder-saved",
            params: { folderId: "123", variant: "afterLogin" },
          }),
        );
      });
    });

    test("겹치는 링크가 없으면 바로 저장하고 복사된 폴더로 이동해 스낵바로 알린다", async () => {
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(mockPost).toHaveBeenCalledWith(
        "/shared-folders/share-token/save",
        { duplicateLinks: "skip" },
      );
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "123" },
      });
      expect(await screen.findByText("폴더를 저장했어요")).toBeOnTheScreen();
    });

    test("겹치는 링크가 있으면 먼저 묻고, [옮기기]면 옮겨서 저장한다", async () => {
      mockApi({ status: saveStatus({ duplicateLinkCount: 2 }) });
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(
        await screen.findByText("이미 저장된 링크가 2개 있어요"),
      ).toBeOnTheScreen();
      expect(
        screen.getByText(
          "이 링크를 새 폴더로 옮길까요?\n옮기지 않으면 나머지 링크만 저장돼요.",
        ),
      ).toBeOnTheScreen();
      expect(mockPost).not.toHaveBeenCalled();

      await user.press(screen.getByRole("button", { name: "옮기기" }));

      expect(mockPost).toHaveBeenCalledWith(
        "/shared-folders/share-token/save",
        { duplicateLinks: "move" },
      );
    });

    test("겹치는 링크 안내에서 [건너뛰기]면 나머지만 저장한다", async () => {
      mockApi({ status: saveStatus({ duplicateLinkCount: 2 }) });
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);
      await user.press(await screen.findByRole("button", { name: "건너뛰기" }));

      expect(mockPost).toHaveBeenCalledWith(
        "/shared-folders/share-token/save",
        { duplicateLinks: "skip" },
      );
    });

    // 복사본의 링크는 모두 "이미 저장된 링크"로 세어지므로 겹침 안내보다 먼저 본다.
    test("이미 저장한 폴더면 저장하지 않고 안내하며, [폴더 보기]로 복사본을 연다", async () => {
      mockApi({
        status: saveStatus({ savedFolderId: 77, duplicateLinkCount: 1 }),
      });
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(await screen.findByText("이미 저장한 폴더예요")).toBeOnTheScreen();
      expect(
        screen.getByText("저장된 폴더에서 링크를 확인해 보세요."),
      ).toBeOnTheScreen();
      expect(mockPost).not.toHaveBeenCalled();

      await user.press(screen.getByRole("button", { name: "폴더 보기" }));

      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "77" },
      });
    });

    test("저장 응답이 이미 저장이면 같은 안내를 띄운다", async () => {
      mockPost.mockResolvedValue(
        saveResult({ folderId: 77, alreadySaved: true }),
      );
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(await screen.findByText("이미 저장한 폴더예요")).toBeOnTheScreen();
      expect(mockPush).not.toHaveBeenCalled();
    });

    test("폴더가 30개면 묻지 않고 미분류에 저장한 뒤 [보기]로 미분류를 연다", async () => {
      mockApi({
        status: saveStatus({ duplicateLinkCount: 2, folderLimitReached: true }),
      });
      mockPost.mockResolvedValue(
        saveResult({ folderId: null, savedToUnclassified: true }),
      );
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(
        await screen.findByText("폴더가 30개라 링크만 미분류에 저장했어요"),
      ).toBeOnTheScreen();
      expect(screen.queryByText("이미 저장된 링크가 2개 있어요")).toBeNull();
      expect(mockPost).toHaveBeenCalledWith(
        "/shared-folders/share-token/save",
        { duplicateLinks: "skip" },
      );
      expect(mockPush).not.toHaveBeenCalled();

      await user.press(screen.getByRole("button", { name: "보기" }));

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "uncategorized", name: "미분류" },
      });
    });

    test("저장에 실패하면 스낵바로 알리고 [다시 시도]로 같은 선택을 다시 보낸다", async () => {
      mockApi({ status: saveStatus({ duplicateLinkCount: 2 }) });
      mockPost.mockRejectedValueOnce(apiError(500, 990001));
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);
      await user.press(await screen.findByRole("button", { name: "옮기기" }));

      expect(
        await screen.findByText(
          "폴더를 저장하지 못했어요. 다시 시도해 주세요.",
        ),
      ).toBeOnTheScreen();

      await user.press(screen.getByRole("button", { name: "다시 시도" }));

      await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
      expect(mockPost).toHaveBeenLastCalledWith(
        "/shared-folders/share-token/save",
        { duplicateLinks: "move" },
      );
    });

    test("저장하는 동안 버튼을 막는다", async () => {
      mockPost.mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await pressSave(user);

      expect(screen.getByRole("button", { name: SAVE })).toBeDisabled();
    });

    test("저장 요청에서 공유가 끝났다는 응답을 받으면 열람 불가 화면으로 바꾼다", async () => {
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });
      const button = await screen.findByRole("button", { name: SAVE });
      await waitFor(() => expect(button).toBeEnabled());
      mockPost.mockRejectedValue(apiError(404, 920004));
      mockGet.mockImplementation((url: string) =>
        url.endsWith("/save-status")
          ? Promise.resolve({ data: { success: true, data: saveStatus() } })
          : Promise.reject(apiError(404, 920004)),
      );

      await user.press(button);

      expect(
        await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
      ).toBeOnTheScreen();
      expect(
        screen.queryByText("폴더를 저장하지 못했어요. 다시 시도해 주세요."),
      ).toBeNull();
    });

    test("저장 전 상태를 처음에 못 읽었어도 저장 시도로 다시 읽으면 본인 버튼으로 바꾼다", async () => {
      jest.spyOn(console, "error").mockImplementation(() => {});
      mockApi({ status: new Error("network") });
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });
      const button = await screen.findByRole("button", { name: SAVE });
      await waitFor(() =>
        expect(mockGet).toHaveBeenCalledWith(
          "/shared-folders/share-token/save-status",
          expect.anything(),
        ),
      );
      mockApi({ status: saveStatus({ isOwner: true, folderId: 5 }) });

      await user.press(button);

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "5" },
      });
      expect(
        await screen.findByRole("button", { name: "내 폴더에서 보기" }),
      ).toBeOnTheScreen();
      jest.mocked(console.error).mockRestore();
    });

    test("보던 중 공유가 끝났으면 저장 시점에 열람 불가 화면으로 바꾼다", async () => {
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });
      const button = await screen.findByRole("button", { name: SAVE });
      await waitFor(() => expect(button).toBeEnabled());
      mockGet.mockRejectedValue(apiError(404, 920004));

      await user.press(button);

      expect(
        await screen.findByText("더 이상 열람할 수 없는 폴더예요"),
      ).toBeOnTheScreen();
      expect(mockPost).not.toHaveBeenCalled();
    });

    test("공유한 본인이면 [내 폴더에서 보기]로 원본 폴더를 연다", async () => {
      mockApi({ status: saveStatus({ isOwner: true, folderId: 5 }) });
      const user = userEvent.setup();
      await renderScreen({ isSignedIn: true });

      await user.press(
        await screen.findByRole("button", { name: "내 폴더에서 보기" }),
      );

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/archive/[id]",
        params: { id: "5" },
      });
      expect(mockPost).not.toHaveBeenCalled();
    });

    test("링크가 없는 폴더는 저장 버튼을 막는다", async () => {
      mockApi({ links: [], status: saveStatus({ linkCount: 0 }) });
      await renderScreen({ isSignedIn: true });

      expect(
        await screen.findByText("아직 담긴 링크가 없어요"),
      ).toBeOnTheScreen();
      await waitFor(() =>
        expect(mockGet).toHaveBeenCalledWith(
          "/shared-folders/share-token/save-status",
          expect.anything(),
        ),
      );
      // 로딩 중 자리 버튼도 비활성이라, 응답이 반영된 뒤의 버튼을 다시 찾는다.
      await act(async () => {});
      expect(screen.getByRole("button", { name: SAVE })).toBeDisabled();
    });
  });

  describe("폴더 저장(비로그인)", () => {
    const SAVE = "폴더 저장하기";
    const GUIDE_TITLE = "공유받은 폴더를 앱에서 확인해 보세요";

    beforeEach(() => {
      mockPush.mockClear();
    });

    afterEach(() => {
      mockPlatform.isWeb = false;
      mockDevice.isMobileWeb = false;
    });

    test("앱에서는 바로 로그인으로 보내며 공유 토큰을 들고 간다", async () => {
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole("button", { name: SAVE }));

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/login",
        params: { next: "shared-folder", token: "share-token" },
      });
      expect(screen.queryByText(GUIDE_TITLE)).toBeNull();
      markSharedFolderAutoSave("share-token");
      expect(consumeSharedFolderAutoSave("share-token")).toBe(true);
    });

    test("모바일 웹은 안내 시트를 띄우고 [로그인]으로 로그인에 간다", async () => {
      mockPlatform.isWeb = true;
      mockDevice.isMobileWeb = true;
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole("button", { name: SAVE }));
      expect(screen.getByText(GUIDE_TITLE)).toBeOnTheScreen();
      await user.press(screen.getByRole("button", { name: "로그인" }));

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/login",
        params: { next: "shared-folder", token: "share-token" },
      });
    });

    test("모바일 웹 [앱 다운로드]는 기기에 맞는 설치 주소로 간다", async () => {
      mockPlatform.isWeb = true;
      mockDevice.isMobileWeb = true;
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole("button", { name: SAVE }));
      await user.press(screen.getByRole("button", { name: "앱 다운로드" }));

      expect(mockPush).toHaveBeenCalledWith("/app");
    });

    test.each([
      [
        "카카오톡",
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.9.0",
      ],
      [
        "인스타그램",
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Instagram 350.0.0.0",
      ],
    ])("%s 모바일 인앱은 안내 시트 없이 바로 로그인 주소로 가고, 자동 저장 요청은 남기지 않는다", async (_name, userAgent) => {
      const originalUserAgent = globalThis.navigator.userAgent;
      Object.defineProperty(globalThis.navigator, "userAgent", {
        value: userAgent,
        configurable: true,
      });
      resetSharedFolderAutoSaveForTest();
      mockPlatform.isWeb = true;
      mockDevice.isMobileWeb = true;
      const user = userEvent.setup();
      try {
        await renderScreen();

        await user.press(await screen.findByRole("button", { name: SAVE }));

        expect(screen.queryByText(GUIDE_TITLE)).toBeNull();
        expect(mockPush).toHaveBeenCalledWith({
          pathname: "/login",
          params: { next: "shared-folder", token: "share-token" },
        });
        markSharedFolderAutoSave("share-token");
        expect(consumeSharedFolderAutoSave("share-token")).toBe(false);
      } finally {
        Object.defineProperty(globalThis.navigator, "userAgent", {
          value: originalUserAgent,
          configurable: true,
        });
      }
    });

    test("데스크톱 웹은 [로그인]만 있는 가운데 모달을 띄운다", async () => {
      mockPlatform.isWeb = true;
      const user = userEvent.setup();
      await renderScreen();

      await user.press(await screen.findByRole("button", { name: SAVE }));

      expect(screen.getByText(GUIDE_TITLE)).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: "앱 다운로드" })).toBeNull();
      await user.press(screen.getByRole("button", { name: "로그인" }));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/login",
        params: { next: "shared-folder", token: "share-token" },
      });
    });

    test("링크가 없는 폴더는 저장 버튼을 막는다", async () => {
      mockGet.mockResolvedValue(folderResponse([]));
      await renderScreen();

      expect(await screen.findByRole("button", { name: SAVE })).toBeDisabled();
    });
  });

  describe("[앱 열기]", () => {
    const originalUserAgent = globalThis.navigator.userAgent;
    const setUserAgent = (userAgent: string) =>
      Object.defineProperty(globalThis.navigator, "userAgent", {
        value: userAgent,
        configurable: true,
      });
    const IOS_SAFARI =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
    const ANDROID_CHROME =
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36";

    afterEach(() => {
      mockPlatform.isWeb = false;
      setUserAgent(originalUserAgent);
    });

    test("iOS 웹은 헤더 [앱 열기]로 앱 스킴의 같은 공유 폴더를 연다", async () => {
      mockPlatform.isWeb = true;
      setUserAgent(IOS_SAFARI);
      await renderScreen();

      await userEvent
        .setup()
        .press(await screen.findByRole("button", { name: "앱 열기" }));

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith(
        "promise9web://shared/share-token",
      );
    });

    const IOS_KAKAOTALK = `${IOS_SAFARI} KAKAOTALK 10.9.0`;
    const IOS_INSTAGRAM =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0.0.0";

    test("카카오톡 iOS 인앱은 목록 위 안내의 [앱 열기]로 앱을 열고, 탭을 집계한다", async () => {
      mockPlatform.isWeb = true;
      setUserAgent(IOS_KAKAOTALK);
      mockTrackEvent.mockClear();
      await renderScreen();

      expect(
        await screen.findByText("앱에서 열면 더 편하게 볼 수 있어요"),
      ).toBeOnTheScreen();
      const buttons = screen.getAllByRole("button", { name: "앱 열기" });
      expect(buttons).toHaveLength(1);

      await userEvent.setup().press(buttons[0]);

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith(
        "promise9web://shared/share-token",
      );
      expect(mockTrackEvent).toHaveBeenCalledWith({
        event_name: "component_clicked",
        custom_data: expect.objectContaining({
          label: "shared_folder.open_app",
          in_app: "kakaotalk",
        }),
      });
    });

    test("인스타그램 iOS 인앱도 목록 위 안내를 띄운다", async () => {
      mockPlatform.isWeb = true;
      setUserAgent(IOS_INSTAGRAM);
      await renderScreen();

      expect(
        await screen.findByText("앱에서 열면 더 편하게 볼 수 있어요"),
      ).toBeOnTheScreen();
    });

    test("사파리에서는 목록 위 안내 없이 헤더 버튼만 둔다", async () => {
      mockPlatform.isWeb = true;
      setUserAgent(IOS_SAFARI);
      await renderScreen();
      await screen.findByText(sampleLink.title);

      expect(
        screen.queryByText("앱에서 열면 더 편하게 볼 수 있어요"),
      ).toBeNull();
      expect(screen.getAllByRole("button", { name: "앱 열기" })).toHaveLength(
        1,
      );
    });

    test("안드로이드 웹·앱에서는 보이지 않는다", async () => {
      mockPlatform.isWeb = true;
      setUserAgent(ANDROID_CHROME);
      await renderScreen();
      await screen.findByText(sampleLink.title);
      expect(screen.queryByRole("button", { name: "앱 열기" })).toBeNull();
    });

    test("앱에서는 보이지 않는다", async () => {
      setUserAgent(IOS_SAFARI);
      await renderScreen();
      await screen.findByText(sampleLink.title);
      expect(screen.queryByRole("button", { name: "앱 열기" })).toBeNull();
    });
  });
});
