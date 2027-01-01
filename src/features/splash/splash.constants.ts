// 정책(Figma · 앱 스플래시): 초기화 완료까지 노출하되 최소 1초, 전환은 0.3초 페이드 아웃.
export const SPLASH_MIN_VISIBLE_MS = 1000;
export const SPLASH_FADE_OUT_MS = 300;

// 딩동 흔들기(Figma 1653:18490) — 각도는 시계 방향이 +, 엉덩이 각도는 몸통 기준으로 더해지는 값.
// 회전축은 180×180 캔버스 좌표다.
export interface SplashWobble {
  startMs: number;
  pivot: [x: number, y: number, z: number];
  steps: { durationMs: number; degrees: number }[];
}

export const SPLASH_BODY_WOBBLE: SplashWobble = {
  startMs: 100,
  pivot: [100, 69, 0],
  steps: [
    { durationMs: 130, degrees: -4.5 },
    { durationMs: 170, degrees: 3.6 },
    { durationMs: 170, degrees: -2.1 },
    { durationMs: 170, degrees: 0.9 },
    { durationMs: 180, degrees: 0 },
  ],
};

export const SPLASH_REAR_WOBBLE: SplashWobble = {
  startMs: 160,
  pivot: [114, 23, 0],
  steps: [
    { durationMs: 130, degrees: 7 },
    { durationMs: 170, degrees: -6 },
    { durationMs: 170, degrees: 3.7 },
    { durationMs: 170, degrees: -1.6 },
    { durationMs: 180, degrees: 0 },
  ],
};
