// Android 버튼식 내비게이션 바는 48 이상, 제스처 바(24 안팎)와 아이폰 홈 인디케이터(34)는 그보다 낮다.
// 높이로 바 종류를 짐작해, 높이가 제스처와 같은 2버튼 바(24)는 가려내지 못한다.
// safe-area-context 가 tappableElement 를 주면 그 값으로 바꾼다.
const BUTTON_NAV_MIN_INSET = 40;

/**
 * 화면 아래에 떠 있는 요소의 하단 여백. 시안의 여백(gap)은 화면 끝에서 재므로 가는 제스처 바와는 겹쳐 쓰고,
 * 바가 불투명하게 화면 끝을 차지하는 버튼식 내비게이션에서는 바 위에 그대로 더한다.
 */
export const getBottomGap = (insetBottom: number, gap: number) =>
  insetBottom >= BUTTON_NAV_MIN_INSET
    ? insetBottom + gap
    : Math.max(insetBottom, gap);
