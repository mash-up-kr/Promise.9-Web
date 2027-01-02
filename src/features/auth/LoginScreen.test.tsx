// client.ts 는 import 시 EXPO_PUBLIC_API_BASE_URL 를 요구하므로 apiClient 만 mock 하고
// 나머지(에러 유틸·토큰 저장소·contracts)는 실제 구현을 쓴다.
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

import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { login as kakaoLogin } from "@react-native-seoul/kakao-login";
import {
  ApiError,
  apiClient,
  refreshAccessToken,
  setAccessToken,
  setTokenPersistence,
} from "@shared/api";
import { EXTENSION_LOGIN_MESSAGE_SOURCE } from "@shared/extension/extensionLogin.contracts";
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
import * as AppleAuthentication from "expo-apple-authentication";
import type { PropsWithChildren } from "react";
import { type Metrics, SafeAreaProvider } from "react-native-safe-area-context";

import { SnackbarProvider } from "@/components/ui/snackbar/SnackbarProvider";
import {
  consumeSharedFolderAutoSave,
  markSharedFolderAutoSave,
  requestSharedFolderAutoSave,
  resetSharedFolderAutoSaveForTest,
} from "@/lib/sharedFolderAutoSave";
import { AuthGateProvider } from "./AuthGateContext";
import { AUTH_ERROR_CODE } from "./auth.errors";
import { type AuthGateStatus, useAuthGate } from "./hooks/useAuthGate";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockParams = jest.fn<Record<string, string>, []>(() => ({}));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    back: mockBack,
    canGoBack: mockCanGoBack,
  }),
  useLocalSearchParams: () => mockParams(),
}));

import { LoginScreen } from "./LoginScreen";

const mockPost = apiClient.post as jest.Mock;
const mockSignIn = GoogleSignin.signIn as jest.Mock;
const mockKakaoLogin = kakaoLogin as jest.Mock;

const metrics: Metrics = {
  frame: { x: 0, y: 0, width: 375, height: 812 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

// 앱에선 루트 레이아웃이 저장소를 읽어 인증 상태를 내려준다 — 같은 경로로 로그인 결과가 반영되게 한다.
function AuthGateFromStorage({ children }: PropsWithChildren) {
  return <AuthGateProvider status={useAuthGate()}>{children}</AuthGateProvider>;
}

// 로그인 성공 뒤 리프레시 토큰이 저장돼야 인증 상태가 authenticated 로 바뀐다.
let storedRefreshToken: string | null = null;
const memoryPersistence = {
  getRefreshToken: async () => storedRefreshToken,
  setRefreshToken: async (token: string | null) => {
    storedRefreshToken = token;
  },
};

// status 를 주면 그 값에 고정된 컨텍스트로, 없으면 저장소를 읽는 컨텍스트로 그린다.
const renderScreen = async (status?: AuthGateStatus) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const tree = (fixedStatus?: AuthGateStatus) => (
    <QueryClientProvider client={queryClient}>
      <SafeAreaProvider initialMetrics={metrics}>
        <SnackbarProvider>
          {fixedStatus ? (
            <AuthGateProvider status={fixedStatus}>
              <LoginScreen />
            </AuthGateProvider>
          ) : (
            <AuthGateFromStorage>
              <LoginScreen />
            </AuthGateFromStorage>
          )}
        </SnackbarProvider>
      </SafeAreaProvider>
    </QueryClientProvider>
  );
  const result = await render(tree(status));
  return {
    ...result,
    rerenderWithStatus: (nextStatus: AuthGateStatus) =>
      result.rerender(tree(nextStatus)),
  };
};

const googleSuccess = (idToken: string | null = "mock-id-token") => ({
  type: "success",
  data: { idToken, user: {}, scopes: [] },
});

const apiError = (status: number, errorCode: number) =>
  new ApiError({
    status,
    data: {
      success: false,
      error: {
        code: status,
        errorCode,
        message: "실패",
        timestamp: "2026-08-01T00:00:00.000Z",
      },
    },
  } as unknown as AxiosResponse);

describe("LoginScreen", () => {
  const originalWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  beforeEach(() => {
    mockReplace.mockClear();
    mockParams.mockReturnValue({});
    mockPost.mockReset();
    mockSignIn.mockReset();
    mockKakaoLogin.mockReset();
    (AppleAuthentication.signInAsync as jest.Mock).mockReset();
    // useSocialAuth 의 구글 경로는 webClientId 가 있어야 진행된다.
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = "test-web-client-id";
    storedRefreshToken = null;
    setTokenPersistence(memoryPersistence);
  });

  afterEach(() => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = originalWebClientId;
    setTokenPersistence(null);
  });

  test("소셜 버튼 3개를 노출하고, iOS 에선 셋 다 활성화한다", async () => {
    await renderScreen();

    // 시안대로 3개 모두 노출한다.
    const google = screen.getByRole("button", { name: "Google로 계속하기" });
    const kakao = screen.getByRole("button", { name: "카카오로 계속하기" });
    const apple = screen.getByRole("button", { name: "Apple로 계속하기" });

    // 구글·카카오는 플랫폼 무관 활성. 애플은 iOS 만 지원 — 이 테스트 환경(Platform.OS==="ios")에선 활성.
    // (웹·안드로이드 비활성은 auth.constants.test.ts 가 검증한다.)
    expect(google.props.accessibilityState.disabled).toBe(false);
    expect(kakao.props.accessibilityState.disabled).toBe(false);
    expect(apple.props.accessibilityState.disabled).toBe(false);
  });

  test("카카오 로그인 성공 시 idToken 으로 서버 로그인하고 홈으로 이동한다", async () => {
    mockKakaoLogin.mockResolvedValue({
      idToken: "kakao-id-token",
      accessToken: "a",
      refreshToken: "r",
      accessTokenExpiresAt: new Date(),
      refreshTokenExpiresAt: new Date(),
      scopes: [],
    });
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "at", refreshToken: "rt", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "카카오로 계속하기" }),
    );

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/auth/social", {
        provider: "kakao",
        idToken: "kakao-id-token",
      }),
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });

  test("애플 로그인 성공 시 idToken 으로 서버 로그인하고 홈으로 이동한다", async () => {
    (AppleAuthentication.signInAsync as jest.Mock).mockResolvedValue({
      identityToken: "apple-id-token",
      user: "user-id",
      email: null,
      fullName: null,
      realUserStatus: 1,
      authorizationCode: "auth-code",
    });
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "at", refreshToken: "rt", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Apple로 계속하기" }),
    );

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/auth/social", {
        provider: "apple",
        idToken: "apple-id-token",
      }),
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });

  test("구글 로그인 성공 시 idToken 으로 서버 로그인하고 홈으로 이동한다", async () => {
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "at", refreshToken: "rt", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    await waitFor(() =>
      expect(mockPost).toHaveBeenCalledWith("/auth/social", {
        provider: "google",
        idToken: "mock-id-token",
      }),
    );
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });

  test("사용자가 로그인 창을 취소하면 아무 일도 일어나지 않는다", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSignIn.mockResolvedValue({ type: "cancelled", data: null });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(mockPost).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    // 취소는 실패가 아니다 — 개발 콘솔에도 에러로 남기지 않는다.
    expect(errorSpy).not.toHaveBeenCalledWith(
      "소셜 로그인 실패",
      expect.anything(),
    );
    errorSpy.mockRestore();
  });

  // 스낵바는 원인 불문 같은 문구라, 개발자가 실패 원인(미설정 env·팝업 차단·state 불일치 등)을
  // 알 수 있게 콘솔에 남겨야 한다.
  test("로그인이 실패하면 개발용으로 원인을 콘솔에 남긴다", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    // idToken 을 못 받아 getIdToken 이 throw 하는 경로(서버 호출 전 실패).
    mockSignIn.mockResolvedValue(googleSuccess(null));
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        "소셜 로그인 실패",
        "google",
        expect.any(Error),
      ),
    );
    expect(mockPost).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  test("idToken 을 못 받으면 실패 안내를 보여준다", async () => {
    mockSignIn.mockResolvedValue(googleSuccess(null));
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(
      await screen.findByText("로그인에 실패했어요. 다시 시도해주세요."),
    ).toBeOnTheScreen();
    expect(mockPost).not.toHaveBeenCalled();
  });

  test("서버 로그인이 실패하면(errorCode 950003) 안내를 보여주고 원인을 콘솔에 남긴다", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockRejectedValue(
      apiError(401, AUTH_ERROR_CODE.SOCIAL_TOKEN_VERIFICATION_FAILED),
    );
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(
      await screen.findByText("로그인에 실패했어요. 다시 시도해주세요."),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
    // 서버 검증 실패(mutate onError)도 원인 불문 같은 토스트라, 콘솔에 provider·원인을 남겨야 한다.
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        "소셜 로그인 실패",
        "google",
        expect.anything(),
      ),
    );
    errorSpy.mockRestore();
  });

  test("지원하지 않는 provider 면(errorCode 950004) 별도 안내를 보여준다", async () => {
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockRejectedValue(
      apiError(400, AUTH_ERROR_CODE.UNSUPPORTED_PROVIDER),
    );
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(
      await screen.findByText("아직 지원하지 않는 로그인 방식이에요."),
    ).toBeOnTheScreen();
  });

  // 서버는 같은 이메일을 provider 간에 합치지 않는다 — 어느 방식으로 가입했는지 사용자가 알아야 다시 시도할 수 있다.
  test("같은 이메일이 다른 provider 로 가입돼 있으면(errorCode 960002) 안내를 보여준다", async () => {
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockRejectedValue(
      apiError(409, AUTH_ERROR_CODE.EMAIL_ALREADY_REGISTERED),
    );
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    expect(
      await screen.findByText(
        "이미 다른 방식으로 가입된 이메일이에요. 처음 가입한 방식으로 로그인해주세요.",
      ),
    ).toBeOnTheScreen();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  test("로그인 진행 중에는 버튼이 비활성화된다", async () => {
    // 즉시 응답하지 않는 대기 상태를 흉내낸다 — 테스트 끝에서 반드시 resolve 해 열린 핸들을 남기지 않는다.
    let resolveSignIn!: (value: { type: string; data: null }) => void;
    mockSignIn.mockReturnValue(
      new Promise((resolve) => {
        resolveSignIn = resolve;
      }),
    );
    await renderScreen();

    // signIn 이 아직 pending 이라 onPress 의 Promise 도 끝나지 않는다 — act() 가 감싸는
    // fireEvent.press 를 await 하면 테스트가 함께 멈추므로, 여기서만 fire-and-forget 으로 누른다.
    fireEvent.press(screen.getByRole("button", { name: "Google로 계속하기" }));

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Google로 계속하기" }).props
          .accessibilityState.disabled,
      ).toBe(true),
    );

    // resolve 후 상태 업데이트(취소 처리 → pendingProvider 해제)가 끝날 때까지 기다려,
    // act() 밖에서 setState 가 실행된다는 경고와 잔여 프라미스가 다음 테스트로 새는 것을 막는다.
    resolveSignIn({ type: "cancelled", data: null });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Google로 계속하기" }).props
          .accessibilityState.disabled,
      ).toBe(false),
    );
  });

  test("next 가 create-link 이면 로그인 후 공유 URL 을 들고 저장 시트로 이동한다", async () => {
    mockParams.mockReturnValue({ next: "create-link", share: "6162" });
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/create-link",
        params: { share: "6162" },
      }),
    );
  });

  // 보호 라우트(Stack.Protected)는 인증 상태가 반영된 뒤에야 내비게이터에 생긴다 —
  // 토큰을 저장한 직후 바로 이동하면 아직 없는 라우트라 무시된다.
  test("로그인 성공 뒤 이동은 인증 상태가 반영된 다음에 한다", async () => {
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
      },
    });
    const { rerenderWithStatus } = await renderScreen("unauthenticated");

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );
    await waitFor(() => expect(mockPost).toHaveBeenCalled());
    await act(async () => {});
    expect(mockReplace).not.toHaveBeenCalled();

    await rerenderWithStatus("authenticated");
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });

  // 앱 안에서 로그인 안 된 채 저장 시트를 열었다가 보내진 경우 — 공유 URL 은 없다.
  test("next 가 create-link 이고 공유 URL 이 없으면 빈 저장 시트로 이동한다", async () => {
    mockParams.mockReturnValue({ next: "create-link" });
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/create-link"),
    );
  });

  test("next 가 모르는 값이면 홈으로 이동한다", async () => {
    mockParams.mockReturnValue({ next: "https://evil.com" });
    mockSignIn.mockResolvedValue(googleSuccess());
    mockPost.mockResolvedValue({
      data: {
        success: true,
        data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
      },
    });
    await renderScreen();

    await fireEvent.press(
      screen.getByRole("button", { name: "Google로 계속하기" }),
    );

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
  });

  describe("크롬 익스텐션 인계", () => {
    const originalExtensionId = process.env.EXPO_PUBLIC_EXTENSION_ID;
    const chromeGlobal = globalThis as { chrome?: unknown };
    const sendMessage = jest.fn();

    // 리프레시 토큰이 영속 저장돼 있는(로그인 이력이 있는) 상태를 흉내낸다.
    const loggedInPersistence = {
      getRefreshToken: async () => "web-rt",
      setRefreshToken: async () => {},
    };

    beforeEach(() => {
      process.env.EXPO_PUBLIC_EXTENSION_ID = "ext-id";
      chromeGlobal.chrome = { runtime: { sendMessage } };
      sendMessage.mockReset().mockResolvedValue({ ok: true });
      (refreshAccessToken as jest.Mock).mockReset().mockResolvedValue("web-at");
      mockSignIn.mockResolvedValue(googleSuccess());
      // /auth/social 과 /auth/extension-token 을 같은 mock 이 받는다 — URL 로 구분.
      mockPost.mockImplementation((url: string) =>
        url === "/auth/extension-token"
          ? Promise.resolve({
              data: {
                success: true,
                data: { accessToken: "ext-at", refreshToken: "ext-rt" },
              },
            })
          : Promise.resolve({
              data: {
                success: true,
                data: {
                  accessToken: "at",
                  refreshToken: "rt",
                  isNewUser: false,
                },
              },
            }),
      );
    });

    afterEach(() => {
      process.env.EXPO_PUBLIC_EXTENSION_ID = originalExtensionId;
      setTokenPersistence(null);
      setAccessToken(null);
      delete chromeGlobal.chrome;
      delete (globalThis as { close?: () => void }).close;
    });

    test("?return=extension 이면 로그인 후 익스텐션용 토큰쌍을 발급해 넘긴다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Google로 계속하기" }),
      );

      // 웹 로그인이 먼저다 — 그 세션의 액세스 토큰으로 익스텐션용 토큰쌍을 발급받는다.
      await waitFor(() =>
        expect(mockPost).toHaveBeenCalledWith("/auth/social", {
          provider: "google",
          idToken: "mock-id-token",
        }),
      );
      await waitFor(() =>
        expect(sendMessage).toHaveBeenCalledWith("ext-id", {
          source: EXTENSION_LOGIN_MESSAGE_SOURCE,
          accessToken: "ext-at",
          refreshToken: "ext-rt",
        }),
      );
      // 홈으로 가지 않고 연결 화면을 보여준다 — 연결이 끝나면 익스텐션이 이 탭을 닫는다.
      expect(
        await screen.findByText("확장 프로그램에 계정이 연결됐어요"),
      ).toBeOnTheScreen();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    test("이미 로그인돼 있으면 소셜 로그인 없이 바로 연결한다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      setTokenPersistence(loggedInPersistence);
      setAccessToken("web-at");
      await renderScreen();

      await waitFor(() =>
        expect(sendMessage).toHaveBeenCalledWith(
          "ext-id",
          expect.objectContaining({ accessToken: "ext-at" }),
        ),
      );
      expect(
        await screen.findByText("확장 프로그램에 계정이 연결됐어요"),
      ).toBeOnTheScreen();
      // 소셜 로그인 화면을 거치지 않는다.
      expect(
        screen.queryByRole("button", { name: "Google로 계속하기" }),
      ).toBeNull();
      expect(mockPost).not.toHaveBeenCalledWith(
        "/auth/social",
        expect.anything(),
      );
    });

    test("연결에 실패하면 다시 시도할 수 있다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      setTokenPersistence(loggedInPersistence);
      setAccessToken("web-at");
      sendMessage.mockRejectedValueOnce(new Error("no receiver"));
      await renderScreen();

      expect(
        await screen.findByText("연결에 실패했어요. 다시 시도해주세요."),
      ).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole("button", { name: "다시 시도" }));

      expect(
        await screen.findByText("확장 프로그램에 계정이 연결됐어요"),
      ).toBeOnTheScreen();
    });

    test("연결 완료 화면의 버튼으로 로그인 탭을 닫는다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      setTokenPersistence(loggedInPersistence);
      setAccessToken("web-at");
      // 이 탭은 익스텐션이 열었고 내비게이션 이력이 없어 window.close() 로 닫을 수 있다.
      const closeTab = jest.fn();
      (globalThis as { close?: () => void }).close = closeTab;
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: "원래 탭으로 돌아가기" }),
      );

      expect(closeTab).toHaveBeenCalled();
    });

    // 확장 ID 가 없거나 크롬이 아니면 인계가 성립하지 않는다 — 그때 연결 화면에 세우면
    // 로그인은 끝났는데 성공할 수 없는 '다시 시도' 만 남아 사용자가 갇힌다.
    test("연결할 수 없는 브라우저면 평범한 웹 로그인으로 진행한다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      delete chromeGlobal.chrome;
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Google로 계속하기" }),
      );

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
      expect(sendMessage).not.toHaveBeenCalled();
    });

    // 저장된 리프레시 토큰이 서버에서 폐기됐을 수 있다. 재시도는 영원히 같은 결과라
    // 소셜 로그인으로 되돌려야 한다.
    test("웹 세션이 만료됐으면 소셜 로그인으로 되돌린다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      setTokenPersistence(loggedInPersistence);
      setAccessToken(null);
      (refreshAccessToken as jest.Mock).mockRejectedValue(new Error("401"));
      await renderScreen();

      expect(
        await screen.findByRole("button", { name: "Google로 계속하기" }),
      ).toBeOnTheScreen();
      expect(sendMessage).not.toHaveBeenCalled();
    });

    test("연결에 실패하면 홈으로 나갈 수 있다", async () => {
      mockParams.mockReturnValue({ return: "extension" });
      setTokenPersistence(loggedInPersistence);
      setAccessToken("web-at");
      sendMessage.mockResolvedValue({ ok: false });
      await renderScreen();

      await fireEvent.press(
        await screen.findByRole("button", { name: "홈으로 가기" }),
      );

      expect(mockReplace).toHaveBeenCalledWith("/");
    });

    test("return 쿼리가 없으면 익스텐션에 아무것도 보내지 않는다", async () => {
      await renderScreen();

      await fireEvent.press(
        screen.getByRole("button", { name: "Google로 계속하기" }),
      );

      await waitFor(() => expect(mockPost).toHaveBeenCalled());
      expect(sendMessage).not.toHaveBeenCalled();
      expect(mockPost).not.toHaveBeenCalledWith("/auth/extension-token");
    });
  });

  test("이용약관·개인정보처리방침을 누르면 해당 문서 화면으로 이동한다", async () => {
    await renderScreen();
    const user = userEvent.setup();

    await user.press(screen.getByText("이용약관"));
    expect(mockPush).toHaveBeenCalledWith("/settings/terms");

    await user.press(screen.getByText("개인정보처리방침"));
    expect(mockPush).toHaveBeenCalledWith("/settings/privacy");
  });

  describe("공유 폴더에서 저장하려고 들어온 로그인", () => {
    const loginWithGoogle = async () => {
      mockSignIn.mockResolvedValue(googleSuccess());
      mockPost.mockResolvedValue({
        data: {
          success: true,
          data: { accessToken: "atk", refreshToken: "rtk", isNewUser: false },
        },
      });
      await renderScreen();
      // 로그인 중 버튼 스피너가 계속 돌아 userEvent 는 끝나지 않는다 — 위 로그인 테스트들처럼 fireEvent 로 누른다.
      await fireEvent.press(
        screen.getByRole("button", { name: "Google로 계속하기" }),
      );
    };

    const SAVE_AGAIN_MESSAGE =
      "로그인했어요. 폴더 저장하기를 눌러 저장해 주세요.";

    beforeEach(() => {
      mockBack.mockClear();
      mockCanGoBack.mockReturnValue(true);
      resetSharedFolderAutoSaveForTest();
    });

    test("로그인하면 들어온 공유 폴더로 돌아가고, 돌아간 화면이 한 번만 저장하게 표시한다", async () => {
      requestSharedFolderAutoSave("abc_-1");
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc_-1" });

      await loginWithGoogle();

      await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
      expect(mockReplace).not.toHaveBeenCalled();
      expect(consumeSharedFolderAutoSave("abc_-1")).toBe(true);
      expect(consumeSharedFolderAutoSave("abc_-1")).toBe(false);
    });

    test("돌아갈 화면이 없으면 로그인 뒤 공유 폴더를 연다", async () => {
      requestSharedFolderAutoSave("abc");
      mockCanGoBack.mockReturnValue(false);
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });

      await loginWithGoogle();

      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/shared/[token]",
          params: { token: "abc" },
        }),
      );
      expect(consumeSharedFolderAutoSave("abc")).toBe(true);
    });

    test("저장을 누르지 않고 로그인 주소로만 들어오면 공유 폴더로 가되 저장하지 않는다", async () => {
      mockCanGoBack.mockReturnValue(false);
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });

      await loginWithGoogle();

      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/shared/[token]",
          params: { token: "abc" },
        }),
      );
      expect(consumeSharedFolderAutoSave("abc")).toBe(false);
      expect(await screen.findByText(SAVE_AGAIN_MESSAGE)).toBeOnTheScreen();
    });

    test("저장을 누르고 들어왔으면 다시 누르라는 안내를 띄우지 않는다", async () => {
      requestSharedFolderAutoSave("abc");
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });

      await loginWithGoogle();

      await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(SAVE_AGAIN_MESSAGE)).toBeNull();
    });

    test("공유 폴더 밖에서 로그인하면 남아 있던 저장 요청을 지운다", async () => {
      requestSharedFolderAutoSave("abc");
      mockParams.mockReturnValue({});

      await loginWithGoogle();

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
      markSharedFolderAutoSave("abc");
      expect(consumeSharedFolderAutoSave("abc")).toBe(false);
    });

    test("토큰이 형식에 맞지 않으면 저장 표시 없이 홈으로 간다", async () => {
      mockParams.mockReturnValue({
        next: "shared-folder",
        token: "../settings",
      });

      await loginWithGoogle();

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
      expect(consumeSharedFolderAutoSave("../settings")).toBe(false);
    });

    test("좌상단 닫기로 저장하지 않고 공유 폴더로 돌아간다", async () => {
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });
      await renderScreen("unauthenticated");

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "닫기" }));

      expect(mockBack).toHaveBeenCalledTimes(1);
      expect(consumeSharedFolderAutoSave("abc")).toBe(false);
    });

    test("닫으면 저장 요청도 지운다", async () => {
      requestSharedFolderAutoSave("abc");
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });
      await renderScreen("unauthenticated");

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "닫기" }));

      markSharedFolderAutoSave("abc");
      expect(consumeSharedFolderAutoSave("abc")).toBe(false);
    });

    test("돌아갈 화면이 없으면 닫기가 공유 폴더를 연다", async () => {
      mockCanGoBack.mockReturnValue(false);
      mockParams.mockReturnValue({ next: "shared-folder", token: "abc" });
      await renderScreen("unauthenticated");

      await userEvent
        .setup()
        .press(screen.getByRole("button", { name: "닫기" }));

      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/shared/[token]",
        params: { token: "abc" },
      });
    });

    test("공유 폴더에서 오지 않았으면 닫기가 없다", async () => {
      await renderScreen("unauthenticated");

      expect(screen.queryByRole("button", { name: "닫기" })).toBeNull();
    });
  });
});
