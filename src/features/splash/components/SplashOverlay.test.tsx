jest.mock("expo-splash-screen", () => ({ hideAsync: jest.fn() }));

import { fireEvent, render, screen } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import * as Reanimated from "react-native-reanimated";

import { SPLASH_MIN_VISIBLE_MS } from "../splash.constants";
import { SplashOverlay } from "./SplashOverlay";

const withDelay = jest.spyOn(Reanimated, "withDelay");
const withTiming = jest.spyOn(Reanimated, "withTiming");
const useReducedMotion = jest.spyOn(Reanimated, "useReducedMotion");
const now = jest.spyOn(Date, "now");

beforeEach(() => {
  jest.clearAllMocks();
  useReducedMotion.mockReturnValue(false);
  now.mockReturnValue(1000);
});

afterAll(() => now.mockRestore());

async function displayMascot() {
  await fireEvent(screen.getByTestId("splash-mascot-body"), "display");
  await fireEvent(screen.getByTestId("splash-mascot-rear"), "display");
}

// 이미지가 뜨기 전에 걷으면 캐릭터 없는 배경이 한순간 보인다.
test("몸통과 엉덩이가 모두 표시된 뒤에 네이티브 스플래시를 숨긴다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);

  await fireEvent(screen.getByTestId("splash-mascot-body"), "display");
  expect(SplashScreen.hideAsync).not.toHaveBeenCalled();

  await fireEvent(screen.getByTestId("splash-mascot-rear"), "display");
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
});

test("이미지를 불러오지 못해도 네이티브 스플래시를 숨긴다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);
  await fireEvent(screen.getByTestId("splash-mascot-body"), "error", {
    nativeEvent: { error: "decode" },
  });
  await fireEvent(screen.getByTestId("splash-mascot-rear"), "display");
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
});

// 표시 이벤트가 오지 않으면 네이티브 스플래시가 앱을 영영 덮는다.
test("페이드 아웃이 시작되면 이미지 표시와 무관하게 네이티브 스플래시를 숨긴다", async () => {
  await render(<SplashOverlay isFadingOut />);
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
});

test("캐릭터가 표시되면 몸통은 0.1초, 엉덩이는 0.16초 뒤부터 각도표대로 흔든다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);
  expect(withDelay).not.toHaveBeenCalled();

  await displayMascot();

  expect(withDelay.mock.calls.map(([delay]) => delay)).toEqual([100, 160]);
  const steps = withTiming.mock.calls.map(([angle, config]) => [
    angle,
    config?.duration,
  ]);
  expect(steps).toEqual([
    [-4.5, 130],
    [3.6, 170],
    [-2.1, 170],
    [0.9, 170],
    [0, 180],
    [7, 130],
    [-6, 170],
    [3.7, 170],
    [-1.6, 170],
    [0, 180],
  ]);
});

// 최소 노출 1초는 이미지를 기다리는 동안에도 흐른다 — 기다린 만큼 덜 쉬어야 페이드 전에 멈춘다.
test.each([
  { waitedMs: 70, delays: [30, 90] },
  { waitedMs: 400, delays: [0, 60] },
])("캐릭터가 $waitedMs ms 늦게 표시되면 그만큼 정지 구간을 줄인다", async ({
  waitedMs,
  delays,
}) => {
  await render(<SplashOverlay isFadingOut={false} />);
  now.mockReturnValue(1000 + waitedMs);
  await displayMascot();
  expect(withDelay.mock.calls.map(([delay]) => delay)).toEqual(delays);
});

test("흔들림은 최소 노출 시간 안에 끝난다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);
  await displayMascot();

  const rearDelay = withDelay.mock.calls[1][0];
  const rearDuration = withTiming.mock.calls
    .slice(5)
    .reduce((total, [, config]) => total + (config?.duration ?? 0), 0);
  expect(rearDelay + rearDuration).toBeLessThanOrEqual(SPLASH_MIN_VISIBLE_MS);
});

test("이미지가 다시 표시되거나 페이드로 넘어가도 처음부터 다시 흔들지 않는다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);
  await displayMascot();
  await displayMascot();
  await screen.rerender(<SplashOverlay isFadingOut />);
  expect(withDelay).toHaveBeenCalledTimes(2);
});

test("동작 줄이기가 켜져 있으면 흔들지 않는다", async () => {
  useReducedMotion.mockReturnValue(true);
  await render(<SplashOverlay isFadingOut={false} />);
  await displayMascot();
  expect(SplashScreen.hideAsync).toHaveBeenCalled();
  expect(withDelay).not.toHaveBeenCalled();
});

test("노출 중에는 아래 화면으로의 터치를 막는다", async () => {
  await render(<SplashOverlay isFadingOut={false} />);
  expect(screen.getByTestId("splash-overlay").props.pointerEvents).toBe("auto");
});

test("페이드 아웃 중에는 터치를 통과시킨다", async () => {
  await render(<SplashOverlay isFadingOut />);
  expect(screen.getByTestId("splash-overlay").props.pointerEvents).toBe("none");
});
