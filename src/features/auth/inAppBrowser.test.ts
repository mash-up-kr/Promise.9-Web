const mockPlayStore = { isReleased: true };
jest.mock("@shared/app-install/appInstall.constants", () => ({
  PLAY_STORE_URL: jest.requireActual("@shared/app-install/appInstall.constants")
    .PLAY_STORE_URL,
  get IS_PLAY_STORE_RELEASED() {
    return mockPlayStore.isReleased;
  },
}));

import {
  appIntentUrl,
  getMobileInAppBrowser,
  isGoogleBlockedInAppBrowser,
} from "./inAppBrowser";

const KAKAO_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.8.0";
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.0";
const KAKAO_DESKTOP =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 KAKAOTALK 4.2.0";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

describe("isGoogleBlockedInAppBrowser", () => {
  test("카카오톡·인스타그램 인앱 브라우저를 알아본다", () => {
    expect(isGoogleBlockedInAppBrowser(KAKAO_IOS)).toBe(true);
    expect(isGoogleBlockedInAppBrowser(INSTAGRAM_ANDROID)).toBe(true);
  });

  test("일반 브라우저는 해당하지 않는다", () => {
    expect(isGoogleBlockedInAppBrowser(SAFARI)).toBe(false);
  });
});

describe("getMobileInAppBrowser", () => {
  test("모바일 카카오톡·인스타그램 인앱이면 인앱 종류와 OS 를 돌려준다", () => {
    expect(getMobileInAppBrowser(KAKAO_IOS)).toEqual({
      inApp: "kakaotalk",
      os: "ios",
    });
    expect(getMobileInAppBrowser(INSTAGRAM_ANDROID)).toEqual({
      inApp: "instagram",
      os: "android",
    });
  });

  test("OS 를 알 수 없는 인앱과 일반 브라우저는 null 이다", () => {
    expect(getMobileInAppBrowser(KAKAO_DESKTOP)).toBeNull();
    expect(getMobileInAppBrowser(SAFARI)).toBeNull();
  });
});

describe("appIntentUrl", () => {
  const FALLBACK =
    "S.browser_fallback_url=https%3A%2F%2Fplay.google.com%2Fstore%2Fapps%2Fdetails%3Fid%3Dcom.mashup.promise9";

  test("앱 첫 화면을 여는 안드로이드 intent 주소를 만든다 — 앱이 없으면 Google Play 로 간다", () => {
    expect(appIntentUrl("promise9web://")).toBe(
      `intent://#Intent;scheme=promise9web;package=com.mashup.promise9;${FALLBACK};end`,
    );
  });

  test("Google Play 게시를 내리면 앱이 없을 때 갈 주소를 뺀다", () => {
    mockPlayStore.isReleased = false;
    try {
      expect(appIntentUrl("promise9web://shared/abc")).toBe(
        "intent://shared/abc#Intent;scheme=promise9web;package=com.mashup.promise9;end",
      );
    } finally {
      mockPlayStore.isReleased = true;
    }
  });

  test("앱 주소의 경로를 그대로 옮긴다", () => {
    expect(appIntentUrl("promise9web://shared/abc")).toBe(
      `intent://shared/abc#Intent;scheme=promise9web;package=com.mashup.promise9;${FALLBACK};end`,
    );
  });
});
