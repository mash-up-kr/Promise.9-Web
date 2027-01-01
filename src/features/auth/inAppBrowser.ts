import { PLAY_STORE_URL } from "@shared/app-install/appInstall.constants";
import {
  getMobileOS,
  type MobileOS,
} from "@shared/app-install/appInstall.utils";
import { APP_SCHEME_URL } from "@/constants/sharedFolderRoutes.constants";

export type InAppBrowser = "kakaotalk" | "instagram";

export function getInAppBrowser(userAgent: string): InAppBrowser | null {
  if (/KAKAOTALK/.test(userAgent)) return "kakaotalk";
  if (/Instagram/.test(userAgent)) return "instagram";
  return null;
}

// 구글은 임베디드 웹뷰 로그인을 403(disallowed_useragent)으로 막는다. 안내 문구가 이 둘을 말해 둘만 본다.
export function isGoogleBlockedInAppBrowser(userAgent: string) {
  return getInAppBrowser(userAgent) !== null;
}

export interface MobileInAppBrowser {
  inApp: InAppBrowser;
  os: MobileOS;
}

/** 로그인 대신 앱 열기 화면을 띄울 인앱. OS 를 모르면(카카오톡 PC 등) 데스크톱으로 보고 null. */
export function getMobileInAppBrowser(
  userAgent: string,
): MobileInAppBrowser | null {
  const inApp = getInAppBrowser(userAgent);
  const os = getMobileOS(userAgent);
  return inApp && os ? { inApp, os } : null;
}

const ANDROID_PACKAGE = "com.mashup.promise9";

/** 앱 스킴 주소를 안드로이드 intent 주소로 바꾼다. 앱이 없으면 Google Play 로 간다. */
export function appIntentUrl(appUrl: string) {
  const path = appUrl.slice(APP_SCHEME_URL.length);
  const scheme = APP_SCHEME_URL.slice(0, -"://".length);
  return `intent://${path}#Intent;scheme=${scheme};package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;
}
