const mockOpenUrlInPlace = jest.fn();
jest.mock("@/utils/openUrlInPlace", () => ({
  openUrlInPlace: (...args: unknown[]) => mockOpenUrlInPlace(...args),
}));
// 인앱 브라우저 안내는 웹에서만 뜬다 — 웹으로 갈아끼운 뒤 LoginScreen 을 불러온다.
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

jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, userEvent } from "@testing-library/react-native";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";

import { AuthGateProvider } from "./AuthGateContext";
import { LoginScreen } from "./LoginScreen";

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

const KAKAO_ANDROID =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 KAKAOTALK 10.8.0";
const KAKAO_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 KAKAOTALK 10.8.0";
const LOGIN_URL =
  "https://link-ding-dong.com/login?next=shared-folder&token=abc";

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

  test("카카오톡 안에서 [Google로 계속하기]를 누르면 구글 로그인 대신 안내 시트를 띄운다", async () => {
    setUserAgent(KAKAO_IOS);
    await renderScreen();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Google로 계속하기" }));

    expect(mockGetIdToken).not.toHaveBeenCalled();
    expect(
      screen.getByText("다른 브라우저에서 로그인해 주세요"),
    ).toBeOnTheScreen();
  });

  test("iOS 는 다른 브라우저로 열기 없이 [링크 복사]로 지금 주소를 복사한다", async () => {
    setUserAgent(KAKAO_IOS);
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Google로 계속하기" }));
    expect(
      screen.queryByRole("button", { name: "다른 브라우저로 열기" }),
    ).toBeNull();
    await user.press(screen.getByRole("button", { name: "링크 복사" }));

    expect(mockCopy).toHaveBeenCalledWith(LOGIN_URL);
    expect(await screen.findByText("링크를 복사했어요")).toBeOnTheScreen();
  });

  test("안드로이드는 [다른 브라우저로 열기]로 같은 주소를 크롬으로 연다", async () => {
    setUserAgent(KAKAO_ANDROID);
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByRole("button", { name: "Google로 계속하기" }));
    await user.press(
      screen.getByRole("button", { name: "다른 브라우저로 열기" }),
    );

    expect(mockOpenUrlInPlace).toHaveBeenCalledWith(
      "intent://link-ding-dong.com/login?next=shared-folder&token=abc#Intent;scheme=https;package=com.android.chrome;end",
    );
  });

  test("카카오 로그인은 인앱 브라우저에서도 그대로 진행한다", async () => {
    setUserAgent(KAKAO_IOS);
    await renderScreen();

    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "카카오로 계속하기" }));

    expect(mockGetIdToken).toHaveBeenCalledWith("kakao");
    expect(screen.queryByText("다른 브라우저에서 로그인해 주세요")).toBeNull();
  });
});
