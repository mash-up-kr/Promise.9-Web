import { StyleSheet } from "react-native";

/**
 * 터치 통과 스타일. RN Web 은 `pointerEvents` prop 을 더 이상 권장하지 않아 style 로 준다.
 * 웹의 `box-none` 은 StyleSheet.create 로 등록한 스타일에서만 동작한다(인라인 객체로 주면 무시된다).
 */
export const pointerEventsStyles = StyleSheet.create({
  none: { pointerEvents: "none" },
  boxNone: { pointerEvents: "box-none" },
});
