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

/** 안드로이드 인앱 브라우저에서 같은 주소를 크롬으로 연다. */
export function chromeIntentUrl(url: string) {
  const { protocol, host, pathname, search } = new URL(url);
  return `intent://${host}${pathname}${search}#Intent;scheme=${protocol.slice(0, -1)};package=com.android.chrome;end`;
}
