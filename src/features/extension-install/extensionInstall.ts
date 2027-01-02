import { isWeb } from "@/constants/platform.constants";
import { canConnectExtension } from "@/features/auth/extensionHandoff";

export const EXTENSION_STORE_URL =
  "https://chromewebstore.google.com/detail/ildmikbfonkjijfippdfholdjcneioab";

/**
 * 이 브라우저에 확장 프로그램을 설치하라고 권할 수 있는지(데스크톱 Chromium + 미설치).
 *
 * chrome.runtime 은 우리 도메인을 허용한 익스텐션이 있을 때만 생긴다. 그래서 그 도메인이 아닌
 * 로컬·preview 에서는 설치했어도 미설치로 보인다.
 */
export function canInstallExtension(): boolean {
  if (!isWeb || !process.env.EXPO_PUBLIC_EXTENSION_ID) return false;
  const { userAgent } = navigator;
  // 태블릿 Chrome 의 데스크톱 모드가 Linux 로 알려 와서 Linux 는 뺀다.
  const isDesktopChromium =
    /Windows|Macintosh|CrOS/.test(userAgent) && /Chrome\//.test(userAgent);
  return isDesktopChromium && !canConnectExtension();
}
