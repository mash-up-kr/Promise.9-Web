import { router, useSegments } from "expo-router";
import { useEffect } from "react";

import { isShareExtension, isWeb } from "@/constants/platform.constants";
import { ROUTES } from "@/constants/routes.constants";
import { claimNoticeSlot } from "@/features/app-notice/noticeSlot";
import { SHEET_ROUTES } from "@/features/app-notice/sheetRoutes";

import { hasUsedShareExtension } from "./shareExtensionUsage";
import {
  hasMarkedShareGuidePendingThisRuntime,
  hasShownShareGuide,
  isShareGuidePending,
} from "./shareGuideStorage";

interface ShareGuideInput {
  isPending: boolean;
  hasShown: boolean;
  hasUsedExtension: boolean;
}

// 콜드 스타트당 한 번만 판정한다 — 앱이 살아 있는 동안 다시 띄우지 않는다.
let hasEvaluated = false;

export function resetShareGuideGateForTest() {
  hasEvaluated = false;
}

export function shouldOpenShareGuide(input: ShareGuideInput): boolean {
  return input.isPending && !input.hasShown && !input.hasUsedExtension;
}

async function openShareGuideIfNeeded() {
  try {
    const [isPending, hasShown, hasUsedExtension] = await Promise.all([
      isShareGuidePending(),
      hasShownShareGuide(),
      hasUsedShareExtension(),
    ]);
    // 판정 대기 중에 저장해 대기가 생긴 실행이면 다음 실행으로 미룬다.
    if (
      !hasMarkedShareGuidePendingThisRuntime() &&
      shouldOpenShareGuide({ isPending, hasShown, hasUsedExtension }) &&
      claimNoticeSlot("shareGuide")
    ) {
      router.push(ROUTES.SHARE_GUIDE);
    }
  } catch (error) {
    console.error("[share-guide] 안내 판정 실패", error);
  }
}

/** 활성화된 첫 순간에 한 번 판정한다. 그때 최상단이 시트면 이번 런타임은 띄우지 않는다. */
export function useShareGuideGate({ isEnabled }: { isEnabled: boolean }) {
  const topRoute = useSegments()[0];

  useEffect(
    function evaluateOnceOnEnabled() {
      if (!isEnabled || hasEvaluated || isWeb || isShareExtension()) {
        return;
      }
      hasEvaluated = true;
      if (SHEET_ROUTES.includes(topRoute)) {
        return;
      }
      openShareGuideIfNeeded();
    },
    [isEnabled, topRoute],
  );
}
