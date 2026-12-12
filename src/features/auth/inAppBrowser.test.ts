import { chromeIntentUrl, isGoogleBlockedInAppBrowser } from "./inAppBrowser";

const KAKAO_IOS =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.8.0";
const INSTAGRAM_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.0";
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

describe("chromeIntentUrl", () => {
  test("같은 주소를 크롬으로 여는 안드로이드 intent 주소를 만든다", () => {
    expect(
      chromeIntentUrl(
        "https://link-ding-dong.com/login?next=shared-folder&token=abc",
      ),
    ).toBe(
      "intent://link-ding-dong.com/login?next=shared-folder&token=abc#Intent;scheme=https;package=com.android.chrome;end",
    );
  });
});
