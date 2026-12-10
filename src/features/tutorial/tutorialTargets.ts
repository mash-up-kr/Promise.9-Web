import type { View } from "react-native";

import type { TutorialTargetKey } from "./tutorial.constants";

// 탭바·홈처럼 테스트가 많은 화면도 가져다 쓰므로 저장소·API 를 끌어오지 않게 따로 둔다.
const targets = new Map<TutorialTargetKey, View>();

const targetRefs = new Map<TutorialTargetKey, (node: View | null) => void>();

/** 스포트라이트 대상 ref(키마다 같은 함수). 오버레이가 measureInWindow 로 위치를 잰다. */
export function tutorialTargetRef(key: TutorialTargetKey) {
  let ref = targetRefs.get(key);
  if (!ref) {
    ref = (node: View | null) => {
      if (node) targets.set(key, node);
      else targets.delete(key);
    };
    targetRefs.set(key, ref);
  }
  return ref;
}

export function getTutorialTarget(key: TutorialTargetKey): View | undefined {
  return targets.get(key);
}
