import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

import {
  consumeTitleEditHelpDeferral,
  hasDoneTitleEditHelp,
  markTitleEditHelpDone,
} from "../titleEditHelpStorage";

export const TITLE_EDIT_HELP_TEXT = "제목을 누르면 수정할 수 있어요";

/** 링크 상세 첫 진입에 한 번 띄우는 제목 수정 도움말. 띄우는 순간 기록해 다시 띄우지 않는다. */
export function useTitleEditHelp() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(function showOnceOnFirstDetail() {
    if (consumeTitleEditHelpDeferral()) return;
    let isCancelled = false;
    hasDoneTitleEditHelp().then((isDone) => {
      if (isCancelled || isDone) return;
      setIsVisible(true);
      markTitleEditHelpDone();
      AccessibilityInfo.announceForAccessibility(TITLE_EDIT_HELP_TEXT);
    });
    return () => {
      isCancelled = true;
    };
  }, []);

  return { isVisible, dismiss: () => setIsVisible(false) };
}
