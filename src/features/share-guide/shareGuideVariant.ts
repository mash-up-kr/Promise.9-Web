import * as Device from "expo-device";

import { isIOS } from "@/constants/platform.constants";

export type ShareGuideVariant = "ios" | "android" | "samsung";

/** 공유 화면 구성이 OS·제조사마다 달라 안내 그림과 2·3단계 문구를 고른다. */
export function getShareGuideVariant(): ShareGuideVariant {
  if (isIOS) return "ios";
  return Device.manufacturer?.toLowerCase() === "samsung"
    ? "samsung"
    : "android";
}
