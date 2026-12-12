import { Linking } from "react-native";

import { isWeb } from "@/constants/platform.constants";

/**
 * 앱 스킴·intent 주소를 연다. 웹의 Linking.openURL 은 새 창(window.open _blank)이라
 * iOS 사파리에 빈 탭이 남고 인앱 웹뷰는 intent 새 창을 못 열 수 있어 지금 창에서 연다.
 */
export function openUrlInPlace(url: string) {
  if (isWeb) {
    window.location.href = url;
    return;
  }
  Linking.openURL(url).catch((error) => {
    console.warn("[openUrlInPlace] 주소를 열지 못했어요", error);
  });
}
