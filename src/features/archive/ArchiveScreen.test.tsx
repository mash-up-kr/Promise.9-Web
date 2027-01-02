// 폴더 공유가 웹(복사)·앱(OS 공유 시트)에서 다르게 동작해 플랫폼 판별을 갈아끼운다.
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

const mockShareUrl = jest.fn();
jest.mock("@/utils/share", () => ({
  ...jest.requireActual("@/utils/share"),
  shareUrl: (...args: unknown[]) => mockShareUrl(...args),
}));

const mockSetString = jest.fn();
jest.mock("expo-clipboard", () => ({
  setStringAsync: (...args: unknown[]) => mockSetString(...args),
}));

// client.ts 는 import 시 EXPO_PUBLIC_API_BASE_URL 를 요구하므로 @shared/api 를 mock 한다.
jest.mock("@shared/api", () => {
  const errors = jest.requireActual("@shared/api/errors");
  return {
    apiClient: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
    },
    ...errors,
  };
});

import { apiClient } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";
import * as Reanimated from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

import { ArchiveScreen } from "./ArchiveScreen";
import { SYSTEM_FOLDERS } from "./archive.constants";

const mockGet = apiClient.get as jest.Mock;
const mockPut = apiClient.put as jest.Mock;
const mockDelete = apiClient.delete as jest.Mock;
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  // 헤더는 Tabs.Screen 의 options.header 로 넘긴다 — 화면 테스트에서 헤더 동작(더보기·완료)을
  // 검증해야 하므로 목이 그 렌더 함수를 실제로 그린다.
  Tabs: {
    Screen: ({ options }: { options?: { header?: () => React.ReactNode } }) =>
      options?.header?.() ?? null,
  },
  useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
}));

const folderResponse = {
  data: {
    success: true,
    data: {
      systemFolders: {
        all: { linkCount: 370 },
        uncategorized: { linkCount: 12 },
        favorite: { linkCount: 0 },
        recentlyDeleted: { linkCount: 3 },
      },
      folders: [
        {
          folderId: 1,
          folderName: "디자인",
          color: "#61a8ef",
          linkCount: 5,
          lastSavedAt: null,
        },
      ],
    },
  },
};

const renderScreen = () => {
  const queryClient = new QueryClient({
    // gcTime 기본값(5분) 타이머가 남으면 jest worker 가 바로 종료되지 않는다.
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 375, height: 812 },
          insets: { top: 47, left: 0, right: 0, bottom: 34 },
        }}
      >
        <SnackbarProvider>
          <ArchiveScreen />
        </SnackbarProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );
};

describe("ArchiveScreen", () => {
  beforeEach(() => {
    mockPlatform.isWeb = false;
    mockShareUrl.mockReset().mockResolvedValue("shared");
    mockSetString.mockReset().mockResolvedValue(true);
    mockPush.mockClear();
    mockNavigate.mockClear();
    mockGet.mockReset();
    mockGet.mockResolvedValue(folderResponse);
    mockPut.mockReset();
    mockPut.mockResolvedValue({ data: { success: true, data: null } });
    mockDelete.mockReset();
    mockDelete.mockResolvedValue({ data: { success: true, data: null } });
  });

  test("기본 폴더/내 폴더 섹션 타이틀을 렌더한다", async () => {
    await renderScreen();
    expect(await screen.findByText("기본 폴더")).toBeOnTheScreen();
    expect(screen.getByText("내 폴더")).toBeOnTheScreen();
  });

  test("서버 응답의 기본 폴더와 사용자 폴더 항목을 렌더한다", async () => {
    await renderScreen();
    // 기본 폴더는 응답 전에도 보이므로, 응답 도착 기준은 사용자 폴더로 잡는다.
    expect(await screen.findByText("디자인")).toBeOnTheScreen();
    expect(screen.getByText("전체")).toBeOnTheScreen();
    expect(screen.getByText("즐겨찾기")).toBeOnTheScreen();
    expect(screen.getByText("최근 삭제된 링크")).toBeOnTheScreen();
  });

  test("폴더를 누르면 해당 폴더 상세로 이동한다", async () => {
    await renderScreen();
    fireEvent.press(await screen.findByLabelText("전체"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/archive/[id]",
      params: { id: "all", name: "전체" },
    });
  });

  test("사용자 폴더를 누르면 folderId 로 상세로 이동한다", async () => {
    await renderScreen();
    fireEvent.press(await screen.findByLabelText("디자인"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/archive/[id]",
      params: { id: "1", name: "디자인" },
    });
  });

  test("더보기 → 폴더 정렬 편집 시 편집 모드로 전환한다", async () => {
    await renderScreen();
    await screen.findByText("디자인");
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("폴더 정렬 편집"));
    expect(screen.getByLabelText("디자인 순서 변경")).toBeOnTheScreen();
    // 완료는 텍스트가 아니라 헤더 우측 check 아이콘 버튼이다.
    expect(screen.getByLabelText("완료")).toBeOnTheScreen();
    expect(screen.queryByText("완료")).toBeNull();
    expect(screen.queryByLabelText("검색")).toBeNull();
    expect(screen.queryByLabelText("더보기")).toBeNull();
  });

  test("편집 모드에서 완료를 누르면 일반 모드로 돌아온다", async () => {
    await renderScreen();
    await screen.findByText("디자인");
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("폴더 정렬 편집"));
    await fireEvent.press(screen.getByLabelText("완료"));

    // 일반 모드 복귀: 더보기 버튼이 다시 보이고 핸들은 사라진다.
    expect(screen.getByLabelText("더보기")).toBeOnTheScreen();
    expect(screen.queryByLabelText("디자인 순서 변경")).toBeNull();
  });

  // 이전 편집의 스크롤 값이 남으면 자동 스크롤이 그 위치로 튀고 끌던 행이 손가락에서 떨어진다.
  test("정렬 편집을 다시 시작하면 스크롤 위치를 처음부터 잰다", async () => {
    let scrollOffset: Reanimated.SharedValue<number> | undefined;
    // 대체 구현은 렌더마다 새 값을 준다 — 실제처럼 컴포넌트가 살아 있는 동안 값을 유지한다.
    const useScrollOffset = jest
      .spyOn(Reanimated, "useScrollOffset")
      .mockImplementation(() => {
        scrollOffset = Reanimated.useSharedValue(0);
        return scrollOffset;
      });
    const enterReorder = async () => {
      await fireEvent.press(screen.getByLabelText("더보기"));
      await fireEvent.press(screen.getByText("폴더 정렬 편집"));
    };

    await renderScreen();
    await screen.findByText("디자인");
    await enterReorder();
    if (scrollOffset) scrollOffset.value = 500;
    await fireEvent.press(screen.getByLabelText("완료"));
    await enterReorder();
    const reenteredOffset = scrollOffset?.value;
    useScrollOffset.mockRestore();

    expect(reenteredOffset).toBe(0);
  });

  // 순서를 바꾸지 않았는데 저장을 보내면 서버에 의미 없는 쓰기가 생긴다.
  test("순서를 바꾸지 않고 완료하면 저장 요청을 보내지 않는다", async () => {
    await renderScreen();
    await screen.findByText("디자인");
    await fireEvent.press(screen.getByLabelText("더보기"));
    await fireEvent.press(screen.getByText("폴더 정렬 편집"));
    await fireEvent.press(screen.getByLabelText("완료"));

    expect(mockPut).not.toHaveBeenCalled();
  });

  describe("폴더 컨텍스트 메뉴", () => {
    const openMenu = async (folderName = "디자인") => {
      await renderScreen();
      await fireEvent(await screen.findByLabelText(folderName), "longPress");
    };

    // 메뉴에서 고른 동작은 팝오버 Modal 이 사라진 뒤에 실행된다(iOS Modal 중첩 회피).
    // RNTL 은 네이티브 dismiss 를 흉내내지 않고 닫힌 Modal 은 트리에서 사라지므로,
    // 누르기 전에 onDismiss 를 붙잡아 두었다가 직접 호출한다.
    const selectMenuItem = async (label: string) => {
      const dismiss: () => void =
        screen.getByTestId("popover-overlay").props.onDismiss;
      await fireEvent.press(screen.getByText(label));
      await act(async () => dismiss());
    };

    test("내 폴더를 길게 누르면 편집·삭제 메뉴를 보여준다", async () => {
      await openMenu();
      expect(screen.getByText("폴더 편집")).toBeOnTheScreen();
      expect(screen.getByText("삭제")).toBeOnTheScreen();
    });

    test("폴더 편집을 누르면 편집 시트로 이동한다", async () => {
      await openMenu();
      await selectMenuItem("폴더 편집");

      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/edit-folder",
        params: { id: "1", name: "디자인", color: "blue" },
      });
    });

    const respondFolder = (folder: Record<string, unknown>) => {
      const [base] = folderResponse.data.data.folders;
      mockGet.mockResolvedValue({
        data: {
          success: true,
          data: {
            ...folderResponse.data.data,
            folders: [{ ...base, ...folder }],
          },
        },
      });
    };

    test("삭제를 누르면 링크도 함께 삭제된다는 확인 다이얼로그를 먼저 보여준다", async () => {
      await openMenu();
      await selectMenuItem("삭제");

      expect(screen.getByText("폴더를 삭제할까요?")).toBeOnTheScreen();
      expect(
        screen.getByText(
          "링크 5개도 함께 삭제돼요.\n삭제된 링크는 30일 동안 보관돼요.",
        ),
      ).toBeOnTheScreen();
      // 확인 전에는 삭제 요청을 보내지 않는다.
      expect(mockDelete).not.toHaveBeenCalled();
    });

    test("공유 중인 폴더는 공유받은 사람도 볼 수 없다고 알린다", async () => {
      respondFolder({ isShared: true });
      await openMenu();
      await selectMenuItem("삭제");

      expect(
        screen.getByText(
          "링크 5개도 함께 삭제돼요.\n폴더를 공유받은 사람도 더 이상 볼 수 없어요.",
        ),
      ).toBeOnTheScreen();
    });

    test("빈 폴더는 설명 없이 제목만 보여준다", async () => {
      respondFolder({ linkCount: 0 });
      await openMenu();
      await selectMenuItem("삭제");

      expect(screen.getByText("폴더를 삭제할까요?")).toBeOnTheScreen();
      expect(screen.queryByText(/함께 삭제돼요/)).toBeNull();
    });

    test("다이얼로그에서 폴더 삭제를 확인하면 삭제 요청을 보내고 결과를 알린다", async () => {
      await openMenu();
      await selectMenuItem("삭제");
      await fireEvent.press(screen.getByText("폴더 삭제"));

      await waitFor(() => {
        expect(mockDelete).toHaveBeenCalledWith("/folders/1");
      });
      expect(
        await screen.findByText("'디자인' 폴더와 링크 5개를 삭제했어요"),
      ).toBeOnTheScreen();
    });

    test("빈 폴더를 삭제하면 폴더만 삭제했다고 알린다", async () => {
      respondFolder({ linkCount: 0 });
      await openMenu();
      await selectMenuItem("삭제");
      await fireEvent.press(screen.getByText("폴더 삭제"));

      expect(
        await screen.findByText("'디자인' 폴더를 삭제했어요"),
      ).toBeOnTheScreen();
    });

    test("긴 폴더 이름은 스낵바에서 말줄임한다", async () => {
      respondFolder({ folderName: "아주아주긴폴더이름입니다정말로" });
      await openMenu("아주아주긴폴더이름입니다정말로");
      await selectMenuItem("삭제");
      await fireEvent.press(screen.getByText("폴더 삭제"));

      expect(
        await screen.findByText(
          "'아주아주긴폴더이름입…' 폴더와 링크 5개를 삭제했어요",
        ),
      ).toBeOnTheScreen();
    });

    test("다이얼로그에서 취소하면 삭제하지 않는다", async () => {
      await openMenu();
      await selectMenuItem("삭제");
      await fireEvent.press(screen.getByText("취소"));

      expect(mockDelete).not.toHaveBeenCalled();
    });
  });

  describe("폴더 공유", () => {
    const SHARED_URL = "https://link-ding-dong.com/shared/token-1";

    // 공유 여부는 메뉴를 열 때 GET /folders/{id} 로 확인한다.
    const respondDetail = (shareToken: string | null) => {
      mockGet.mockImplementation((url: string) =>
        Promise.resolve(
          url === "/folders/1"
            ? {
                data: {
                  success: true,
                  data: {
                    folderId: 1,
                    folderName: "디자인",
                    color: "#61a8ef",
                    viewCount: 0,
                    shareToken,
                    sharedAt: shareToken && "2026-11-09T00:00:00.000Z",
                  },
                },
              }
            : folderResponse,
        ),
      );
    };

    const openMenu = async () => {
      await renderScreen();
      await fireEvent(await screen.findByLabelText("디자인"), "longPress");
    };

    const openWebMenu = async () => {
      mockPlatform.isWeb = true;
      await renderScreen();
      await fireEvent(await screen.findByText("디자인"), "pointerEnter");
      await userEvent.setup().press(screen.getByLabelText("폴더 메뉴 열기"));
    };

    // 메뉴 동작은 팝오버가 닫힌 뒤 실행된다(위 "폴더 컨텍스트 메뉴" 참고). iOS 가 아니면
    // onDismiss 없이 닫는 즉시 실행된다.
    const selectMenuItem = async (label: string) => {
      const dismiss: (() => void) | undefined =
        screen.getByTestId("popover-overlay").props.onDismiss;
      await userEvent.setup().press(await screen.findByText(label));
      await act(async () => dismiss?.());
    };

    beforeEach(() => {
      respondDetail(null);
      mockPut.mockImplementation((url: string) =>
        Promise.resolve(
          url === "/folders/1/share"
            ? {
                data: {
                  success: true,
                  data: {
                    shareToken: "token-1",
                    sharedAt: "2026-11-09T00:00:00.000Z",
                  },
                },
              }
            : { data: { success: true, data: null } },
        ),
      );
    });

    test("앱은 공유를 켜고 폴더 이름과 공유 링크로 OS 공유 시트를 연다", async () => {
      await openMenu();
      await selectMenuItem("폴더 공유");

      await waitFor(() =>
        expect(mockShareUrl).toHaveBeenCalledWith(SHARED_URL, "디자인"),
      );
      expect(mockPut).toHaveBeenCalledWith("/folders/1/share");
    });

    test("앱에서 공유 시트 대신 복사됐으면 복사 안내를 띄운다", async () => {
      mockShareUrl.mockResolvedValue("copied");
      await openMenu();
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("공유 링크를 복사했어요"),
      ).toBeOnTheScreen();
    });

    test("앱에서 공유 시트도 복사도 실패하면 복사 실패 안내를 띄운다", async () => {
      mockShareUrl.mockResolvedValue("copy-failed");
      await openMenu();
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("링크를 복사하지 못했어요. 다시 시도해주세요."),
      ).toBeOnTheScreen();
    });

    test("웹은 공유를 켜고 공유 링크를 복사한 뒤 안내를 띄운다", async () => {
      await openWebMenu();
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("공유 링크를 복사했어요"),
      ).toBeOnTheScreen();
      expect(mockSetString).toHaveBeenCalledWith(SHARED_URL);
      expect(mockShareUrl).not.toHaveBeenCalled();
    });

    // 사파리는 요청을 기다린 뒤의 클립보드 쓰기를 막아, 이미 아는 토큰은 기다리지 않고 복사한다.
    test("이미 공유 중이면 요청 없이 지금 링크를 복사한다", async () => {
      respondDetail("token-1");
      await openWebMenu();
      await screen.findByText("공유 끄기");
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("공유 링크를 복사했어요"),
      ).toBeOnTheScreen();
      expect(mockSetString).toHaveBeenCalledWith(SHARED_URL);
      expect(mockPut).not.toHaveBeenCalled();
    });

    test("공유를 켜지 못하면 실패 안내를 띄운다", async () => {
      mockPut.mockRejectedValue(new Error("network"));
      await openMenu();
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("폴더를 공유하지 못했어요. 다시 시도해주세요."),
      ).toBeOnTheScreen();
      expect(mockShareUrl).not.toHaveBeenCalled();
    });

    // 공유는 이미 켜졌으니 "공유하지 못했다"고 하면 공개된 폴더를 모르고 지나친다.
    test("웹에서 복사하지 못하면 복사 실패 안내를 띄운다", async () => {
      mockSetString.mockResolvedValue(false);
      await openWebMenu();
      await selectMenuItem("폴더 공유");

      expect(
        await screen.findByText("링크를 복사하지 못했어요. 다시 시도해주세요."),
      ).toBeOnTheScreen();
    });

    // 사파리 26 이하는 요청 응답 뒤의 클립보드 쓰기를 막는다 — 누르는 순간 쓰기를 예약하고 값만 나중에 채운다.
    describe("웹 · ClipboardItem 지원", () => {
      const mockWrite = jest.fn();
      let copiedBlob: Blob | undefined;

      beforeEach(() => {
        copiedBlob = undefined;
        mockWrite.mockReset().mockImplementation(async ([item]) => {
          copiedBlob = await item.data["text/plain"];
        });
        Object.defineProperty(globalThis.navigator, "clipboard", {
          configurable: true,
          value: { write: mockWrite },
        });
        Object.assign(globalThis, {
          ClipboardItem: class {
            constructor(readonly data: Record<string, Promise<Blob>>) {}
          },
          Blob: jest.requireActual("buffer").Blob,
        });
      });

      afterEach(() => {
        Reflect.deleteProperty(globalThis.navigator, "clipboard");
        Reflect.deleteProperty(globalThis, "ClipboardItem");
      });

      test("공유 요청 응답 전에 클립보드 쓰기를 시작하고 공유 링크로 채운다", async () => {
        let resolvePut: (value: unknown) => void = () => {};
        mockPut.mockReturnValue(
          new Promise((resolve) => {
            resolvePut = resolve;
          }),
        );
        await openWebMenu();
        await selectMenuItem("폴더 공유");

        expect(mockWrite).toHaveBeenCalledTimes(1);
        await act(async () =>
          resolvePut({
            data: {
              success: true,
              data: {
                shareToken: "token-1",
                sharedAt: "2026-11-09T00:00:00.000Z",
              },
            },
          }),
        );

        expect(
          await screen.findByText("공유 링크를 복사했어요"),
        ).toBeOnTheScreen();
        expect(await copiedBlob?.text()).toBe(SHARED_URL);
        expect(mockSetString).not.toHaveBeenCalled();
      });

      test("공유를 켜지 못하면 공유 실패 안내를 띄운다", async () => {
        mockPut.mockRejectedValue(new Error("network"));
        await openWebMenu();
        await selectMenuItem("폴더 공유");

        expect(
          await screen.findByText(
            "폴더를 공유하지 못했어요. 다시 시도해주세요.",
          ),
        ).toBeOnTheScreen();
      });

      test("공유는 켰는데 복사가 막히면 복사 실패 안내를 띄우고, 다시 시도는 요청 없이 복사한다", async () => {
        mockWrite.mockRejectedValue(new Error("NotAllowedError"));
        await openWebMenu();
        await selectMenuItem("폴더 공유");

        expect(
          await screen.findByText(
            "링크를 복사하지 못했어요. 다시 시도해주세요.",
          ),
        ).toBeOnTheScreen();
        mockPut.mockClear();
        await userEvent.setup().press(screen.getByText("다시 시도"));

        await waitFor(() =>
          expect(mockSetString).toHaveBeenCalledWith(SHARED_URL),
        );
        expect(mockPut).not.toHaveBeenCalled();
      });
    });

    describe("공유 끄기", () => {
      beforeEach(() => respondDetail("token-1"));

      test("확인 다이얼로그를 먼저 보여준다", async () => {
        await openMenu();
        await selectMenuItem("공유 끄기");

        expect(screen.getByText("폴더 공유를 끌까요?")).toBeOnTheScreen();
        expect(
          screen.getByText(
            "공유 링크로 더 이상 이 폴더를 볼 수 없어요. 이미 저장한 사람의 폴더는 그대로 남아있어요.",
          ),
        ).toBeOnTheScreen();
        expect(mockDelete).not.toHaveBeenCalled();
      });

      test("확인하면 공유를 끄고 안내를 띄운다", async () => {
        await openMenu();
        await selectMenuItem("공유 끄기");
        await userEvent.setup().press(screen.getByText("공유 끄기"));

        expect(await screen.findByText("폴더 공유를 껐어요")).toBeOnTheScreen();
        expect(mockDelete).toHaveBeenCalledWith("/folders/1/share");
      });

      test("취소하면 공유를 끄지 않는다", async () => {
        await openMenu();
        await selectMenuItem("공유 끄기");
        await userEvent.setup().press(screen.getByText("취소"));

        expect(screen.queryByText("폴더 공유를 끌까요?")).toBeNull();
        expect(mockDelete).not.toHaveBeenCalled();
      });

      test("끄지 못하면 실패 안내를 띄운다", async () => {
        mockDelete.mockRejectedValue(new Error("network"));
        await openMenu();
        await selectMenuItem("공유 끄기");
        await userEvent.setup().press(screen.getByText("공유 끄기"));

        expect(
          await screen.findByText(
            "폴더 공유를 끄지 못했어요. 다시 시도해주세요.",
          ),
        ).toBeOnTheScreen();
      });
    });
  });

  describe("로딩 중", () => {
    // 응답을 보류시켜 pending 상태를 관찰한다. 반환된 resolve 로 정리한다.
    const renderPending = async () => {
      let resolveGet: (value: unknown) => void = () => {};
      mockGet.mockReturnValue(
        new Promise((resolve) => {
          resolveGet = resolve;
        }),
      );
      await renderScreen();
      return () => resolveGet(folderResponse);
    };

    // 기본 폴더는 이름·순서가 고정이라 서버 응답을 기다릴 이유가 없다.
    test("기본 폴더 목록을 바로 보여준다", async () => {
      const settle = await renderPending();
      expect(screen.getByText("전체")).toBeOnTheScreen();
      expect(screen.getByText("미분류")).toBeOnTheScreen();
      expect(screen.getByText("즐겨찾기")).toBeOnTheScreen();
      expect(screen.getByText("최근 삭제된 링크")).toBeOnTheScreen();
      settle();
      await screen.findByText("디자인");
    });

    test("기본 폴더의 링크 개수는 스켈레톤으로 보여준다", async () => {
      const settle = await renderPending();
      expect(screen.getAllByTestId("folder-count-skeleton")).toHaveLength(
        SYSTEM_FOLDERS.length,
      );
      settle();
      await screen.findByText("디자인");
    });

    test("내 폴더 목록은 스켈레톤으로 보여준다", async () => {
      const settle = await renderPending();
      expect(screen.getByTestId("folder-list-skeleton")).toBeOnTheScreen();
      settle();
      await screen.findByText("디자인");
    });

    test("응답이 오면 스켈레톤 대신 실제 개수를 보여준다", async () => {
      await renderScreen();
      expect(await screen.findByText("370")).toBeOnTheScreen();
      expect(screen.queryByTestId("folder-count-skeleton")).toBeNull();
      expect(screen.queryByTestId("folder-list-skeleton")).toBeNull();
    });
  });

  test("조회 실패 시 에러 메시지와 다시 시도를 보여준다", async () => {
    mockGet.mockRejectedValue(new Error("network"));
    await renderScreen();
    expect(
      await screen.findByText("폴더를 불러오지 못했어요."),
    ).toBeOnTheScreen();
    expect(screen.getByText("다시 시도")).toBeOnTheScreen();
    // 실패는 화면 전체를 대체한다 — 기본 폴더도 남기지 않는다.
    expect(screen.queryByText("전체")).toBeNull();
  });

  test("다시 시도를 누르면 재조회해 폴더 목록을 보여준다", async () => {
    mockGet
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(folderResponse);
    await renderScreen();
    await fireEvent.press(await screen.findByText("다시 시도"));

    expect(await screen.findByText("디자인")).toBeOnTheScreen();
    expect(screen.getByText("전체")).toBeOnTheScreen();
  });
});

// 시안(header / scroll): 배경 있는 헤더는 스크롤 시 콘텐츠와 함께 밀려 올라간다 — 홈처럼 헤더를
// 콘텐츠 위에 얹어야 헤더가 올라간 자리에 빈 배경이 남지 않는다.
describe("ArchiveScreen 헤더 오버레이", () => {
  test("스크롤 본문은 헤더 높이(safe-area 47 + 바 60)에 상단 여백 20 을 더해 시작한다", async () => {
    await renderScreen();
    await screen.findByText("내 폴더");

    expect(screen.getByTestId("archive-scroll-content")).toHaveStyle({
      paddingTop: 127,
    });
  });

  test("스크롤 끝은 플로팅 탭바(safe-area 34 + 바 60) 위로 36 을 남긴다", async () => {
    await renderScreen();
    await screen.findByText("내 폴더");

    expect(screen.getByTestId("archive-scroll-content")).toHaveStyle({
      paddingBottom: 130,
    });
  });
});
