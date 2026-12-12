import { View } from "react-native";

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
      accessibilityActions={[{ name: "activate" }]}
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
