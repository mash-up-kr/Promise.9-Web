import { setTokenPersistence } from "@shared/api";
import { QueryClientProvider } from "@tanstack/react-query";
import { DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import type { ReactNode } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AnalyticsProvider } from "@/components/analytics/AnalyticsProvider";
import { HeaderScrollProvider } from "@/components/ui/header/HeaderScrollProvider";
import {
  SnackbarProvider,
  SnackbarScreen,
} from "@/components/ui/snackbar/SnackbarProvider";
import { CONTENT_MAX_WIDTH } from "@/constants/layout.constants";
import { isWeb } from "@/constants/platform.constants";
import { AppNoticeGate } from "@/features/app-notice/AppNoticeGate";
import { AuthGateProvider } from "@/features/auth/AuthGateContext";
import {
  type AuthGateStatus,
  useAuthGate,
} from "@/features/auth/hooks/useAuthGate";
import { useResetOnSignOut } from "@/features/auth/hooks/useResetOnSignOut";
import { SplashOverlay } from "@/features/splash/components/SplashOverlay";
import { useAppFonts } from "@/features/splash/hooks/useAppFonts";
import { useSplashPhase } from "@/features/splash/hooks/useSplashPhase";
import {
  TutorialOverlay,
  useIsRootSpotlightVisible,
} from "@/features/tutorial/components/TutorialOverlay";
import { setupFocusManager } from "@/lib/focus-manager";
import {
  setupNotifications,
  useNotificationResponseNavigation,
  usePushTokenSync,
} from "@/lib/notifications";
import { setupOnlineManager } from "@/lib/online-manager";
import { queryClient } from "@/lib/queryClient";
import { tokenPersistence } from "@/lib/tokenStorage";
import "@/global.css";

SplashScreen.preventAutoHideAsync();
// Android 는 기본 0.4초 동안 겹쳐 사라져 정지 캐릭터가 움직이는 캐릭터 위에 비친다 — 같은 화면이라 바로 걷는다.
SplashScreen.setOptions({ duration: 0 });

// 리프레시 토큰 영속 저장소 주입 — @/lib/tokenStorage 는 플랫폼별로 갈린다
// (네이티브: expo-secure-store · 웹: tokenStorage.web.ts, localStorage).
setTokenPersistence(tokenPersistence);
setupOnlineManager();
setupFocusManager();
setupNotifications();

const transparentBackgroundTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: "transparent" },
};

// 오버레이 라우트(create-link · create-folder · edit-folder · move-links · app-install · notification-prompt · share-guide · shared-folder-saved) 공통 옵션 —
// 전 OS 투명 모달로 연다. 그 위에 무엇을 그릴지는 화면이 정한다: create-link·move-links·app-install·notification-prompt·share-guide 는
// gorhom 바텀시트(backdrop·그래버·detent·키보드까지 그린다), 폴더 생성·편집은 화면 중앙 카드.
const sheetScreenOptions = {
  presentation: "transparentModal" as const,
  headerShown: false,
  animation: "none" as const,
  contentStyle: { backgroundColor: "transparent" },
};

// 스낵바가 맨 위 화면의 탭 바 · 하단 버튼을 피하고, 투명 모달이 열린 동안에는 그 안에 뜨게 화면마다 알린다.
function renderScreenLayout({
  children,
  options,
}: {
  children: ReactNode;
  options: { presentation?: string };
}) {
  return (
    <SnackbarScreen isModal={options.presentation === "transparentModal"}>
      {children}
    </SnackbarScreen>
  );
}

// 떠 있던 스낵바도 닫아야 해 SnackbarProvider 안에서 부른다.
function ResetOnSignOut({ status }: { status: AuthGateStatus }) {
  useResetOnSignOut(status);
  return null;
}

export default function RootLayout() {
  const isFontsReady = useAppFonts();

  // 초기화(폰트 + 인증 상태 확인)가 끝날 때까지 스플래시를 유지하고 내비게이터도 띄우지 않는다 —
  // 확인 중에 띄우면 보호 라우트가 빠진 채 로그인이 첫 화면으로 잡혀 인증 뒤에도 거기 머문다.
  // 홈/로그인 분기는 아래 Stack.Protected 가 한다.
  // 웹은 스플래시를 노출하지 않는다(웹 관례상 인위적 대기 없이 다크 배경만) —
  // 실제 초기화가 짧아 최소 노출을 빼면 마스코트가 깜빡이는 플리커만 남는다.
  const isSplashEnabled = !isWeb;
  const authStatus = useAuthGate();
  const isTutorialHomeStep = useIsRootSpotlightVisible();
  // 아래 Stack 이 뜬 뒤에만 이동할 수 있다(폰트·인증 확인 전엔 스플래시만 그린다).
  useNotificationResponseNavigation({
    isReady: isFontsReady && authStatus === "authenticated",
    isSignedOut: authStatus === "unauthenticated",
  });
  usePushTokenSync(authStatus === "authenticated");
  const isInitialized = isFontsReady && authStatus !== "checking";
  const splashPhase = useSplashPhase(isInitialized);

  return (
    <GestureHandlerRootView className="flex-1 bg-background-base">
      {isInitialized && (
        <QueryClientProvider client={queryClient}>
          <AnalyticsProvider>
            <SafeAreaProvider>
              <KeyboardProvider>
                {/* 웹에서 앱 폭을 제한하고 중앙 정렬한다. 네이티브는 화면보다 넓어 영향 없음.
                Modal 위치 보정(Popover)이 같은 상수를 참조하므로 리터럴 대신 상수를 쓴다. */}
                <View
                  className="mx-auto w-full flex-1"
                  style={{ maxWidth: CONTENT_MAX_WIDTH }}
                  importantForAccessibility={
                    isTutorialHomeStep ? "no-hide-descendants" : "auto"
                  }
                >
                  <SnackbarProvider>
                    <ResetOnSignOut status={authStatus} />
                    <HeaderScrollProvider>
                      <ThemeProvider value={transparentBackgroundTheme}>
                        <AuthGateProvider status={authStatus}>
                          <Stack
                            screenOptions={{
                              contentStyle: { backgroundColor: "transparent" },
                            }}
                            screenLayout={renderScreenLayout}
                          >
                            {/* 앱 스킴으로는 (tabs) 밖 라우트도 바로 열린다 — 로그인 안 된 상태면 보호 라우트가
                            내비게이터에서 빠져 (auth) 가 첫 화면이 되고, 화면 위에서 세션이 끊겨도
                            (refresh 실패 → clearTokens) 같은 길로 나간다. */}
                            <Stack.Protected
                              guard={authStatus === "authenticated"}
                            >
                              <Stack.Screen
                                name="(tabs)"
                                options={{ headerShown: false }}
                              />
                              <Stack.Screen
                                name="create-folder"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="edit-folder"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="move-links"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="app-install"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="notification-prompt"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="share-guide"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen
                                name="shared-folder-saved"
                                options={sheetScreenOptions}
                              />
                              <Stack.Screen name="link/[id]" />
                              <Stack.Screen name="archive/[id]" />
                              <Stack.Screen name="search" />
                            </Stack.Protected>
                            <Stack.Screen
                              name="(auth)"
                              options={{ headerShown: false }}
                            />
                            {/* 약관·개인정보처리방침은 로그인 화면에서도 연다. 지원·탈퇴 안내는 스토어에 등록한 공개 주소다. */}
                            <Stack.Screen name="settings/terms" />
                            <Stack.Screen name="settings/privacy" />
                            <Stack.Screen name="support" />
                            <Stack.Screen name="settings/withdraw" />
                            {/* 공유받은 폴더는 로그인 없이 열람한다. */}
                            <Stack.Screen name="shared/[token]" />
                            {/* QR·짧은 주소로 들어오는 앱 설치 주소 — 아직 계정이 없는 사람도 연다. */}
                            <Stack.Screen
                              name="app"
                              options={{ headerShown: false }}
                            />
                            {/* 저장 시트는 로그인 안 된 딥링크에서 공유 URL 을 next 로 들고 로그인으로 가야 해서
                            보호 밖에서 라우트가 직접 가른다(create-link.tsx). */}
                            <Stack.Screen
                              name="create-link"
                              options={sheetScreenOptions}
                            />
                          </Stack>
                        </AuthGateProvider>
                      </ThemeProvider>
                    </HeaderScrollProvider>
                  </SnackbarProvider>
                </View>
                {/* 튜토리얼 홈 단계(1·5) — 헤더·탭바까지 덮어야 해 화면 폭 제한(위 View) 밖에 둔다. */}
                {!isWeb && <TutorialOverlay scope="root" />}
                {/* 업데이트 안내 — 스토어가 있는 네이티브에서만, 로그인 여부와 무관하게 띄운다.
                자체 Modal 로 그려 화면 폭 제한(위 View) 밖에 두며, 스플래시 오버레이보다 위에
                뜨므로 스플래시가 걷힌 뒤에 보인다(기준 조회는 그 전에 시작한다). */}
                {!isWeb && (
                  <AppNoticeGate
                    isVisible={splashPhase === "hidden"}
                    isSignedIn={authStatus === "authenticated"}
                  />
                )}
              </KeyboardProvider>
            </SafeAreaProvider>
          </AnalyticsProvider>
        </QueryClientProvider>
      )}
      {/* 초기화 전후로 같은 자리에서 그려야 다시 마운트되지 않아 흔들기가 이어진다. */}
      {isSplashEnabled && splashPhase !== "hidden" && (
        <SplashOverlay isFadingOut={splashPhase === "fading"} />
      )}
    </GestureHandlerRootView>
  );
}
