jest.mock("@/constants/platform.constants", () => ({ isWeb: true }));
jest.mock("@/features/auth/extensionHandoff", () => ({
  canConnectExtension: () => false,
}));
jest.mock("@/components/analytics/AnalyticsContext", () => ({
  useAnalytics: () => ({ trackEvent: () => true }),
  useAnalyticsContext: () => ({ screen: null, screenKey: "" }),
}));
jest.mock("@/components/ui/snackbar/SnackbarProvider", () => ({
  useSnackbar: () => ({ show: jest.fn() }),
}));
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

import { render, screen } from "@testing-library/react-native";
import { AppInstallNotice } from "@/features/app-install/AppInstallNotice";
import { ExtensionInstallCard } from "@/features/extension-install/ExtensionInstallCard";

const CHROME = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0";
const originalExtensionId = process.env.EXPO_PUBLIC_EXTENSION_ID;
const originalUserAgent = globalThis.navigator.userAgent;
const setUserAgent = (userAgent: string) =>
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

beforeEach(() => {
  process.env.EXPO_PUBLIC_EXTENSION_ID = "ext-id";
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: () => null },
    configurable: true,
  });
});

afterAll(() => {
  process.env.EXPO_PUBLIC_EXTENSION_ID = originalExtensionId;
  setUserAgent(originalUserAgent);
  Reflect.deleteProperty(globalThis, "localStorage");
});

// 같은 자리에 나란히 두므로 어떤 환경에서도 둘이 함께 뜨면 안 된다.
test.each([
  [
    "Android Chrome",
    `Mozilla/5.0 (Linux; Android 14) ${CHROME} Mobile Safari/537.36`,
    ["앱 설치"],
  ],
  [
    "Android 태블릿",
    `Mozilla/5.0 (Linux; Android 14; SM-X910) ${CHROME} Safari/537.36`,
    ["앱 설치"],
  ],
  [
    "Android 태블릿 데스크톱 모드",
    `Mozilla/5.0 (X11; Linux x86_64) ${CHROME} Safari/537.36`,
    [],
  ],
  [
    "iPhone Safari",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    [],
  ],
  [
    "macOS Chrome",
    `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${CHROME} Safari/537.36`,
    ["확장 프로그램 설치"],
  ],
  [
    "Windows Edge",
    `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36 Edg/140.0.0.0`,
    ["확장 프로그램 설치"],
  ],
])("%s 홈의 설치 안내", async (_name, userAgent, expected) => {
  setUserAgent(userAgent);
  await render(
    <>
      <ExtensionInstallCard />
      <AppInstallNotice />
    </>,
  );

  const shown = ["확장 프로그램 설치", "앱 설치"].filter((name) =>
    screen.queryByRole("button", { name }),
  );
  expect(shown).toEqual(expected);
});
