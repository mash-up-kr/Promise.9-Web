// 로그인 화면 → 공유 폴더 화면으로 이어지는 비로그인 저장 흐름(정책 2-②·5-④)을 두 화면을 차례로 그려 고정한다.
jest.mock("@shared/api", () => {
  const errors = jest.requireActual("@shared/api/errors");
  const token = jest.requireActual("@shared/api/token");
  const contracts = jest.requireActual("@shared/api/auth.contracts");
  return {
    apiClient: { get: jest.fn(), post: jest.fn() },
    refreshAccessToken: jest.fn(),
    ...errors,
    ...token,
    ...contracts,
  };
});

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  push: jest.fn(),
  replace: jest.fn(),
};
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  Stack: {
    Screen: ({ options }: { options?: { header?: () => unknown } }) =>
      options?.header?.() ?? null,
  },
  useFocusEffect: (effect: () => void) =>
    require("react").useEffect(effect, [effect]),
  useIsFocused: () => true,
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
}));

import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { apiClient, setTokenPersistence } from "@shared/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import type { PropsWithChildren, ReactNode } from "react";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";
import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import { AuthGateProvider } from "@/features/auth/AuthGateContext";
import { useAuthGate } from "@/features/auth/hooks/useAuthGate";
import { LoginScreen } from "@/features/auth/LoginScreen";
import { requestSharedFolderAutoSave } from "@/lib/sharedFolderAutoSave";

import { SharedFolderScreen } from "./SharedFolderScreen";

const mockGet = apiClient.get as jest.Mock;
const mockPost = apiClient.post as jest.Mock;

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// 두 화면을 차례로 그려 전체 실행(병렬 부하)에선 기본 1초를 넘길 때가 있다.
const FLOW_TIMEOUT = 5000;

let storedRefreshToken: string | null = null;

function AuthGateFromStorage({ children }: PropsWithChildren) {
  return <AuthGateProvider status={useAuthGate()}>{children}</AuthGateProvider>;
}

const renderWithProviders = (ui: ReactNode) =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>{ui}</SnackbarProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

const sharedFolderPage = {
  data: {
    success: true,
    data: {
      folderName: "개발 블로그",
      color: "#61a8ef",
      sharedAt: "2026-11-09T12:34:56.000Z",
      links: [
        {
          linkId: 11,
          url: "https://example.com/post",
          title: "피그마 파일 PSD로 변환하는 방법",
          source: "example.com",
          thumbnailUrl: null,
          savedAt: "2026-11-01T00:00:00.000Z",
        },
      ],
      pagination: { nextCursor: null, hasNext: false, limit: 30 },
    },
  },
};

const saveStatus = {
  data: {
    success: true,
    data: {
      isOwner: false,
      folderId: null,
      savedFolderId: null,
      linkCount: 1,
      duplicateLinkCount: 0,
      folderLimitReached: false,
    },
  },
};

describe("비로그인 공유 폴더 저장 흐름", () => {
  const originalWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = "test-web-client-id";
    storedRefreshToken = null;
    setTokenPersistence({
      getRefreshToken: async () => storedRefreshToken,
      setRefreshToken: async (token: string | null) => {
        storedRefreshToken = token;
      },
    });
    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: "success",
      data: { idToken: "id-token", user: {}, scopes: [] },
    });
    mockGet.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith("/save-status") ? saveStatus : sharedFolderPage,
      ),
    );
    mockPost.mockImplementation((url: string) =>
      Promise.resolve(
        url === "/auth/social"
          ? {
              data: {
                success: true,
                data: {
                  accessToken: "at",
                  refreshToken: "rt",
                  isNewUser: false,
                },
              },
            }
          : {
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
                },
              },
            },
      ),
    );
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = originalWebClientId;
    setTokenPersistence(null);
  });

  test("저장을 누르고 로그인하면 공유 폴더로 돌아가 한 번만 저장하고, 다시 들어와도 또 저장하지 않는다", async () => {
    // 비로그인 화면의 [폴더 저장하기]가 남기는 요청 — 버튼 동작은 SharedFolderScreen.test 가 본다.
    // 세 화면을 한 테스트에 그리면 RNTL 렌더 트리가 비어 버려 여기서는 직접 남긴다.
    requestSharedFolderAutoSave("share-token");

    mockParams = { next: "shared-folder", token: "share-token" };
    const login = await renderWithProviders(
      <AuthGateFromStorage>
        <LoginScreen />
      </AuthGateFromStorage>,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1), {
      timeout: FLOW_TIMEOUT,
    });
    await login.unmount();

    mockParams = { token: "share-token" };
    const shared = await renderWithProviders(<SharedFolderScreen isSignedIn />);
    await waitFor(
      () =>
        expect(mockPost).toHaveBeenCalledWith(
          "/shared-folders/share-token/save",
          { duplicateLinks: "skip" },
        ),
      { timeout: FLOW_TIMEOUT },
    );
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: "/archive/[id]",
      params: { id: "123" },
    });
    await shared.unmount();

    await renderWithProviders(<SharedFolderScreen isSignedIn />);
    await screen.findByText("피그마 파일 PSD로 변환하는 방법", undefined, {
      timeout: FLOW_TIMEOUT,
    });
    await act(async () => {});
    const saveCalls = mockPost.mock.calls.filter(([url]) =>
      String(url).endsWith("/save"),
    );
    expect(saveCalls).toHaveLength(1);
  });
});
