import { useEffect, useRef } from "react";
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

let cardLinkId: number | null = null;

export function setTutorialCardLinkId(linkId: number | null) {
  cardLinkId = linkId;
}

/** 5단계 강조 카드인지. 저장한 링크를 모르면(재개 등) 최근 저장 맨 앞 카드. */
export function isTutorialCard(linkId: number, isFirst: boolean): boolean {
  return cardLinkId === null ? isFirst : linkId === cardLinkId;
}

// 화면 읽기에선 오버레이가 뒤 화면을 숨겨 대상을 직접 누를 수 없다 — 오버레이의 대리 버튼이 이 동작을 부른다.
const targetActions = new Map<TutorialTargetKey, () => void>();

export function useTutorialTargetAction(
  key: TutorialTargetKey,
  action: () => void,
) {
  const actionRef = useRef(action);
  actionRef.current = action;

  useEffect(
    function registerAction() {
      const run = () => actionRef.current();
      targetActions.set(key, run);
      return () => {
        if (targetActions.get(key) === run) targetActions.delete(key);
      };
    },
    [key],
  );
}

export function runTutorialTargetAction(key: TutorialTargetKey) {
  targetActions.get(key)?.();
}
