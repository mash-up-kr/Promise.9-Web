import { inflateRect, layoutBubble } from "./tutorialLayout";

const SCREEN = { width: 375, height: 812 };

it("링은 대상을 사방으로 넓힌다", () => {
  expect(inflateRect({ x: 10, y: 20, width: 40, height: 40 }, 6)).toEqual({
    x: 4,
    y: 14,
    width: 52,
    height: 52,
  });
});

it("1단계: + 버튼 위 가운데, 꼬리가 버튼 가운데를 가리킨다", () => {
  const plus = { x: 168, y: 738, width: 40, height: 40 };

  const layout = layoutBubble({
    placement: "top-center",
    highlightRing: inflateRect(plus, 6),
    touchRing: inflateRect(plus, 6),
    container: SCREEN,
  });

  expect(layout).toEqual({
    left: 58,
    width: 260,
    bottom: 812 - (732 + 4),
    tailLeft: 124,
  });
});

it("2단계: 토글 위 오른쪽 정렬 — 말풍선 오른쪽 끝이 링 오른쪽 끝(361)", () => {
  const toggle = { x: 311, y: 416, width: 44, height: 24 };
  const ring = inflateRect(toggle, 6);

  const layout = layoutBubble({
    placement: "top-right",
    highlightRing: ring,
    touchRing: ring,
    container: SCREEN,
  });

  expect(layout.left + layout.width).toBe(361);
  expect(layout.left + layout.tailLeft + 6).toBe(333);
});

it("4단계: 저장 버튼 아래, 화면 가장자리 14 안에 머문다", () => {
  const save = { x: 295, y: 80, width: 60, height: 44 };

  const layout = layoutBubble({
    placement: "bottom-right",
    highlightRing: inflateRect(save, 6),
    touchRing: inflateRect(save, 6),
    container: SCREEN,
  });

  expect(layout.top).toBe(80 + 44 + 6 - 4);
  expect(layout.left + layout.width).toBeLessThanOrEqual(375 - 14);
  expect(layout.left + layout.tailLeft + 6).toBe(325);
});

it("좁은 화면에선 말풍선 폭을 줄인다", () => {
  const layout = layoutBubble({
    placement: "bottom-left",
    highlightRing: { x: 14, y: 100, width: 300, height: 108 },
    touchRing: { x: 14, y: 100, width: 300, height: 108 },
    container: { width: 280, height: 600 },
  });

  expect(layout.width).toBe(252);
  expect(layout.left).toBe(14);
});
