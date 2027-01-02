const mockOpenUrlInPlace = jest.fn();
jest.mock("@/utils/openUrlInPlace", () => ({
  openUrlInPlace: (...args: unknown[]) => mockOpenUrlInPlace(...args),
}));
// 인앱 브라우저 분기는 웹에서만 탄다 — 웹으로 갈아끼운 뒤 LoginScreen 을 불러온다.
jest.mock("@/constants/platform.constants", () => ({
  isShareExtension: jest.requireActual("@/constants/platform.constants")
    .isShareExtension,
  isIOS: false,
  isAndroid: false,
  isWeb: true,
  isServer: false,
}));

jest.mock("@shared/api", () => {
  const errors = jest.requireActual("@shared/api/errors");
  const token = jest.requireActual("@shared/api/token");
  const contracts = jest.requireActual("@shared/api/auth.contracts");
  return {
    apiClient: { get: jest.fn(), post: jest.fn() },
    ...errors,
    ...token,
    ...contracts,
  };
});

const mockTrackEvent = jest.fn((_input: unknown) => true);
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: mockTrackEvent }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    replace: mockReplace,
    push: jest.fn(),
    back: mockBack,
    canGoBack: mockCanGoBack,
  }),
  useLocalSearchParams: () => mockParams,
}));

const mockGetIdToken = jest.fn();
jest.mock("./hooks/useSocialAuth", () => ({
  useSocialAuth: () => ({ getIdToken: mockGetIdToken }),
}));

const mockCopy = jest.fn();
jest.mock("@/utils/share", () => ({
  ...jest.requireActual("@/utils/share"),
  copyToClipboard: (...args: unknown[]) => mockCopy(...args),
}));

import {
  APP_STORE_URL,
  PLAY_STORE_URL,
} from "@shared/app-install/appInstall.constants";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, userEvent } from "@testing-library/react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import {
  consumeSharedFolderAutoSave,
  markSharedFolderAutoSave,
  requestSharedFolderAutoSave,
} from "@/lib/sharedFolderAutoSave";

import { AuthGateProvider } from "./AuthGateContext";
import { LoginScreen } from "./LoginScreen";

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const KAKAO_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.8.0";
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.0";
const KAKAO_DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36 KAKAOTALK 4.2.0";
const LOGIN_URL = "https://link-ding-dong.com/login";
const PLAY_FALLBACK = `S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)}`;
const SHARED_FOLDER_PARAMS = { next: "shared-folder", token: "abc" };

const TITLE = "링띵동 앱에서 열기";

const setUserAgent = (userAgent: string) =>
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

const renderScreen = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>
          <AuthGateProvider status="unauthenticated">
            <LoginScreen />
          </AuthGateProvider>
        </SnackbarProvider>
      </SafeAreaProvider>
    </QueryClientProvider>,
  );

describe("LoginScreen · 인앱 브라우저", () => {
  const originalUserAgent = globalThis.navigator.userAgent;
  const originalLocation = globalThis.location;

  beforeEach(() => {
    mockParams = {};
    mockOpenUrlInPlace.mockClear();
    mockTrackEvent.mockClear();
    mockBack.mockClear();
    mockReplace.mockClear();
    mockCanGoBack.mockReturnValue(true);
    mockGetIdToken.mockReset().mockReturnValue(new Promise(() => {}));
    mockCopy.mockReset().mockResolvedValue(true);
    Object.defineProperty(globalThis, "location", {
      value: { href: LOGIN_URL },
      configurable: true,
    });
  });

  afterEach(() => {
    setUserAgent(originalUserAgent);
    Object.defineProperty(globalThis, "location", {
      value: originalLocation,
      configurable: true,
    });
  });

  describe("모바일 카카오톡·인스타그램: 로그인 대신 앱 열기 화면", () => {
    test("iOS 는 소셜 로그인 없이 [앱 열기]·[App Store에서 받기]만 둔다", async () => {
      setUserAgent(KAKAO_IOS);
      await renderScreen();

      expect(screen.getByText(TITLE)).toBeOnTheScreen();
      expect(
        screen.getByText("로그인과 링크 저장은 앱에서 할 수 있어요."),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "카카오로 계속하기" }),
      ).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Google로 계속하기" }),
      ).toBeNull();
      expect(screen.queryByRole("button", { name: "닫기" })).toBeNull();
      expect(mockOpenUrlInPlace).not.toHaveBeenCalled();
    });

    test("iOS [앱 열기]는 앱 스킴으로 앱 첫 화면을 열고, 탭을 집계한다", async () => {
      setUserAgent(KAKAO_IOS);
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "앱 열기" }));

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith("promise9web://");
      expect(mockTrackEvent).toHaveBeenCalledWith({
        event_name: "component_clicked",
        custom_data: expect.objectContaining({
          label: "in_app_open_app.open_app",
          in_app: "kakaotalk",
          from_shared_folder: false,
        }),
      });
    });

    test("iOS [App Store에서 받기]는 App Store 로 간다", async () => {
      setUserAgent(KAKAO_IOS);
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "App Store에서 받기" }));

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith(APP_STORE_URL);
      expect(mockTrackEvent).toHaveBeenCalledWith({
        event_name: "component_clicked",
        custom_data: expect.objectContaining({
          label: "in_app_open_app.open_store",
          in_app: "kakaotalk",
        }),
      });
    });

    test("안드로이드 [앱 열기]는 앱이 없으면 Google Play 로 이어지는 intent 주소로 연다", async () => {
      setUserAgent(INSTAGRAM_ANDROID);
      await renderScreen();
      const user = userEvent.setup();

      await user.press(screen.getByRole("button", { name: "앱 열기" }));
      expect(mockOpenUrlInPlace).toHaveBeenLastCalledWith(
        `intent://#Intent;scheme=promise9web;package=com.mashup.promise9;${PLAY_FALLBACK};end`,
      );

      await user.press(
        screen.getByRole("button", { name: "Google Play에서 받기" }),
      );
      expect(mockOpenUrlInPlace).toHaveBeenLastCalledWith(PLAY_STORE_URL);
    });

    test("공유 폴더에서 왔으면 [앱 열기]가 앱의 같은 공유 폴더를 연다", async () => {
      mockParams = SHARED_FOLDER_PARAMS;
      setUserAgent(KAKAO_IOS);
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "앱 열기" }));

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith(
        "promise9web://shared/abc",
      );
      expect(mockTrackEvent).toHaveBeenCalledWith({
        event_name: "component_clicked",
        custom_data: expect.objectContaining({ from_shared_folder: true }),
      });
    });

    test("안드로이드에서 공유 폴더에서 왔으면 intent 주소에 같은 경로를 싣는다", async () => {
      mockParams = SHARED_FOLDER_PARAMS;
      setUserAgent(INSTAGRAM_ANDROID);
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "앱 열기" }));

      expect(mockOpenUrlInPlace).toHaveBeenCalledWith(
        `intent://shared/abc#Intent;scheme=promise9web;package=com.mashup.promise9;${PLAY_FALLBACK};end`,
      );
    });

    test("공유 폴더에서 왔을 때만 [닫기]를 두고, 누르면 저장하지 않고 공유 폴더로 돌아간다", async () => {
      mockParams = SHARED_FOLDER_PARAMS;
      setUserAgent(KAKAO_IOS);
      requestSharedFolderAutoSave("abc");
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "닫기" }));

      expect(mockBack).toHaveBeenCalled();
      markSharedFolderAutoSave("abc");
      expect(consumeSharedFolderAutoSave("abc")).toBe(false);
    });
  });

  // 공유 폴더의 뒤로 가기·[홈으로 이동]은 히스토리를 교체해 이 화면으로 온다.
  test("돌아갈 히스토리가 없으면 [닫기]는 그 공유 폴더를 다시 연다", async () => {
    mockParams = SHARED_FOLDER_PARAMS;
    mockCanGoBack.mockReturnValue(false);
    setUserAgent(KAKAO_IOS);
    await renderScreen();

    await userEvent.setup().press(screen.getByRole("button", { name: "닫기" }));

    expect(mockBack).not.toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/shared/[token]",
      params: { token: "abc" },
    });
  });

  describe("OS 를 알 수 없는 인앱(카카오톡 PC 등): 기존 로그인 화면", () => {
    test("로그인 화면을 그대로 두고, [Google로 계속하기]만 안내 시트로 막는다", async () => {
      setUserAgent(KAKAO_DESKTOP);
      await renderScreen();
      const user = userEvent.setup();

      expect(screen.queryByText(TITLE)).toBeNull();
      await user.press(
        screen.getByRole("button", { name: "Google로 계속하기" }),
      );

      expect(mockGetIdToken).not.toHaveBeenCalled();
      expect(
        screen.getByText("다른 브라우저에서 로그인해 주세요"),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("button", { name: "다른 브라우저로 열기" }),
      ).toBeNull();
      await user.press(screen.getByRole("button", { name: "링크 복사" }));

      expect(mockCopy).toHaveBeenCalledWith(LOGIN_URL);
      expect(await screen.findByText("링크를 복사했어요")).toBeOnTheScreen();
    });

    test("카카오 로그인은 그대로 진행한다", async () => {
      setUserAgent(KAKAO_DESKTOP);
      await renderScreen();

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "카카오로 계속하기" }));

      expect(mockGetIdToken).toHaveBeenCalledWith("kakao");
    });
  });
});
