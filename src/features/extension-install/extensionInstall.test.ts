const mockPlatform = { isWeb: true };
jest.mock("@/constants/platform.constants", () => ({
  get isWeb() {
    return mockPlatform.isWeb;
  },
}));
jest.mock("@/features/auth/extensionHandoff", () => ({
  canConnectExtension: () => mockIsInstalled,
}));

import { canInstallExtension } from "./extensionInstall";

let mockIsInstalled = false;
const originalExtensionId = process.env.EXPO_PUBLIC_EXTENSION_ID;
const originalUserAgent = globalThis.navigator.userAgent;

const setUserAgent = (userAgent: string) =>
  Object.defineProperty(globalThis.navigator, "userAgent", {
    value: userAgent,
    configurable: true,
  });

const MAC_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const WINDOWS_EDGE =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";
const MAC_SAFARI =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const MAC_FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0";
const ANDROID_CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const TABLET_DESKTOP_MODE =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPAD_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Version/18.0 Safari/605.1.15";

beforeEach(() => {
  mockPlatform.isWeb = true;
  mockIsInstalled = false;
  process.env.EXPO_PUBLIC_EXTENSION_ID = "ext-id";
  setUserAgent(MAC_CHROME);
});

afterAll(() => {
  process.env.EXPO_PUBLIC_EXTENSION_ID = originalExtensionId;
  setUserAgent(originalUserAgent);
});

describe("canInstallExtension", () => {
  test.each([
    ["macOS Chrome", MAC_CHROME],
    ["Windows Edge", WINDOWS_EDGE],
  ])("%s 에 확장 프로그램이 없으면 설치할 수 있다", (_name, userAgent) => {
    setUserAgent(userAgent);
    expect(canInstallExtension()).toBe(true);
  });

  test.each([
    ["macOS Safari", MAC_SAFARI],
    ["macOS Firefox", MAC_FIREFOX],
    ["Android Chrome", ANDROID_CHROME],
    ["Android 태블릿 데스크톱 모드", TABLET_DESKTOP_MODE],
    ["iPad Chrome", IPAD_CHROME],
  ])("%s 는 대상이 아니다", (_name, userAgent) => {
    setUserAgent(userAgent);
    expect(canInstallExtension()).toBe(false);
  });

  test("이미 설치했으면 대상이 아니다", () => {
    mockIsInstalled = true;
    expect(canInstallExtension()).toBe(false);
  });

  test("확장 ID 가 없는 빌드는 설치 여부를 알 수 없어 대상에서 뺀다", () => {
    process.env.EXPO_PUBLIC_EXTENSION_ID = "";
    expect(canInstallExtension()).toBe(false);
  });

  test("네이티브 앱은 대상이 아니다", () => {
    mockPlatform.isWeb = false;
    expect(canInstallExtension()).toBe(false);
  });
});
