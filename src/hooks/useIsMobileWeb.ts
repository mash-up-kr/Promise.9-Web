import { useWindowDimensions } from "react-native";
import { MOBILE_WEB_MAX_WIDTH } from "@/constants/layout.constants";
import { isWeb } from "@/constants/platform.constants";

/** 모바일 웹(웹이면서 창 폭 ≤ 800). 앱 유도 시트처럼 데스크톱과 갈리는 안내에 쓴다. */
export function useIsMobileWeb() {
  const { width } = useWindowDimensions();
  return isWeb && width <= MOBILE_WEB_MAX_WIDTH;
}
