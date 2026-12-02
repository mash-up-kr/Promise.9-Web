jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));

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

const mockOpenExternalUrl = jest.fn();
jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: (...args: unknown[]) => mockOpenExternalUrl(...args),
}));

const mockReplace = jest.fn();
const mockStackOptions: {
  current?: { headerShown?: boolean; headerTransparent?: boolean };
} = {};
jest.mock("expo-router", () => ({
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
  useLocalSearchParams: () => ({ token: "share-token" }),
  useRouter: () => ({
    replace: mockReplace,
    back: jest.fn(),
    canGoBack: () => false,
  }),
}));

import { apiClient } from "@shared/api";
import { ApiError } from "@shared/api/errors";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import type { AxiosResponse } from "axios";
import { Linking } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

import { SharedFolderScreen } from "./SharedFolderScreen";

const mockGet = apiClient.get as jest.Mock;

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

const renderScreen = ({ isSignedIn = false } = {}) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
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

  test("그 밖의 실패는 다시 시도로 재조회한다", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    mockGet
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(folderResponse([sampleLink]));
    const user = userEvent.setup();
    await renderScreen();

    expect(
      await screen.findByText("링크를 불러오지 못했어요."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "다시 시도" }));

    expect(await screen.findByText(sampleLink.title)).toBeOnTheScreen();
    jest.mocked(console.error).mockRestore();
  });
});
