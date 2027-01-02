// 트리거 방식이 플랫폼마다 다르다(웹=hover 후 "..." 클릭 · 모바일=롱프레스).
// jest 는 항상 네이티브로 도는 환경이라 플랫폼 판별을 갈아끼워 양쪽을 다 검증한다.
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

// client.ts 는 import 시 EXPO_PUBLIC_API_BASE_URL 를 요구하므로 apiClient 만 mock 한다.
jest.mock("@shared/api", () => ({ apiClient: { get: jest.fn() } }));

import { apiClient } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from "@testing-library/react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import type { ArchiveFolder } from "../archive.types";
import { FolderContextMenu } from "./FolderContextMenu";

const folder: ArchiveFolder = {
  id: "1",
  name: "디자인",
  count: 5,
  tone: "blue",
};

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const mockGet = apiClient.get as jest.Mock;

const folderDetail = (shareToken: string | null) => ({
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
});

const renderMenu = (
  props?: Partial<React.ComponentProps<typeof FolderContextMenu>>,
) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          // gcTime 기본값(5분) 타이머가 남으면 jest worker 가 바로 종료되지 않는다.
          defaultOptions: { queries: { retry: false, gcTime: 0 } },
        })
      }
    >
      <SafeAreaProvider initialMetrics={metrics}>
        <FolderContextMenu
          folder={folder}
          onOpenFolder={() => {}}
          onEdit={() => {}}
          onShare={() => {}}
          onStopSharing={() => {}}
          onDelete={() => {}}
          {...props}
        />
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

// 팝오버는 iOS(테스트 환경 Platform.OS)에서 Modal 이 사라진 뒤에야 고른 동작을 실행한다.
// RNTL 은 네이티브 dismiss 를 흉내내지 않고 닫힌 Modal 은 트리에서 사라지므로,
// 누르기 전에 onDismiss 를 붙잡아 두었다가 직접 호출한다.
const captureDismiss = (): (() => void) =>
  screen.getByTestId("popover-overlay").props.onDismiss;

describe("FolderContextMenu", () => {
  beforeEach(() => {
    mockPlatform.isWeb = false;
    mockGet.mockReset().mockResolvedValue(folderDetail(null));
  });

  test("기본은 폴더 행만 보이고 메뉴는 닫혀 있다", async () => {
    await renderMenu();

    expect(screen.getByText("디자인")).toBeOnTheScreen();
    expect(screen.queryByText("폴더 편집")).toBeNull();
  });

  test("길게 누르면 편집·삭제 메뉴가 열린다", async () => {
    await renderMenu();
    await fireEvent(screen.getByLabelText("디자인"), "longPress");

    expect(screen.getByText("폴더 편집")).toBeOnTheScreen();
    expect(screen.getByText("삭제")).toBeOnTheScreen();
  });

  // iOS 는 메뉴 Modal 이 사라지는 도중에 다른 Modal 을 띄우면 그게 나타나지 않는다.
  test.each([
    ["폴더 편집", "onEdit"],
    ["삭제", "onDelete"],
  ] as const)("%s 는 메뉴가 닫힌 뒤에 실행한다", async (label, prop) => {
    const handler = jest.fn();
    await renderMenu({ [prop]: handler });
    await fireEvent(screen.getByLabelText("디자인"), "longPress");
    const dismiss = captureDismiss();
    await fireEvent.press(screen.getByText(label));

    expect(handler).not.toHaveBeenCalled();
    await act(async () => dismiss());
    expect(handler).toHaveBeenCalledTimes(1);
  });

  // 공유 여부는 목록에 없어 메뉴를 열 때 상세로 확인한다. 응답 전엔 공유 전 메뉴로 보여준다.
  test("상세 응답 전에는 공유 끄기 없이 폴더 공유를 보여준다", async () => {
    mockGet.mockReturnValue(new Promise(() => {}));
    await renderMenu();
    await fireEvent(screen.getByLabelText("디자인"), "longPress");

    expect(mockGet).toHaveBeenCalledWith("/folders/1", expect.anything());
    expect(screen.getByText("폴더 공유")).toBeOnTheScreen();
    expect(screen.queryByText("공유 끄기")).toBeNull();
  });

  test("공유 중인 폴더는 공유 끄기를 함께 보여준다", async () => {
    mockGet.mockResolvedValue(folderDetail("token-1"));
    await renderMenu();
    await fireEvent(screen.getByLabelText("디자인"), "longPress");

    expect(await screen.findByText("공유 끄기")).toBeOnTheScreen();
    expect(screen.getByText("폴더 편집")).toBeOnTheScreen();
    expect(screen.getByText("폴더 공유")).toBeOnTheScreen();
    expect(screen.getByText("삭제")).toBeOnTheScreen();
  });

  test("폴더 공유는 메뉴가 닫힌 뒤 지금 공유 토큰과 함께 실행한다", async () => {
    mockGet.mockResolvedValue(folderDetail("token-1"));
    const onShare = jest.fn();
    await renderMenu({ onShare });
    await fireEvent(screen.getByLabelText("디자인"), "longPress");
    await screen.findByText("공유 끄기");
    const dismiss = captureDismiss();
    await userEvent.setup().press(screen.getByText("폴더 공유"));

    expect(onShare).not.toHaveBeenCalled();
    await act(async () => dismiss());
    expect(onShare).toHaveBeenCalledWith("token-1");
  });

  test("공유 전 폴더의 폴더 공유는 토큰 없이 실행한다", async () => {
    const onShare = jest.fn();
    await renderMenu({ onShare });
    await fireEvent(screen.getByLabelText("디자인"), "longPress");
    const dismiss = captureDismiss();
    await userEvent.setup().press(screen.getByText("폴더 공유"));
    await act(async () => dismiss());

    expect(onShare).toHaveBeenCalledWith(null);
  });

  test("공유 끄기는 메뉴가 닫힌 뒤에 실행한다", async () => {
    mockGet.mockResolvedValue(folderDetail("token-1"));
    const onStopSharing = jest.fn();
    await renderMenu({ onStopSharing });
    await fireEvent(screen.getByLabelText("디자인"), "longPress");
    const dismiss = captureDismiss();
    await userEvent.setup().press(await screen.findByText("공유 끄기"));

    expect(onStopSharing).not.toHaveBeenCalled();
    await act(async () => dismiss());
    expect(onStopSharing).toHaveBeenCalledTimes(1);
  });

  test("탭하면 메뉴 대신 폴더를 연다", async () => {
    const onOpenFolder = jest.fn();
    await renderMenu({ onOpenFolder });
    await fireEvent.press(screen.getByLabelText("디자인"));

    expect(onOpenFolder).toHaveBeenCalled();
    expect(screen.queryByText("폴더 편집")).toBeNull();
  });
});

// 웹: 폴더 항목 hover 시 "..." 버튼 노출 → 클릭하면 메뉴 표시 (Figma archive / context-menu).
describe("FolderContextMenu (웹)", () => {
  beforeEach(() => {
    mockPlatform.isWeb = true;
    mockGet.mockReset().mockResolvedValue(folderDetail(null));
  });

  // 키보드로 옮겨 갈 수 있게 보이지 않을 때도 DOM 에 둔다.
  test("더보기 버튼은 평소 감춰 두고 hover·키보드 포커스에서 드러낸다", async () => {
    await renderMenu();
    const { className } = screen.getByLabelText("폴더 메뉴 열기").props;

    expect(className).toContain("opacity-0");
    expect(className).toContain("group-hover:opacity-100");
    expect(className).toContain("group-has-[:focus-visible]:opacity-100");
  });

  test("더보기 버튼을 누르면 메뉴가 열린다", async () => {
    await renderMenu();
    await fireEvent.press(screen.getByLabelText("폴더 메뉴 열기"));

    expect(screen.getByText("폴더 편집")).toBeOnTheScreen();
    expect(screen.getByText("폴더 공유")).toBeOnTheScreen();
    expect(screen.getByText("삭제")).toBeOnTheScreen();
  });

  test("길게 눌러도 메뉴가 열리지 않는다", async () => {
    await renderMenu();
    await fireEvent(screen.getByLabelText("디자인"), "longPress");

    expect(screen.queryByText("폴더 편집")).toBeNull();
  });
});
