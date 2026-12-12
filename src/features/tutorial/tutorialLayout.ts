import type { BubblePlacement } from "./tutorial.constants";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BubbleLayout {
  left: number;
  width: number;
  /** 대상 위에 둘 땐 bottom, 아래에 둘 땐 top — 말풍선 높이를 재지 않고 꼬리를 대상에 붙인다. */
  top?: number;
  bottom?: number;
  /** 말풍선 왼쪽 끝에서 꼬리(폭 12) 왼쪽 끝까지. */
  tailLeft: number;
}

// 시안(375 기준): 말풍선 폭 260, 화면 가장자리 14, 꼬리 끝은 링 안쪽 4.
const BUBBLE_WIDTH = 260;
const EDGE = 14;
const TAIL_WIDTH = 12;
const TAIL_INSET = 12;
const TAIL_OVERLAP = 4;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

export function inflateRect(rect: Rect, by: number): Rect {
  return {
    x: rect.x - by,
    y: rect.y - by,
    width: rect.width + by * 2,
    height: rect.height + by * 2,
  };
}

/** 세로는 밝게 보여 주는 링에, 가로·꼬리는 누를 대상 링에 맞춘다(3단계: 카드 위·주사위를 가리킴). */
export function layoutBubble({
  placement,
  highlightRing,
  touchRing,
  container,
}: {
  placement: BubblePlacement;
  highlightRing: Rect;
  touchRing: Rect;
  container: { width: number; height: number };
}): BubbleLayout {
  const width = Math.min(BUBBLE_WIDTH, container.width - EDGE * 2);
  const centerX = touchRing.x + touchRing.width / 2;
  const preferredLeft = placement.endsWith("right")
    ? touchRing.x + touchRing.width - width
    : placement.endsWith("left")
      ? touchRing.x
      : centerX - width / 2;
  const left = clamp(preferredLeft, EDGE, container.width - EDGE - width);
  const tailLeft = clamp(
    centerX - left - TAIL_WIDTH / 2,
    TAIL_INSET,
    width - TAIL_INSET - TAIL_WIDTH,
  );
  return placement.startsWith("top")
    ? {
        left,
        width,
        tailLeft,
        bottom: container.height - (highlightRing.y + TAIL_OVERLAP),
      }
    : {
        left,
        width,
        tailLeft,
        top: highlightRing.y + highlightRing.height - TAIL_OVERLAP,
      };
}
