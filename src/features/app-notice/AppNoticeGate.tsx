import { useEffect, useState } from "react";

import { useReminderPromptGate } from "@/features/reminder-prompt/useReminderPromptGate";
import { useShareGuideGate } from "@/features/share-guide/useShareGuideGate";
import { useTutorialGate } from "@/features/tutorial/useTutorialGate";
import { openExternalUrl } from "@/utils/openExternalUrl";

import { STORE_URL } from "./appNotice.constants";
import { UpdateDialog } from "./components/UpdateDialog";
import { useUpdateGate } from "./hooks/useUpdateGate";
import { claimNoticeSlot } from "./noticeSlot";

interface AppNoticeGateProps {
  /** false 면 기준은 읽어 두되 그리지 않는다 — 스플래시가 걷히자마자 띄울 수 있게. */
  isVisible: boolean;
  isSignedIn: boolean;
}

/**
 * 앱 실행 시의 안내를 한곳에서 띄운다 — 루트에 하나만 마운트한다(네이티브 전용).
 *
 * 한 번 실행에 하나만 띄운다: 강제 업데이트 > 튜토리얼 > 리마인드 알림 안내 > 권장 업데이트 > 공유 안내. 띄울 게 없으면 아무것도 그리지 않는다. 후기 요청은 여기 있지 않다 — 저장을 끝낸 시점에
 * 판단해 OS 리뷰 창을 띄운다(reviewPrompt.ts).
 */
export function AppNoticeGate({ isVisible, isSignedIn }: AppNoticeGateProps) {
  const { kind, latestVersion, isReady, dismiss } = useUpdateGate();
  const [isRecommendClaimed, setIsRecommendClaimed] = useState(false);
  // 강제 업데이트는 그 위에 다른 안내를 올리지 않는다 — 업데이트 판단이 끝난 뒤에 본다.
  // 로그아웃 상태에선 안내 라우트(보호 라우트)를 열 수 없어 판정하지 않고 건너뛴 것으로 본다.
  const isAfterForceUpdate = isVisible && isReady && kind !== "force";
  const tutorialState = useTutorialGate({
    isEnabled: isAfterForceUpdate && isSignedIn,
    isSignedIn,
  });
  const reminderState = useReminderPromptGate({
    isVisible: isAfterForceUpdate && isSignedIn && tutorialState === "skipped",
  });
  const isReminderSkipped = !isSignedIn || reminderState === "skipped";
  useShareGuideGate({
    isEnabled:
      isVisible &&
      isReady &&
      isSignedIn &&
      kind === "none" &&
      reminderState === "skipped",
  });

  useEffect(
    function claimSlotForUpdate() {
      if (!isVisible) {
        return;
      }
      if (kind === "force") {
        claimNoticeSlot("forceUpdate");
      } else if (
        kind === "recommend" &&
        isReminderSkipped &&
        claimNoticeSlot("recommendedUpdate")
      ) {
        setIsRecommendClaimed(true);
      }
    },
    [isVisible, kind, isReminderSkipped],
  );

  const isShown =
    kind === "force" || (kind === "recommend" && isRecommendClaimed);
  if (!isVisible || !isShown || latestVersion === null) {
    return null;
  }

  return (
    <UpdateDialog
      kind={kind}
      latestVersion={latestVersion}
      onDismiss={dismiss}
      onUpdate={openStore}
    />
  );
}

// 스토어 주소가 설정돼 있지 않으면(app.json 누락) 할 수 있는 게 없다 — 조용히 넘긴다.
function openStore() {
  if (STORE_URL !== null) {
    openExternalUrl(STORE_URL);
  }
}
