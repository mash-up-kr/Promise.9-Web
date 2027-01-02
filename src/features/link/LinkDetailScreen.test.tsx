import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import { AccessibilityInfo, StyleSheet } from "react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import { checkReminderDelivery } from "@/features/reminder-prompt/reminderDeliveryWarning";
import { requestReminderPrompt } from "@/features/reminder-prompt/useReminderPromptGate";
import { openExternalUrl } from "@/utils/openExternalUrl";
import * as share from "@/utils/share";
import { LinkDetailScreen } from "./LinkDetailScreen";
import {
  mockLinkDetail,
  mockLinkDetailUnclassified,
  mockRelatedLinks,
} from "./mock/mockLinkDetail";
import { markTitleEditHelpDone } from "./titleEditHelpStorage";

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockPush = jest.fn();
const mockDelete = jest.fn().mockResolvedValue(undefined);
const mockUpdate = jest.fn();
// 라우트 id — 테스트별로 미분류(101) 등으로 바꿔 넣는다(mock 접두사라 jest.mock 팩토리에서 참조 가능).
const mockRoute = { id: String(mockLinkDetail.linkId) };
// 상세 데이터 — useSuspenseQuery 목이 돌려준다. 테스트별로 current 를 바꿔 주입한다.
const mockDetailData = { current: mockLinkDetail };
const mockPlatform = { isWeb: false };
// 제목 수정 도움말 기록 — 기본은 이미 띄운 것으로 두어 다른 테스트에 말풍선이 끼지 않게 한다.
const mockTitleHelp = { isDone: true, isDeferred: false };
jest.mock("./titleEditHelpStorage", () => ({
  hasDoneTitleEditHelp: jest.fn(() => Promise.resolve(mockTitleHelp.isDone)),
  markTitleEditHelpDone: jest.fn(() => Promise.resolve()),
  consumeTitleEditHelpDeferral: jest.fn(() => mockTitleHelp.isDeferred),
}));
// 화면이 내비게이터에 건 이벤트 리스너.
const mockNavigationListeners: Record<
  string,
  (event: { data: { closing: boolean } }) => void
> = {};

// 테스트별로 웹 분기를 켠다 — import 중(mockPlatform 초기화 전)에 읽히면 앱(false)으로 본다.
jest.mock("@/constants/platform.constants", () =>
  Object.defineProperty(
    { ...jest.requireActual("@/constants/platform.constants") },
    "isWeb",
    { get: () => mockPlatform?.isWeb ?? false },
  ),
);
jest.mock("@tanstack/react-query", () => ({
  ...jest.requireActual("@tanstack/react-query"),
  useSuspenseQuery: () => ({ data: mockDetailData.current }),
}));

// Stack.Screen 은 헤더를 options.header 로만 받으므로, 기본 목이면 헤더가 렌더되지 않는다.
// 즐겨찾기 버튼이 헤더에 있어 검증하려면 header 를 실제로 렌더해야 한다.
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void) =>
    require("react").useEffect(effect, [effect]),
  Stack: {
    Screen: ({ options }: { options?: { header?: () => React.ReactNode } }) =>
      options?.header?.() ?? null,
  },
  useLocalSearchParams: () => ({ id: mockRoute.id }),
  useNavigation: () => ({
    addListener: (
      type: string,
      listener: (typeof mockNavigationListeners)[string],
    ) => {
      mockNavigationListeners[type] = listener;
      return () => {};
    },
  }),
  usePathname: () => `/link/${mockRoute.id}`,
  // 헤더의 HeaderBackButton 이 사용한다.
  useRouter: () => ({
    back: mockBack,
    push: mockPush,
    replace: mockReplace,
    canGoBack: mockCanGoBack,
  }),
}));

jest.mock("@/utils/share", () => ({
  ...jest.requireActual("@/utils/share"),
  shareUrl: jest.fn(),
}));
jest.mock("@/features/reminder-prompt/reminderDeliveryWarning", () => ({
  REMINDER_UNDELIVERABLE_MESSAGE:
    "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요",
  checkReminderDelivery: jest.fn().mockResolvedValue("deliverable"),
}));
jest.mock("@/features/reminder-prompt/useReminderPromptGate", () => ({
  requestReminderPrompt: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/utils/openExternalUrl", () => ({ openExternalUrl: jest.fn() }));
// useSuspenseQuery 목이 인자를 무시하므로 linkQueries.detail 은 호출만 되면 되는 스텁이면 충분.
jest.mock("@shared/entities/link/link.queries", () => ({
  linkQueries: {
    detail: () => ({ queryKey: ["link", "detail"], queryFn: async () => {} }),
  },
  useDeleteLinkMutation: () => ({ mutateAsync: mockDelete }),
  // 호출별 콜백이 언마운트·다음 mutate 에 버려지는 동작까지 재현하려고 실제 useMutation 을 쓴다.
  useUpdateLinkMutation: () =>
    jest.requireActual("@tanstack/react-query").useMutation({
      mutationFn: (vars: unknown) => mockUpdate(vars),
    }),
}));
jest.mock("./components/LinkPopover", () => {
  const { Pressable, Text } = require("react-native");
  return {
    LinkPopover: ({
      onEditTitle,
      onMove,
      onShare,
      onDelete,
    }: {
      onEditTitle: () => void;
      onMove: () => void;
      onShare: () => void;
      onDelete: () => void;
    }) => (
      <>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="mock-edit-title"
          onPress={onEditTitle}
        >
          <Text>edit-title</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="mock-move"
          onPress={onMove}
        >
          <Text>move</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="mock-share"
          onPress={onShare}
        >
          <Text>share</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="mock-delete"
          onPress={onDelete}
        >
          <Text>delete</Text>
        </Pressable>
      </>
    ),
  };
});

// 헤더가 useSafeAreaInsets 를 쓰므로 Provider 가 필요하다 (Header.test.tsx 와 동일한 패턴).
const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const screenTree = (client: QueryClient, isScreenOpen = true) => (
  <QueryClientProvider client={client}>
    <SafeAreaProvider initialMetrics={metrics}>
      <SnackbarProvider>
        {isScreenOpen && <LinkDetailScreen />}
      </SnackbarProvider>
    </SafeAreaProvider>
  </QueryClientProvider>
);

// 남은 mutation gc 타이머가 jest 종료를 붙잡지 않게 테스트마다 비운다.
const clients: QueryClient[] = [];
const createClient = () => {
  const client = new QueryClient({
    defaultOptions: { mutations: { gcTime: 0 } },
  });
  clients.push(client);
  return client;
};
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

const renderScreen = () => render(screenTree(createClient()));
const memoInput = () =>
  screen.getByPlaceholderText("저장한 이유나 기억하고 싶은 점을 적어보세요");

describe("LinkDetailScreen", () => {
  beforeEach(() => {
    mockBack.mockClear();
    mockReplace.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockPush.mockClear();
    mockDelete.mockClear();
    // 성공 경로가 기본 — 구현·호출 이력을 함께 비운다(실패 테스트가 심은 거절이 새지 않도록).
    mockUpdate.mockReset();
    (share.shareUrl as jest.Mock).mockResolvedValue("copied");
    (openExternalUrl as jest.Mock).mockClear();
    mockRoute.id = String(mockLinkDetail.linkId);
    mockDetailData.current = mockLinkDetail;
    mockPlatform.isWeb = false;
  });

  test("즐겨찾기 토글 시 isFavorite 를 저장한다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    // mock 은 isFavorite: false → 토글하면 true 로 저장.
    await user.press(screen.getByRole("button", { name: "즐겨찾기" }));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          linkId: mockLinkDetail.linkId,
          isFavorite: true,
        }),
      ),
    );
  });

  test("메모 편집 후 blur 시 memo 를 저장한다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    const input = memoInput();
    await user.type(input, "!");
    await fireEvent(input, "blur");
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          linkId: mockLinkDetail.linkId,
          memo: `${mockLinkDetail.memo}!`,
        }),
      ),
    );
  });

  test("Android 뒤로가기로 입력칸 blur 없이 상세를 닫아도 마지막 메모를 저장한다", async () => {
    await renderScreen();
    const input = memoInput();
    await fireEvent.changeText(input, "첫 입력");
    await fireEvent.changeText(input, "마지막 입력");
    expect(mockUpdate).not.toHaveBeenCalled();

    await screen.unmount();

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      memo: "마지막 입력",
    });
  });

  test("메모를 지운 뒤 blur 저장이 끝나기 전에 나가도 한 번만 저장한다", async () => {
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    await renderScreen();
    const input = memoInput();
    await fireEvent.changeText(input, "");
    await fireEvent(input, "blur");
    await screen.unmount();
    await act(async () => patch.resolve());

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      memo: "",
    });
  });

  test("메모를 원래 값으로 되돌리고 나가면 저장하지 않는다", async () => {
    await renderScreen();
    const input = memoInput();
    await fireEvent.changeText(input, "임시 입력");
    await fireEvent.changeText(input, mockLinkDetail.memo ?? "");
    await screen.unmount();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("이전 메모를 저장하는 중에 다시 편집하고 나가면 순서대로 저장한다", async () => {
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    await renderScreen();
    const input = memoInput();
    await fireEvent.changeText(input, "먼저 저장");
    await fireEvent(input, "blur");
    await fireEvent.changeText(input, "최종 메모");
    await screen.unmount();
    expect(mockUpdate).toHaveBeenCalledTimes(1);

    await act(async () => patch.resolve());

    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith({
      linkId: mockLinkDetail.linkId,
      memo: "최종 메모",
    });
  });

  test("앞선 저장 결과를 다시 조회해도 이후에 입력한 메모가 남는다", async () => {
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await fireEvent.changeText(memoInput(), "먼저 저장");
    await fireEvent(memoInput(), "blur");
    await fireEvent.changeText(memoInput(), "계속 편집 중");
    mockDetailData.current = { ...mockLinkDetail, memo: "먼저 저장" };
    await rerender(screenTree(client));

    expect(memoInput().props.value).toBe("계속 편집 중");
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  test("다른 링크로 이동해도 작성하던 메모는 원래 링크에만 저장한다", async () => {
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await fireEvent.changeText(memoInput(), "이전 링크 메모");
    mockRoute.id = String(mockLinkDetailUnclassified.linkId);
    mockDetailData.current = { ...mockLinkDetailUnclassified, memo: null };
    await rerender(screenTree(client));
    expect(memoInput().props.value).toBe("");
    await screen.unmount();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      memo: "이전 링크 메모",
    });
  });

  test("링크 삭제 후 화면을 닫으면 메모를 따로 저장하지 않는다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    await fireEvent.changeText(memoInput(), "삭제할 메모");
    await user.press(screen.getByLabelText("mock-delete"));
    await user.press(screen.getByRole("button", { name: "삭제" }));
    await screen.unmount();

    expect(mockDelete).toHaveBeenCalledWith(mockLinkDetail.linkId);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("즐겨찾기 저장 실패 시 별을 원복하고 스낵바를 띄운다", async () => {
    mockUpdate.mockRejectedValue(new Error("PATCH 실패"));
    const user = userEvent.setup();
    await renderScreen();
    const favoriteButton = () =>
      screen.getByRole("button", { name: "즐겨찾기" });

    expect(favoriteButton().props.accessibilityState.selected).toBe(false);
    await user.press(favoriteButton());

    // 낙관적으로 켜졌다가 실패로 원복 → 다시 false.
    await waitFor(() =>
      expect(favoriteButton().props.accessibilityState.selected).toBe(false),
    );
    expect(
      await screen.findByText(
        "즐겨찾기를 변경하지 못했어요. 다시 시도해주세요.",
      ),
    ).toBeOnTheScreen();
  });

  test("메모 저장 실패 시 스낵바를 띄운다", async () => {
    mockUpdate.mockRejectedValue(new Error("PATCH 실패"));
    const user = userEvent.setup();
    await renderScreen();
    const input = memoInput();
    await user.type(input, "!");
    await fireEvent(input, "blur");

    // fireEvent(blur) 는 스낵바 진입 애니메이션을 끝까지 flush 하지 않아, 매 폴링마다 새로 조회한다.
    await waitFor(() =>
      expect(
        screen.getByText("메모를 저장하지 못했어요. 다시 시도해주세요."),
      ).toBeOnTheScreen(),
    );
  });

  test("지정 폴더 칩을 누르면 해당 폴더 상세로 이동한다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByRole("button", { name: "디자인 폴더 열기" }));
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: "/archive/[id]",
        params: expect.objectContaining({
          id: String(mockLinkDetail.folder?.folderId),
        }),
      }),
    );
  });

  test("미분류에서 '폴더선택'을 누르면 폴더 선택 시트로 이동한다", async () => {
    mockDetailData.current = mockLinkDetailUnclassified;
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByText("폴더선택"));
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({
        pathname: "/move-links",
        params: expect.objectContaining({ title: "폴더 선택" }),
      }),
    );
  });

  // #299 D16 — 시안 1343:16852 는 저장일 뒤에 '저장'을 붙인다('2026.06.19 저장').
  test("제목·폴더·출처/저장일을 렌더한다", async () => {
    await renderScreen();
    expect(screen.getByText(mockLinkDetail.title)).toBeOnTheScreen();
    expect(screen.getByText("디자인")).toBeOnTheScreen();
    expect(screen.getByText("toss.tech · 2026.06.19 저장")).toBeOnTheScreen();
  });

  // 앱 전용 링크는 서버가 제목을 만들지 못하고, 출처도 스킴 뒤 첫 조각("place")이라 오해를 부른다.
  test("제목 없는 앱 전용 링크는 주소를 제목으로 보여주고 출처는 숨긴다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      url: "nmap://place?id=1",
      title: "",
      source: "place",
    };
    await renderScreen();

    expect(screen.getByText("nmap://place?id=1")).toBeOnTheScreen();
    expect(screen.queryByText("place")).toBeNull();
    expect(screen.getByText("2026.06.19 저장")).toBeOnTheScreen();
  });

  // 앱 링크 주소는 2,048자까지 길 수 있다 — 제목이 화면을 덮거나 확인 창 버튼이 밀려나지 않게 줄 수를 제한한다.
  test("긴 앱 링크 주소는 제목과 확인 창에서 3줄까지만 보여준다", async () => {
    const longUrl = `mailto:?body=${"a".repeat(2000)}`;
    mockDetailData.current = {
      ...mockLinkDetail,
      url: longUrl,
      title: "",
      source: "",
    };
    const user = userEvent.setup();
    await renderScreen();
    expect(screen.getByText(longUrl).props.numberOfLines).toBe(3);

    await user.press(screen.getByLabelText("링크 열기"));

    const texts = screen.getAllByText(longUrl);
    expect(texts).toHaveLength(2);
    for (const text of texts) {
      expect(text.props.numberOfLines).toBe(3);
    }
  });

  test("제목을 못 가져온 웹 링크는 도메인을 제목으로 보여주고 AI 요약은 숨긴다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "",
      processingStatus: "FAILED",
      aiSummary: null,
    };
    await renderScreen();

    // 제목 자리와 출처 줄에 도메인이 한 번씩 보인다. 출처 줄은 링크라 제목과 구분된다.
    const domains = screen.getAllByText("toss.tech");
    expect(domains).toHaveLength(2);
    expect(
      domains.filter((text) => text.props.accessibilityRole !== "link"),
    ).toHaveLength(1);
    expect(screen.queryByText("AI 요약으로 미리보기")).toBeNull();
  });

  test("제목 없는 웹 링크(처리 중)는 주소로 대신하지 않는다", async () => {
    mockDetailData.current = { ...mockLinkDetail, title: "" };
    await renderScreen();

    expect(screen.queryByText(mockLinkDetail.url)).toBeNull();
    expect(screen.getByText("toss.tech · 2026.06.19 저장")).toBeOnTheScreen();
  });

  test("도메인 주소를 누르면 원문 링크를 연다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByText(mockLinkDetail.source));
    expect(openExternalUrl).toHaveBeenCalledWith(mockLinkDetail.url);
    expect(screen.queryByText("다른 앱에서 열까요?")).toBeNull();
  });

  // 앱 전용 링크는 다른 앱을 바로 실행하므로 어떤 주소인지 보여주고 한 번 묻는다.
  test("앱 전용 링크는 열기 전에 확인하고, '열기'를 누르면 연다", async () => {
    mockDetailData.current = { ...mockLinkDetail, url: "nmap://place?id=1" };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));
    expect(screen.getByText("다른 앱에서 열까요?")).toBeOnTheScreen();
    expect(screen.queryByText("열리는 곳", { exact: false })).toBeNull();
    expect(openExternalUrl).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "열기" }));
    expect(openExternalUrl).toHaveBeenCalledWith("nmap://place?id=1");
  });

  // 규칙이 바뀌기 전에 저장된 주소는 보이는 것과 다른 곳이 열릴 수 있다("https:///toss.tech@evil.com" → evil.com).
  test("지금 저장 규칙에 어긋나는 웹 링크는 주소를 확인받고 연다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      url: "https:///toss.tech@evil.com",
    };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));
    expect(screen.getByText("주소를 확인하고 열어주세요")).toBeOnTheScreen();
    expect(openExternalUrl).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "열기" }));
    expect(openExternalUrl).toHaveBeenCalledWith("https:///toss.tech@evil.com");
  });

  test("웹 링크를 확인받을 때는 실제로 열리는 호스트를 함께 보여준다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      url: "https:///toss.tech@evil.com",
    };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));

    expect(
      screen.getByText("열리는 곳: evil.com", { exact: false }),
    ).toBeOnTheScreen();
  });

  test("앱 전용 링크 확인에서 '취소'하면 열지 않는다", async () => {
    mockDetailData.current = { ...mockLinkDetail, url: "nmap://place?id=1" };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));
    await user.press(screen.getByRole("button", { name: "취소" }));

    expect(screen.queryByText("다른 앱에서 열까요?")).toBeNull();
    expect(openExternalUrl).not.toHaveBeenCalled();
  });

  test("링크를 열 앱이 없으면 스낵바로 알린다", async () => {
    (openExternalUrl as jest.Mock).mockResolvedValueOnce("failed");
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));

    expect(
      await screen.findByText("이 링크를 열 수 있는 앱이 없어요"),
    ).toBeOnTheScreen();
  });

  test("위험한 스킴 링크는 묻지 않고 막은 뒤 스낵바로 알린다", async () => {
    mockDetailData.current = { ...mockLinkDetail, url: "javascript:alert(1)" };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("링크 열기"));

    expect(
      await screen.findByText("보안상 열 수 없는 링크예요"),
    ).toBeOnTheScreen();
    expect(screen.queryByText("다른 앱에서 열까요?")).toBeNull();
    expect(openExternalUrl).not.toHaveBeenCalled();
  });

  test("AI 요약 섹션을 렌더한다", async () => {
    await renderScreen();
    expect(screen.getByText("AI 요약으로 미리보기")).toBeOnTheScreen();
  });

  // 처리 중인 링크는 상세 쿼리가 주기적으로 다시 조회한다. 폼이 `values` 로 서버 데이터를
  // 싣고 있어, 갱신이 입력 중인 메모를 지워버리면 안 된다.
  test("처리 중 링크가 갱신돼도 입력 중인 메모가 남는다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "",
      aiSummary: null,
      processingStatus: "PENDING",
    };
    const user = userEvent.setup();
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await user.type(memoInput(), "!");

    // 서버 처리가 끝나 제목·요약이 채워진 응답이 도착한 상황(메모는 그대로).
    mockDetailData.current = { ...mockLinkDetail, processingStatus: "SUCCESS" };
    await rerender(screenTree(client));

    expect(memoInput().props.value).toBe(`${mockLinkDetail.memo}!`);
  });

  test("메모 입력값이 controlled state로 반영된다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    const input = memoInput();
    await user.type(input, "!");
    expect(input.props.value).toBe(`${mockLinkDetail.memo}!`);
  });

  test("즐겨찾기 탭 → 선택 상태가 토글된다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    const favoriteButton = () =>
      screen.getByRole("button", { name: "즐겨찾기" });

    // mock 은 isFavorite: false 로 시작
    expect(favoriteButton().props.accessibilityState.selected).toBe(false);

    // react-native-web 은 accessibilityState 를 내보내지 않아 aria-pressed 를 함께 둔다(#317).
    expect(favoriteButton()).toHaveProp("aria-pressed", false);

    await user.press(favoriteButton());
    expect(favoriteButton().props.accessibilityState.selected).toBe(true);
    expect(favoriteButton()).toHaveProp("aria-pressed", true);

    await user.press(favoriteButton());
    expect(favoriteButton().props.accessibilityState.selected).toBe(false);
  });

  test("함께 다시 볼 링크 섹션에 mock 아이템이 렌더된다", async () => {
    await renderScreen();
    expect(screen.getByText("함께 다시 볼 링크")).toBeOnTheScreen();
    for (const item of mockRelatedLinks) {
      expect(screen.getByText(item.title)).toBeOnTheScreen();
    }
  });

  test("리마인드가 설정돼 있으면 켜진 상태로 렌더한다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      reminderAt: "2027-01-01T09:00:00+09:00",
    };
    await renderScreen();
    // 켜짐 카드에만 나오는 문구.
    expect(screen.getByText("언제 알려드릴까요?")).toBeOnTheScreen();
  });

  test("리마인드를 켜면 reminderAt 을 저장한다", async () => {
    // mock 은 reminderAt: null → 토글하면 내일 시각으로 켜진다.
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByLabelText("리마인드"));
    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          linkId: mockLinkDetail.linkId,
          reminderAt: expect.stringMatching(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
          ),
        }),
      ),
    );
  });

  test("리마인드 null→값 저장이 성공하면 푸시 안내를 요청한다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));

    await waitFor(() => expect(requestReminderPrompt).toHaveBeenCalledTimes(1));
  });

  test("응답 전에 화면을 떠나도 리마인드 저장이 성공하면 푸시 안내를 요청한다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    await screen.unmount();
    await act(async () => patch.resolve());

    await waitFor(() => expect(requestReminderPrompt).toHaveBeenCalledTimes(1));
  });

  test("응답 전에 다른 수정을 이어 해도 먼저 켠 리마인드가 성공하면 푸시 안내를 요청한다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));
    await user.press(screen.getByRole("button", { name: "즐겨찾기" }));
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2));
    await act(async () => patch.resolve());

    await waitFor(() => expect(requestReminderPrompt).toHaveBeenCalledTimes(1));
  });

  test("리마인드를 새로 켰는데 알림이 모두 꺼져 있으면 경고하고 '설정'으로 이동한다", async () => {
    jest.mocked(checkReminderDelivery).mockResolvedValueOnce("undeliverable");
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));

    expect(
      await screen.findByText(
        "알림이 모두 꺼져 있어 리마인드를 알려드릴 수 없어요",
      ),
    ).toBeOnTheScreen();
    await user.press(screen.getByText("설정"));
    expect(mockPush).toHaveBeenCalledWith("/settings");
  });

  test("리마인드 날짜만 바꾸면 안내도 경고도 없다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    jest.mocked(checkReminderDelivery).mockClear();
    mockDetailData.current = {
      ...mockLinkDetail,
      reminderAt: "2027-01-01T09:00:00+09:00",
    };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByText("7일 후"));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(requestReminderPrompt).not.toHaveBeenCalled();
    expect(checkReminderDelivery).not.toHaveBeenCalled();
  });

  test("리마인드 저장이 실패하면 푸시 안내를 요청하지 않는다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    mockUpdate.mockRejectedValue(new Error("PATCH 실패"));
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));

    expect(
      await screen.findByText(
        "리마인드를 변경하지 못했어요. 다시 시도해주세요.",
      ),
    ).toBeOnTheScreen();
    expect(requestReminderPrompt).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  test("리마인드를 끄면 푸시 안내를 요청하지 않는다", async () => {
    jest.mocked(requestReminderPrompt).mockClear();
    mockDetailData.current = {
      ...mockLinkDetail,
      reminderAt: "2027-01-01T09:00:00+09:00",
    };
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("리마인드"));

    expect(requestReminderPrompt).not.toHaveBeenCalled();
  });

  test("링크 공유 → shareUrl 을 호출하고, 복사면 토스트를 띄운다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByLabelText("mock-share"));
    expect(share.shareUrl).toHaveBeenCalledWith(mockLinkDetail.url);
    expect(await screen.findByText("링크가 복사됐어요")).toBeOnTheScreen();
  });

  test("링크 공유 → 복사하지 못하면 복사 실패를 알린다", async () => {
    (share.shareUrl as jest.Mock).mockResolvedValue("copy-failed");
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByLabelText("mock-share"));
    expect(
      await screen.findByText("링크를 복사하지 못했어요. 다시 시도해주세요."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("링크가 복사됐어요")).toBeNull();
  });

  test("폴더 이동 → move-links 라우트로 이동한다", async () => {
    const user = userEvent.setup();
    await renderScreen();
    await user.press(screen.getByLabelText("mock-move"));
    expect(mockPush).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: "/move-links" }),
    );
  });

  test("삭제 → 다이얼로그 확인 시 삭제 후 뒤로 간다", async () => {
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("mock-delete"));
    expect(screen.getByText("링크를 삭제할까요?")).toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "삭제" }));
    expect(mockDelete).toHaveBeenCalledWith(mockLinkDetail.linkId);
    await screen.findByText(mockLinkDetail.title); // 리렌더 안정화
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test("딥링크로 바로 들어와 히스토리가 없으면 삭제 후 홈으로 대체 이동한다", async () => {
    mockCanGoBack.mockReturnValue(false);
    const user = userEvent.setup();
    await renderScreen();

    await user.press(screen.getByLabelText("mock-delete"));
    await user.press(screen.getByRole("button", { name: "삭제" }));
    await screen.findByText(mockLinkDetail.title);

    expect(mockBack).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});

describe("LinkDetailScreen — 제목 수정", () => {
  const titleHeading = (name: string = mockLinkDetail.title) =>
    screen.getByRole("header", { name });
  const titleInput = () => screen.getByLabelText("제목");
  const startEditing = async () => {
    await userEvent.setup().press(titleHeading());
    return titleInput();
  };
  // 화면을 떠나면 포커스가 풀린다 — useFocusEffect 목은 언마운트로 재현한다. 스낵바는 화면 밖(Provider)에 남아야 한다.
  const UNDO = "되돌리기";
  const renderAndLeave = async (edit: () => Promise<void>) => {
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await edit();
    await rerender(screenTree(client, false));
  };

  beforeEach(() => {
    mockUpdate.mockReset();
    mockPlatform.isWeb = false;
    mockRoute.id = String(mockLinkDetail.linkId);
    mockDetailData.current = mockLinkDetail;
  });

  test("제목은 heading 이고 화면 읽기에 수정 방법을 알린다", async () => {
    await renderScreen();
    const heading = titleHeading();

    expect(heading.props["aria-level"]).toBe(1);
    expect(heading.props.accessibilityHint).toBe("제목, 두 번 탭하면 수정");
    expect(heading.props.accessibilityActions).toEqual([
      { name: "activate", label: "제목 수정" },
    ]);
  });

  test("제목을 누르면 지금 제목이 채워진 입력칸과 완료 버튼이 나온다", async () => {
    await renderScreen();
    const input = await startEditing();

    expect(input.props.value).toBe(mockLinkDetail.title);
    expect(
      screen.getByRole("button", { name: "제목 수정 완료" }),
    ).toBeOnTheScreen();
    expect(screen.queryByText("제목 수정")).toBeNull();
  });

  test("화면 읽기의 '제목 수정' 동작으로 수정에 들어간다", async () => {
    await renderScreen();
    await fireEvent(titleHeading(), "accessibilityAction", {
      nativeEvent: { actionName: "activate" },
    });
    expect(titleInput()).toBeOnTheScreen();
  });

  // 메뉴(Modal)가 사라지기 전에 열면 웹은 포커스를 뺏기고, iOS 는 키보드에 맞춘 스크롤이 일어나지 않는다.
  test("더보기 메뉴의 '제목 수정'은 메뉴가 사라진 뒤에 수정을 시작한다", async () => {
    await renderScreen();
    await userEvent.setup().press(screen.getByLabelText("mock-edit-title"));
    expect(screen.queryByLabelText("제목")).toBeNull();

    const input = await screen.findByLabelText("제목");
    expect(input.props.value).toBe(mockLinkDetail.title);
  });

  test("고치고 끝내면 customTitle 을 저장하고 응답 전에도 고친 제목을 보여 준다", async () => {
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "  고친 제목  ");
    await fireEvent(input, "blur");

    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: "고친 제목",
    });
    expect(titleHeading("고친 제목")).toBeOnTheScreen();
    await act(async () => patch.resolve());
  });

  // 제목을 고쳐 본 사용자에게는 제목 수정 도움말을 띄우지 않는다(저장 시트와 같은 기록).
  test("제목을 고쳐 저장하면 도움말을 다시 띄우지 않게 기록한다", async () => {
    jest.mocked(markTitleEditHelpDone).mockClear();
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "고친 제목");
    await fireEvent(input, "blur");

    expect(markTitleEditHelpDone).toHaveBeenCalledTimes(1);
  });

  test("완료 버튼을 눌러도 저장한다", async () => {
    await renderScreen();
    await fireEvent.changeText(await startEditing(), "고친 제목");
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "제목 수정 완료" }));

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("제목")).toBeNull();
  });

  test("바꾼 게 없으면 저장 요청을 보내지 않는다", async () => {
    await renderScreen();
    const input = await startEditing();
    await fireEvent(input, "blur");

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(titleHeading()).toBeOnTheScreen();
  });

  test("완료와 blur 가 함께 와도 한 번만 저장한다", async () => {
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "고친 제목");
    const { onSubmitEditing, onBlur } = input.props;
    await act(async () => {
      onSubmitEditing();
      onBlur();
    });

    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  // 기기에서는 끝낸 뒤에 마지막 입력 이벤트가 늦게 올 수 있다 — 수정 상태가 되살아나면 끝낼 방법이 없다.
  test("끝낸 뒤 늦게 온 입력 이벤트로 수정 상태가 되살아나지 않는다", async () => {
    await renderScreen();
    const input = await startEditing();
    const { onChangeText } = input.props;
    await fireEvent(input, "blur");
    await act(async () => onChangeText("늦은 입력"));

    expect(screen.queryByLabelText("제목")).toBeNull();
    expect(titleHeading()).toBeOnTheScreen();
  });

  test("고친 제목을 다 지우고 끝내면 null 을 보내 원래 제목으로 돌린다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "고친 제목",
      customTitle: "고친 제목",
    };
    await renderScreen();
    await userEvent.setup().press(titleHeading("고친 제목"));
    const input = titleInput();
    expect(input.props.value).toBe("고친 제목");
    await fireEvent.changeText(input, "");
    expect(titleInput().props.placeholder).toBe(
      "비우면 원래 제목으로 돌아가요",
    );
    await fireEvent(titleInput(), "blur");

    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: null,
    });
  });

  test("고친 적 없는 제목을 다 지우면 원래 제목을 흐리게 보여 주고 저장하지 않는다", async () => {
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "");
    expect(titleInput().props.placeholder).toBe(mockLinkDetail.title);
    await fireEvent(titleInput(), "blur");

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("제목을 못 가져온 링크는 빈 칸으로 시작하고 비운 채 끝내면 저장하지 않는다", async () => {
    mockDetailData.current = { ...mockLinkDetail, title: "" };
    await renderScreen();
    await userEvent.setup().press(titleHeading("toss.tech"));
    const input = titleInput();

    expect(input.props.value).toBe("");
    expect(input.props.placeholder).toBe("제목을 직접 적어보세요");
    await fireEvent(input, "blur");
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(titleHeading("toss.tech")).toBeOnTheScreen();
  });

  // 저장 중에는 보낸 제목만 앞서 보일 뿐 서버 값은 아직 예전 것이다 — 그때 채운 입력칸은 바꾸지 않아도 바뀐 것으로 보인다.
  test("저장 중에는 제목을 눌러도 수정에 들어가지 않는다", async () => {
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "고친 제목");
    await fireEvent(input, "blur");
    await userEvent.setup().press(titleHeading("고친 제목"));

    expect(screen.queryByLabelText("제목")).toBeNull();
    await act(async () => patch.resolve());
  });

  test("저장 중에 같은 화면이 다른 링크를 그리게 되면, 보낸 제목을 그 링크에 보여 주지 않는다", async () => {
    const patch = deferred();
    mockUpdate.mockReturnValueOnce(patch.promise);
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    const input = await startEditing();
    await fireEvent.changeText(input, "고친 제목");
    await fireEvent(input, "blur");
    expect(titleHeading("고친 제목")).toBeOnTheScreen();

    mockRoute.id = String(mockLinkDetailUnclassified.linkId);
    mockDetailData.current = mockLinkDetailUnclassified;
    await rerender(screenTree(client));

    expect(titleHeading(mockLinkDetailUnclassified.title)).toBeOnTheScreen();
    expect(screen.queryByText("고친 제목")).toBeNull();
    await act(async () => patch.resolve());
  });

  test("고친 제목을 해제하고 서버 값이 오면 원래 제목이 보이고, 다시 들어가도 바뀐 것으로 보지 않는다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "고친 제목",
      customTitle: "고친 제목",
    };
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await userEvent.setup().press(titleHeading("고친 제목"));
    await fireEvent.changeText(titleInput(), "");
    await fireEvent(titleInput(), "blur");
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    mockDetailData.current = mockLinkDetail;
    await rerender(screenTree(client));

    const input = await startEditing();
    expect(input.props.value).toBe(mockLinkDetail.title);
    await fireEvent(input, "blur");
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  // 성공한 뒤에도 보낸 값을 계속 우선하면, 서버 값(예전 고친 제목)으로 채운 입력칸이 '바뀐 것'이 되어 해제한 제목이 되살아난다.
  test("해제가 끝났는데 상세가 아직 예전 값이어도, 다시 들어가 그대로 끝내면 아무것도 보내지 않는다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "고친 제목",
      customTitle: "고친 제목",
    };
    await renderScreen();
    await userEvent.setup().press(titleHeading("고친 제목"));
    await fireEvent.changeText(titleInput(), "");
    await fireEvent(titleInput(), "blur");
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    await act(async () => {});

    await userEvent.setup().press(titleHeading("고친 제목"));
    await fireEvent(titleInput(), "blur");
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  test("실패한 뒤 다른 제목을 저장했으면 지난 '다시 시도'가 새 제목을 덮지 않는다", async () => {
    mockUpdate.mockRejectedValueOnce(new Error("PATCH 실패"));
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "실패한 제목");
    await fireEvent(input, "blur");
    const retry = await screen.findByText("다시 시도");

    await fireEvent.changeText(await startEditing(), "새 제목");
    await fireEvent(titleInput(), "blur");
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(2));
    await userEvent.setup().press(retry);

    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: "새 제목",
    });
  });

  test("저장에 실패하면 수정 전 제목으로 되돌리고 같은 제목으로 다시 시도할 수 있다", async () => {
    mockUpdate.mockRejectedValueOnce(new Error("PATCH 실패"));
    await renderScreen();
    const input = await startEditing();
    await fireEvent.changeText(input, "고친 제목");
    await fireEvent(input, "blur");

    await waitFor(() =>
      expect(screen.getByText("제목을 저장하지 못했어요")).toBeOnTheScreen(),
    );
    expect(titleHeading()).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByText("다시 시도"));
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: "고친 제목",
    });
  });

  test("고치던 중에 화면을 떠나면 저장하고, 되돌리기를 누르면 수정 전 제목으로 다시 저장한다", async () => {
    await renderAndLeave(async () => {
      await fireEvent.changeText(await startEditing(), "고친 제목");
    });
    expect(mockUpdate).toHaveBeenCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: "고친 제목",
    });
    expect(await screen.findByText("제목을 바꿨어요")).toBeOnTheScreen();

    await userEvent.setup().press(screen.getByText(UNDO));
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(mockUpdate).toHaveBeenLastCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: null,
    });
  });

  test("이미 고친 제목이 있던 링크는 되돌리기가 그 제목으로 돌린다", async () => {
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "예전 제목",
      customTitle: "예전 제목",
    };
    await renderAndLeave(async () => {
      await userEvent.setup().press(titleHeading("예전 제목"));
      await fireEvent.changeText(titleInput(), "고친 제목");
    });
    await userEvent.setup().press(await screen.findByText(UNDO));

    expect(mockUpdate).toHaveBeenLastCalledWith({
      linkId: mockLinkDetail.linkId,
      customTitle: "예전 제목",
    });
  });

  // 웹은 뒤로 버튼을 누르는 순간 입력칸이 먼저 blur 돼 저장된다 — 사용자에게는 떠난 것이다.
  test("blur 로 저장된 직후 떠나도 되돌리기를 보여 주고 한 번만 저장한다", async () => {
    await renderAndLeave(async () => {
      await fireEvent.changeText(await startEditing(), "고친 제목");
      await fireEvent(titleInput(), "blur");
    });

    expect(await screen.findByText(UNDO)).toBeOnTheScreen();
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  test("저장을 끝내고 한참 뒤에 떠나면 되돌리기를 보여 주지 않는다", async () => {
    const now = jest.spyOn(Date, "now");
    await renderAndLeave(async () => {
      await fireEvent.changeText(await startEditing(), "고친 제목");
      await fireEvent(titleInput(), "blur");
      now.mockReturnValue(Date.now() + 5000);
    });
    await act(async () => {});
    now.mockRestore();

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(UNDO)).toBeNull();
  });

  test("화면에 머문 채 끝내면 스낵바를 띄우지 않는다", async () => {
    await renderScreen();
    await fireEvent.changeText(await startEditing(), "고친 제목");
    await fireEvent(titleInput(), "blur");
    await act(async () => {});

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("제목을 바꿨어요")).toBeNull();
  });

  test("바꾼 게 없이 떠나면 저장도 스낵바도 없다", async () => {
    await renderAndLeave(async () => {
      await startEditing();
    });
    await act(async () => {});

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(screen.queryByText(UNDO)).toBeNull();
  });

  // 저장이 끝나기 전에 다시 연 화면은 예전 제목으로 수정을 시작한다 — 손대지 않은 예전 제목으로 덮지 않는다.
  test("수정하는 동안 서버 제목이 바뀌어도, 손대지 않았으면 저장하지 않는다", async () => {
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await startEditing();
    mockDetailData.current = {
      ...mockLinkDetail,
      title: "고친 제목",
      customTitle: "고친 제목",
    };
    await rerender(screenTree(client));
    await rerender(screenTree(client, false));
    await act(async () => {});

    expect(mockUpdate).not.toHaveBeenCalled();
    expect(screen.queryByText(UNDO)).toBeNull();
  });

  test.each([
    "되돌리기가 떠 있을 때",
    "앞선 저장의 응답이 늦을 때",
  ])("떠난 뒤 다시 열어 다른 제목을 저장했으면, 앞선 되돌리기로 덮지 않는다 — %s", async (timing) => {
    const isLate = timing === "앞선 저장의 응답이 늦을 때";
    const firstSave = deferred();
    mockUpdate.mockReturnValueOnce(firstSave.promise);
    const client = createClient();
    const { rerender } = await render(screenTree(client));
    await fireEvent.changeText(await startEditing(), "첫 제목");
    await rerender(screenTree(client, false));
    if (!isLate) await act(async () => firstSave.resolve());
    await rerender(screenTree(client));
    await fireEvent.changeText(await startEditing(), "둘째 제목");
    await fireEvent(titleInput(), "blur");

    if (isLate) {
      await act(async () => firstSave.resolve());
      expect(screen.queryByText(UNDO)).toBeNull();
    } else {
      await userEvent.setup().press(screen.getByText(UNDO));
    }
    expect(mockUpdate).toHaveBeenCalledTimes(2);
  });

  test("삭제를 기다리는 동안 고친 제목은 저장하지 않는다", async () => {
    const deletion = deferred();
    mockDelete.mockReturnValueOnce(deletion.promise);
    await renderAndLeave(async () => {
      await userEvent.setup().press(screen.getByLabelText("mock-delete"));
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "삭제" }));
      await fireEvent.changeText(await startEditing(), "고친 제목");
      await act(async () => deletion.resolve());
    });
    await act(async () => {});

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("떠나며 저장에 실패하면 되돌리기 대신 다시 시도를 보여 준다", async () => {
    mockUpdate.mockRejectedValueOnce(new Error("PATCH 실패"));
    await renderAndLeave(async () => {
      await fireEvent.changeText(await startEditing(), "고친 제목");
    });

    expect(
      await screen.findByText("제목을 저장하지 못했어요"),
    ).toBeOnTheScreen();
    expect(screen.queryByText(UNDO)).toBeNull();
    await userEvent.setup().press(screen.getByText("다시 시도"));
    expect(mockUpdate).toHaveBeenCalledTimes(2);
  });

  // iOS 스와이프 뒤로는 화면을 떼어 냈다가 되붙여서 입력칸이 blur 된다. 손을 되돌리면 계속 고칠 수 있어야 한다.
  test("화면이 닫히는 중의 blur 는 저장하지 않고, 스와이프를 취소하면 다시 blur 로 저장한다", async () => {
    await renderScreen();
    await fireEvent.changeText(await startEditing(), "고친 제목");
    await act(async () =>
      mockNavigationListeners.transitionStart({ data: { closing: true } }),
    );
    await fireEvent(titleInput(), "blur");
    expect(mockUpdate).not.toHaveBeenCalled();

    await act(async () =>
      mockNavigationListeners.gestureCancel({ data: { closing: false } }),
    );
    await fireEvent(titleInput(), "blur");
    expect(mockUpdate).toHaveBeenCalledTimes(1);
  });

  // 시트·삭제 확인 창 위에 되돌리기 스낵바가 겹치지 않게 조용히 저장한다.
  test.each([
    "mock-delete",
    "mock-move",
  ])("고치던 중 더보기에서 %s 를 고르면 저장만 하고 스낵바는 띄우지 않는다", async (label) => {
    await renderAndLeave(async () => {
      await fireEvent.changeText(await startEditing(), "고친 제목");
      await userEvent.setup().press(screen.getByLabelText(label));
      expect(mockUpdate).toHaveBeenCalledWith({
        linkId: mockLinkDetail.linkId,
        customTitle: "고친 제목",
      });
    });
    await act(async () => {});

    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(UNDO)).toBeNull();
  });

  describe("웹", () => {
    const pressEscape = () =>
      fireEvent(titleInput(), "keyPress", { nativeEvent: { key: "Escape" } });
    // 제목 누르기는 DOM 의 글자 선택 여부를 봐서, 이 환경에서는 제목 옆 버튼으로 들어간다.
    const startEditing = async () => {
      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "제목 수정" }));
      return titleInput();
    };

    beforeEach(() => {
      mockPlatform.isWeb = true;
    });
    // 여러 줄 입력의 웹 높이 조절(useWebTextareaAutoHeight)이 DOM 타입을 본다 — 이 환경에는 없다.
    beforeAll(() => {
      Object.assign(globalThis, { HTMLTextAreaElement: class {} });
    });
    afterAll(() => {
      Reflect.deleteProperty(globalThis, "HTMLTextAreaElement");
    });

    test("Esc 를 누르면 묻지 않고 수정을 취소한다", async () => {
      await renderScreen();
      await fireEvent.changeText(await startEditing(), "고친 제목");
      await pressEscape();

      expect(mockUpdate).not.toHaveBeenCalled();
      expect(titleHeading()).toBeOnTheScreen();
    });

    test("읽기 상태에서도 '제목 수정' 버튼으로 수정에 들어간다", async () => {
      await renderScreen();
      expect((await startEditing()).props.value).toBe(mockLinkDetail.title);
    });
  });

  test("앱에서는 읽기 상태에 제목 옆 버튼을 두지 않는다", async () => {
    await renderScreen();
    expect(screen.queryByRole("button", { name: "제목 수정" })).toBeNull();
  });
});

describe("LinkDetailScreen — 스크롤 영역", () => {
  const scroll = () => screen.getByTestId("link-detail-scroll");

  test("섹션 간격·위아래 여백을 한 인라인 스타일에 둔다", async () => {
    await renderScreen();
    expect(
      StyleSheet.flatten(scroll().props.contentContainerStyle),
    ).toMatchObject({
      paddingTop: 47 + 60 + 16,
      gap: 24,
      paddingBottom: 34 + 22,
    });
  });

  // iOS 가 safe-area 만큼 인셋을 한 번 더 넣어 상단이 다른 OS 보다 내려갔다.
  test("iOS 자동 인셋 없이 직접 계산한 여백만 쓴다", async () => {
    await renderScreen();
    expect(scroll().props.contentInsetAdjustmentBehavior).toBeUndefined();
  });

  // 서드파티 스크롤 컴포넌트라 className 이 스타일로 바뀐다는 보장이 없다.
  test("스크롤 영역이 남은 높이를 채우도록 style 로 지정한다", async () => {
    await renderScreen();
    expect(StyleSheet.flatten(scroll().props.style)).toMatchObject({ flex: 1 });
  });

  test("다른 화면처럼 세로 스크롤바를 숨긴다", async () => {
    await renderScreen();
    expect(scroll().props.showsVerticalScrollIndicator).toBe(false);
  });
});

describe("LinkDetailScreen — 제목 수정 도움말", () => {
  const HELP_TEXT = "제목을 누르면 수정할 수 있어요";

  beforeEach(() => {
    mockTitleHelp.isDone = false;
    mockTitleHelp.isDeferred = false;
    mockRoute.id = String(mockLinkDetail.linkId);
    mockDetailData.current = mockLinkDetail;
    mockPlatform.isWeb = false;
    jest.mocked(markTitleEditHelpDone).mockClear();
    jest.spyOn(AccessibilityInfo, "announceForAccessibility");
  });

  afterEach(() => {
    mockTitleHelp.isDone = true;
    jest.restoreAllMocks();
  });

  test("처음 연 상세에 도움말을 띄우고, 기록을 남기고, 화면 읽기에 한 번 알린다", async () => {
    await renderScreen();

    expect(await screen.findByText(HELP_TEXT)).toBeOnTheScreen();
    expect(markTitleEditHelpDone).toHaveBeenCalledTimes(1);
    // 화면의 다른 요소도 알림을 보내므로 도움말 문구만 센다.
    expect(
      jest
        .mocked(AccessibilityInfo.announceForAccessibility)
        .mock.calls.filter(([message]) => message === HELP_TEXT),
    ).toHaveLength(1);
  });

  test("이미 띄웠거나 제목을 고친 적 있으면 띄우지 않는다", async () => {
    mockTitleHelp.isDone = true;
    await renderScreen();
    await act(async () => {});

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
  });

  test("튜토리얼 5단계로 연 상세에는 띄우지 않는다", async () => {
    mockTitleHelp.isDeferred = true;
    await renderScreen();
    await act(async () => {});

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
    expect(markTitleEditHelpDone).not.toHaveBeenCalled();
  });

  test("닫기 버튼을 누르면 닫힌다", async () => {
    await renderScreen();
    await screen.findByText(HELP_TEXT);

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "도움말 닫기" }));

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
  });

  test("제목을 누르면 도움말이 닫히고 바로 수정 상태가 된다", async () => {
    await renderScreen();
    await screen.findByText(HELP_TEXT);

    await userEvent
      .setup()
      .press(screen.getByRole("header", { name: mockLinkDetail.title }));

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
    expect(screen.getByLabelText("제목")).toBeOnTheScreen();
  });

  test("화면 아무 곳이나 누르면 닫힌다", async () => {
    await renderScreen();
    await screen.findByText(HELP_TEXT);

    await fireEvent(screen.getByText("메모"), "startShouldSetResponderCapture");

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
  });

  test("헤더를 눌러도 닫힌다", async () => {
    await renderScreen();
    await screen.findByText(HELP_TEXT);

    await fireEvent(
      screen.getByRole("button", { name: "즐겨찾기" }),
      "startShouldSetResponderCapture",
    );

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
  });

  test("스크롤하면 닫힌다", async () => {
    await renderScreen();
    await screen.findByText(HELP_TEXT);

    await fireEvent(
      screen.getByTestId("link-detail-scroll"),
      "scrollBeginDrag",
    );

    expect(screen.queryByText(HELP_TEXT)).toBeNull();
  });
});
