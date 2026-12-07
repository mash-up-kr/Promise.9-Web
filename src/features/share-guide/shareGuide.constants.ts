import type { ShareGuideVariant } from "./shareGuideVariant";

export const SHARE_GUIDE_SHARE_URL =
  "https://chromewebstore.google.com/detail/ildmikbfonkjijfippdfholdjcneioab?utm_source=app_share_guide";

export const SHARE_GUIDE_COPY = {
  title: "다음부터는 공유 버튼으로 바로 저장해요",
  primary: "공유 메뉴 열기",
  secondary: "나중에 할게요",
} as const;

const FIRST_STEP = "다른 앱에서 공유 버튼 누르기";

export const SHARE_GUIDE_STEPS: Record<ShareGuideVariant, readonly string[]> = {
  ios: [
    FIRST_STEP,
    "앱 목록 끝에서 [더 보기] 누르기",
    "[편집]에서 링띵동 추가하기",
  ],
  android: [
    FIRST_STEP,
    "앱 목록을 위로 밀어 링띵동 찾기",
    "링띵동을 길게 눌러 [고정]하기",
  ],
  samsung: [
    FIRST_STEP,
    "아래 앱 줄을 옆으로 밀어 링띵동 찾기",
    "[더보기] → 연필 눌러 링띵동 고정하기",
  ],
};

export const ILLUSTRATION_COPY = {
  label: "공유 시트 예시, 링띵동 위치",
  previewTitle: "Instagram 게시물",
  appName: "링띵동",
  more: "더보기",
} as const;

/** 시트가 뜬 뒤 링띵동 칸이 서서히 나타난다. 누르라는 신호로 읽히지 않게 크기는 바꾸지 않는다. */
export const HIGHLIGHT_MOTION = {
  delayMs: 600,
  fadeMs: 600,
  easing: [0.4, 0, 0.2, 1],
} as const;
