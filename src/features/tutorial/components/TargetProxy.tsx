import { View } from "react-native";

import { isAndroid } from "@/constants/platform.constants";

import type { TutorialTargetKey } from "../tutorial.constants";
import type { Rect } from "../tutorialLayout";
import { runTutorialTargetAction } from "../tutorialTargets";

interface TargetProxyProps {
  targetKey: TutorialTargetKey;
  label: string;
  rect: Rect;
}

/** 화면 읽기 전용 대리 버튼. 터치는 통과시켜 손가락은 구멍 아래 실제 대상을 누른다. */
export function TargetProxy({ targetKey, label, rect }: TargetProxyProps) {
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      // iOS 는 두 번 탭을 onAccessibilityTap 으로, 안드로이드는 activate 동작으로 받는다.
      onAccessibilityTap={() => runTutorialTargetAction(targetKey)}
      accessibilityActions={isAndroid ? [{ name: "activate" }] : undefined}
      onAccessibilityAction={() => runTutorialTargetAction(targetKey)}
      pointerEvents="none"
      className="absolute"
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.width,
        height: rect.height,
      }}
    />
  );
}
