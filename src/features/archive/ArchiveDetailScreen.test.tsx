jest.mock("@shared/api", () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
}));

const mockShareUrl = jest.fn();
jest.mock("@/utils/share", () => ({
  ...jest.requireActual("@/utils/share"),
  shareUrl: (...args: unknown[]) => mockShareUrl(...args),
}));

import { apiClient } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";

import { AccessibilityInfo, StyleSheet } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

import { ArchiveDetailScreen } from "./ArchiveDetailScreen";

const mockPush = jest.fn();
// 라우트 파라미터는 테스트마다 바꿀 수 있어야 한다(잘못된 id 케이스).
// 바인딩 재할당 대신 컨테이너 프로퍼티를 바꾼다 — biome useConst 가 let 을 const 로 되돌린다.
const mockRouteParams: { current: { id?: string; name?: string } } = {
  current: { id: "all", name: "전체" },
};
const mockStackOptions: { current?: { headerTransparent?: boolean } } = {};
jest.mock("expo-router", () => ({
  // 헤더는 Stack.Screen 의 options.header 로 넘긴다 — 화면 테스트에서 헤더 동작(더보기·완료)을
  // 검증해야 하므로 목이 그 렌더 함수를 실제로 그린다.
  Stack: {
    Screen: ({
      options,
    }: {
      options?: { header?: () => React.ReactNode; headerTransparent?: boolean };
    }) => {
      mockStackOptions.current = options;
      return options?.header?.() ?? null;
    },
  },
  useLocalSearchParams: () => mockRouteParams.current,
  useRouter: () => ({ push: mockPush }),
}));

const mockGet = apiClient.get as jest.Mock;
const mockDelete = apiClient.delete as jest.Mock;

const linksResponse = (links: unknown[]) => ({
  data: {
    success: true,
    data: {
      links,
      pagination: { nextCursor: null, hasNext: false, limit: 20 },
    },
  },
});

const sampleLink = {
  linkId: 42,
  title: "피그마 파일 PSD로 변환하는 방법",
  source: "example.com",
  representativeTag: null,
  thumbnailUrl: null,
  savedAt: "2026-07-26T00:00:00.000Z",
  reminderAt: null,
};

const otherLink = {
  ...sampleLink,
  linkId: 43,
  title: "무조건 행복해지는 인생 치트키",
};

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const renderScreen = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // 헤더 스크롤 연동 훅이 safe-area 를 읽으므로 화면 테스트는 SafeAreaProvider 로 감싼다.
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={queryClient}>
        <SnackbarProvider>
          <ArchiveDetailScreen />
        </SnackbarProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
};

// 팝오버는 iOS(테스트 환경 Platform.OS)에서 Modal 이 사라진 뒤에야 고른 동작을 실행한다.
const captureDismiss = (): (() => void) =>
  screen.getByTestId("popover-overlay").props.onDismiss;

const enterSelectMode = async () => {
  await fireEvent.press(screen.getByLabelText("더보기"));
  await fireEvent.press(screen.getByText("선택하기"));
};

describe("ArchiveDetailScreen", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockShareUrl.mockReset().mockResolvedValue("shared");
    mockGet.mockReset();
    mockGet.mockResolvedValue(linksResponse([sampleLink]));
    mockDelete.mockReset().mockResolvedValue({ data: { success: true } });
    mockRouteParams.current = { id: "all", name: "전체" };
  });

  test("폴더 id 로 /links 를 조회해 링크 타일을 렌더한다", async () => {
    await renderScreen();
    expect(await screen.findByText(sampleLink.title)).toBeOnTheScreen();
    expect(mockGet).toHaveBeenCalledWith(
      "/links",
      expect.objectContaining({
        params: expect.objectContaining({
          sortBy: "savedAt",
          order: "desc",
          limit: 30,
        }),
      }),
    );
  });

  // 시안은 375 폭에 2열·카드 160 — 더 넓은 화면(웹 768)에서는 열을 늘리고 카드가 폭을 나눠 갖는다.
  test("그리드 폭에 맞춰 열 수와 카드 폭을 정한다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);

    await fireEvent(screen.getByTestId("archive-link-grid"), "layout", {
      nativeEvent: { layout: { width: 375 } },
    });
    expect(screen.getByLabelText(sampleLink.title)).toHaveStyle({
      width: 160,
    });

    // 768 − 패딩 40 = 728 → 4열일 때만 나오는 폭
    await fireEvent(screen.getByTestId("archive-link-grid"), "layout", {
      nativeEvent: { layout: { width: 768 } },
    });
    expect(screen.getByLabelText(sampleLink.title)).toHaveStyle({
      width: 170.75,
    });
  });

  test("링크를 누르면 링크 상세로 이동한다", async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByLabelText(sampleLink.title));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/link/[id]",
      params: { id: "42" },
    });
  });

  test("링크가 없으면 폴더에 맞는 빈 상태를 보여준다", async () => {
    mockGet.mockResolvedValue(linksResponse([]));
    await renderScreen();

    expect(
      await screen.findByText("아직 저장된 링크가 없어요"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("링크를 저장하고 한곳에서 모아보세요"),
    ).toBeOnTheScreen();
  });

  test("즐겨찾기 폴더의 빈 상태는 즐겨찾기 문구를 쓴다", async () => {
    mockRouteParams.current = { id: "favorites", name: "즐겨찾기" };
    mockGet.mockResolvedValue(linksResponse([]));
    await renderScreen();

    expect(
      await screen.findByText("즐겨찾기한 링크가 없어요"),
    ).toBeOnTheScreen();
  });

  test("조회 실패 시 에러와 다시 시도를 보여준다", async () => {
    mockGet.mockRejectedValue(new Error("network"));
    await renderScreen();
    expect(
      await screen.findByText("링크를 불러오지 못했어요."),
    ).toBeOnTheScreen();
    expect(screen.getByText("다시 시도")).toBeOnTheScreen();
  });

  test("다시 시도를 누르면 재조회해 링크를 보여준다", async () => {
    mockGet
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(linksResponse([sampleLink]));
    await renderScreen();
    await fireEvent.press(await screen.findByText("다시 시도"));

    expect(await screen.findByText(sampleLink.title)).toBeOnTheScreen();
  });

  test("알 수 없는 폴더 id 면 조회하지 않고 안내를 보여준다", async () => {
    mockRouteParams.current = { id: "foo" };
    await renderScreen();
    expect(await screen.findByText("폴더를 찾을 수 없어요.")).toBeOnTheScreen();
    // NaN 파라미터로 서버를 때리지 않는다.
    expect(mockGet).not.toHaveBeenCalled();
  });

  test("id 가 없으면 조회하지 않는다", async () => {
    mockRouteParams.current = {};
    await renderScreen();
    expect(await screen.findByText("폴더를 찾을 수 없어요.")).toBeOnTheScreen();
    expect(mockGet).not.toHaveBeenCalled();
  });

  test("정렬을 오래된 순으로 바꾸면 그 순서로 다시 조회한다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);

    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("정렬"));
    await fireEvent.press(screen.getByText("오래된 순"));

    await waitFor(() =>
      expect(mockGet).toHaveBeenCalledWith(
        "/links",
        expect.objectContaining({
          params: expect.objectContaining({
            sortBy: "savedAt",
            order: "asc",
            limit: 30,
          }),
        }),
      ),
    );
  });
});

describe("ArchiveDetailScreen 선택 모드", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockShareUrl.mockReset().mockResolvedValue("shared");
    mockGet
      .mockReset()
      .mockResolvedValue(linksResponse([sampleLink, otherLink]));
    mockDelete.mockReset().mockResolvedValue({ data: { success: true } });
    mockRouteParams.current = { id: "7", name: "개발" };
  });

  test("선택하기를 누르면 선택 모드 헤더와 하단 액션이 나타난다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();

    expect(screen.getByText("선택하기")).toBeOnTheScreen();
    expect(screen.getByLabelText("폴더 이동")).toBeOnTheScreen();
    expect(screen.getByLabelText("링크 삭제")).toBeOnTheScreen();
  });

  test("선택 모드에서 링크를 누르면 상세로 가지 않고 선택된다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));

    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getByText("1개 선택")).toBeOnTheScreen();
  });

  test("고른 카드만 선택됨으로 알린다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));

    expect(
      screen.getByRole("button", { name: sampleLink.title, selected: true }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: otherLink.title, selected: false }),
    ).toBeOnTheScreen();
  });

  // 알림 영역은 문구가 바뀌기 전부터 있어야 읽힌다(웹 aria-live · Android live region).
  test("헤더 제목의 알림 영역은 선택 모드에 들어가기 전부터 그대로 있다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    const region = screen.getByTestId("archive-detail-title");
    expect(region.props["aria-live"]).toBe("polite");
    expect(within(region).getByText("개발")).toBeOnTheScreen();

    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    expect(screen.getByTestId("archive-detail-title")).toBe(region);
    expect(within(region).getByText("1개 선택")).toBeOnTheScreen();
  });

  test("iOS 는 선택 모드 진입과 개수 변경을 직접 읽어 준다", async () => {
    const announce = jest.mocked(
      AccessibilityInfo.announceForAccessibilityWithOptions,
    );
    announce.mockClear();
    await renderScreen();
    await screen.findByText(sampleLink.title);
    expect(announce).not.toHaveBeenCalled();

    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("완료"));

    expect(announce.mock.calls).toEqual([
      ["선택하기", { queue: true }],
      ["1개 선택", { queue: true }],
    ]);
  });

  test("아무것도 고르지 않으면 하단 액션을 쓸 수 없다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();

    expect(
      screen.getByLabelText("폴더 이동").props.accessibilityState.disabled,
    ).toBe(true);
  });

  test("완료를 누르면 선택 모드를 끝낸다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText("완료"));

    expect(screen.queryByLabelText("링크 삭제")).toBeNull();
    expect(screen.getByText("개발")).toBeOnTheScreen();
  });

  test("선택한 링크를 폴더 이동 시트로 넘긴다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText(otherLink.title));
    await fireEvent.press(screen.getByLabelText("폴더 이동"));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/move-links",
      params: { ids: "42,43", folderId: "7" },
    });
  });

  // 이동한 링크는 이 폴더에서 사라지므로 선택을 남겨두면 보이지 않는 링크가 선택된 채로 남는다
  // (그 상태로 "링크 삭제" 를 누르면 화면에 없는 링크가 지워진다).
  test("폴더 이동 시트로 넘기면 선택 모드를 끝낸다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("폴더 이동"));

    expect(screen.queryByLabelText("링크 삭제")).toBeNull();
    expect(screen.getByText("개발")).toBeOnTheScreen();
  });

  test("선택한 링크를 삭제하면 확인 후 DELETE 하고 선택 모드를 끝낸다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("링크 삭제"));

    expect(screen.getByText("링크를 삭제할까요?")).toBeOnTheScreen();
    expect(
      screen.getByText("최근 삭제된 링크에 30일 동안 보관돼요."),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("삭제"));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("/links/42"));
    await waitFor(() =>
      expect(screen.queryByLabelText("링크 삭제")).toBeNull(),
    );
  });

  test("삭제를 취소하면 아무것도 지우지 않는다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await enterSelectMode();
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("링크 삭제"));
    await fireEvent.press(screen.getByLabelText("취소"));

    expect(mockDelete).not.toHaveBeenCalled();
    expect(screen.getByText("1개 선택")).toBeOnTheScreen();
  });
});

// Figma "보관함 - 최근 삭제된 링크"(62:7541): 검색 없음 · 복구만 할 수 있다.
describe("ArchiveDetailScreen 최근 삭제된 링크", () => {
  const mockPost = apiClient.post as jest.Mock;

  beforeEach(() => {
    mockPush.mockClear();
    mockGet.mockReset().mockResolvedValue(linksResponse([sampleLink]));
    mockPost.mockReset().mockResolvedValue({ data: { success: true } });
    mockRouteParams.current = { id: "trash", name: "최근 삭제된 링크" };
  });

  test("헤더에 검색 버튼이 없다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);

    expect(screen.queryByLabelText("검색")).toBeNull();
    expect(screen.getByLabelText("더보기")).toBeOnTheScreen();
  });

  test("더보기에서 선택하기 대신 복구하기를 보여준다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await fireEvent.press(screen.getByLabelText("더보기"));

    expect(screen.getByText("복구하기")).toBeOnTheScreen();
    expect(screen.queryByText("선택하기")).toBeNull();
  });

  test("선택 모드 하단에는 복구하기 버튼만 있다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("복구하기"));

    expect(screen.getByLabelText("복구하기")).toBeOnTheScreen();
    expect(screen.queryByLabelText("폴더 이동")).toBeNull();
    expect(screen.queryByLabelText("링크 삭제")).toBeNull();
  });

  test("고른 링크를 복구하고 스낵바로 알린다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("복구하기"));
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("복구하기"));

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links/42/restore"),
    );
    expect(
      await screen.findByText(
        "링크를 복구했어요. 미분류에서 확인할 수 있어요.",
      ),
    ).toBeOnTheScreen();
  });

  test("선택 모드의 스낵바는 하단 액션을 가리지 않게 그 위 16px 에 뜬다", async () => {
    mockPost.mockRejectedValue(new Error("network"));
    await renderScreen();
    await screen.findByText(sampleLink.title);
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("복구하기"));
    await fireEvent.press(screen.getByLabelText(sampleLink.title));
    await fireEvent.press(screen.getByLabelText("복구하기"));

    await screen.findByText("링크를 복구하지 못했어요. 다시 시도해주세요.");
    // 버튼 44 + 바닥 여백 max(34, 28) + 16
    expect(
      StyleSheet.flatten(screen.getByTestId("snackbar-host").props.style)
        .bottom,
    ).toBe(44 + 34 + 16);
  });

  test("컨텍스트 메뉴에서도 바로 복구한다", async () => {
    await renderScreen();
    await fireEvent(
      await screen.findByLabelText(sampleLink.title),
      "longPress",
    );
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("복구하기"));
    await act(async () => dismiss());

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/links/42/restore"),
    );
  });
});

describe("ArchiveDetailScreen 링크 컨텍스트 메뉴", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockShareUrl.mockReset().mockResolvedValue("shared");
    mockGet.mockReset().mockResolvedValue(linksResponse([sampleLink]));
    mockDelete.mockReset().mockResolvedValue({ data: { success: true } });
    mockRouteParams.current = { id: "7", name: "개발" };
  });

  const openContextMenu = async () => {
    await fireEvent(
      await screen.findByLabelText(sampleLink.title),
      "longPress",
    );
  };

  test("폴더 이동을 고르면 그 링크만 담아 시트를 연다", async () => {
    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("폴더 이동"));
    await act(async () => dismiss());

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/move-links",
      params: { ids: "42", folderId: "7" },
    });
  });

  test("삭제를 고르면 확인 후 DELETE 한다", async () => {
    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("삭제"));
    await act(async () => dismiss());

    expect(screen.getByText("링크를 삭제할까요?")).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText("삭제"));

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("/links/42"));
  });

  // 목록 응답엔 원문 url 이 없어 상세를 따로 조회한다.
  const detailResponse = {
    data: {
      success: true,
      data: {
        linkId: 42,
        url: "https://toss.tech/article/1",
        folder: null,
        thumbnailUrl: null,
        title: "제목",
        source: "toss.tech",
        publishedAt: null,
        savedAt: "2026-07-13T00:00:00.000Z",
        isFavorite: false,
        viewedAt: null,
        processingStatus: "SUCCESS",
        aiSummary: null,
        tags: [],
        memo: null,
        relatedLinks: [],
      },
    },
  };

  const mockDetailGet = () =>
    mockGet.mockImplementation((url: string) =>
      url === "/links/42"
        ? Promise.resolve(detailResponse)
        : Promise.resolve(linksResponse([sampleLink])),
    );

  const detailCallCount = () =>
    mockGet.mock.calls.filter(([url]) => url === "/links/42").length;

  test("링크 공유를 고르면 원문 URL 을 조회해 공유한다", async () => {
    mockDetailGet();

    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    await waitFor(() =>
      expect(mockShareUrl).toHaveBeenCalledWith("https://toss.tech/article/1"),
    );
  });

  // iOS 사파리는 사용자 제스처와 같은 태스크에서 부른 share() 만 허용한다. 조회를 기다렸다
  // 공유하면 거부당하므로 메뉴를 여는 시점에 미리 받아두고, 공유는 캐시에서 꺼내 바로 시작한다.
  test("메뉴를 열 때 공유에 쓸 원문 URL 을 미리 받아둔다", async () => {
    mockDetailGet();

    await renderScreen();
    await openContextMenu();

    await waitFor(() => expect(detailCallCount()).toBe(1));
  });

  test("링크 공유는 미리 받아둔 URL 을 다시 조회하지 않고 쓴다", async () => {
    mockDetailGet();

    await renderScreen();
    await openContextMenu();
    await waitFor(() => expect(detailCallCount()).toBe(1));

    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    await waitFor(() =>
      expect(mockShareUrl).toHaveBeenCalledWith("https://toss.tech/article/1"),
    );
    expect(detailCallCount()).toBe(1);
  });

  test("공유 대신 복사됐으면 스낵바로 알린다", async () => {
    mockShareUrl.mockResolvedValue("copied");
    mockDetailGet();

    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    expect(
      await screen.findByText("링크 주소를 복사했어요."),
    ).toBeOnTheScreen();
  });

  test("복사하지 못했으면 복사 실패를 알린다", async () => {
    mockShareUrl.mockResolvedValue("copy-failed");
    mockDetailGet();

    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await userEvent.setup().press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    expect(
      await screen.findByText("링크를 복사하지 못했어요. 다시 시도해주세요."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("링크 주소를 복사했어요.")).toBeNull();
  });

  // 사파리는 요청 응답 뒤의 공유·복사를 막아, 주소를 받기 전이어도 누른 즉시 공유를 시작한다.
  test("원문 URL 을 받기 전에 누르면 응답을 기다리지 않고 공유를 시작한다", async () => {
    let resolveDetail: (value: unknown) => void = () => {};
    mockGet.mockImplementation((url: string) =>
      url === "/links/42"
        ? new Promise((resolve) => {
            resolveDetail = resolve;
          })
        : Promise.resolve(linksResponse([sampleLink])),
    );

    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await userEvent.setup().press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    expect(mockShareUrl).toHaveBeenCalledTimes(1);
    const [pendingUrl] = mockShareUrl.mock.calls[0];
    await act(async () => resolveDetail(detailResponse));
    await expect(pendingUrl).resolves.toBe("https://toss.tech/article/1");
  });

  test("원문 URL 을 받지 못하면 공유 실패를 알린다", async () => {
    mockShareUrl.mockImplementation(async (url: unknown) => {
      await url;
      return "copied";
    });
    mockGet.mockImplementation((url: string) =>
      url === "/links/42"
        ? Promise.reject(new Error("network"))
        : Promise.resolve(linksResponse([sampleLink])),
    );

    await renderScreen();
    await openContextMenu();
    const dismiss = captureDismiss();
    await userEvent.setup().press(screen.getByText("링크 공유"));
    await act(async () => dismiss());

    expect(
      await screen.findByText("링크를 공유하지 못했어요. 다시 시도해주세요."),
    ).toBeOnTheScreen();
  });
});

// 시안(header / scroll): 배경 있는 헤더는 스크롤 시 콘텐츠와 함께 밀려 올라간다 — 홈처럼 헤더를
// 투명 오버레이로 얹어야 헤더가 올라간 자리에 빈 배경이 남지 않는다.
describe("ArchiveDetailScreen 헤더 오버레이", () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockResolvedValue(linksResponse([sampleLink]));
    mockRouteParams.current = { id: "all", name: "전체" };
  });

  test("헤더를 투명 오버레이로 얹는다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);
    expect(mockStackOptions.current?.headerTransparent).toBe(true);
  });

  test("그리드는 헤더 높이(safe-area 47 + 바 60)에 상단 여백 8 을 더해 시작한다", async () => {
    await renderScreen();
    await screen.findByText(sampleLink.title);

    const grid = screen.getByTestId("archive-link-grid");
    expect(StyleSheet.flatten(grid.props.contentContainerStyle)).toMatchObject({
      paddingTop: 115,
    });
  });
});
