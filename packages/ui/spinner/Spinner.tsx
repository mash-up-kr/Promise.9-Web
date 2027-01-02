import { View } from "react-native";

import { SpinnerArcIcon } from "../icon/SpinnerArcIcon";

import { SpinView } from "./SpinView";

const SIZES = { small: 16, medium: 20, large: 24 } as const;
// react-native-svg 의 fill 은 className→color 매핑을 타지 않아 토큰 값을 그대로 적는다
// (opacity-black-100 · opacity-white-100, shared/styles/tokens.css).
const TONES = {
  "on-light": "#000000",
  "on-dark": "#ffffff",
} as const;

export interface SpinnerProps {
  size?: keyof typeof SIZES;
  tone?: keyof typeof TONES;
}

// 회전은 Figma 정지 프레임에 없는 동작이라 코드에서 구현한다 — 1s linear infinite(스펙 0.8~1s 범위 내).
export function Spinner({ size = "small", tone = "on-light" }: SpinnerProps) {
  return (
    <View accessible accessibilityRole="progressbar">
      <SpinView>
        <SpinnerArcIcon size={SIZES[size]} color={TONES[tone]} />
      </SpinView>
    </View>
  );
}
