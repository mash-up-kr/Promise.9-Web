import { getBottomGap } from "./bottomGap";

describe("getBottomGap", () => {
  test.each([
    ["웹 · 시스템 바 없음", 0, 20],
    ["Android 제스처 바", 24, 24],
    ["아이폰 홈 인디케이터", 34, 34],
  ])("%s: 시스템 여백과 시안 여백 중 큰 값을 쓴다", (_, inset, expected) => {
    expect(getBottomGap(inset, 20)).toBe(expected);
  });

  test("Android 버튼식 내비게이션 바(48) 위에는 시안 여백을 더한다", () => {
    expect(getBottomGap(48, 20)).toBe(68);
  });
});
